# Provider Migration Test Script - PowerShell
# Covers: Gemini AI fallback, Cloudinary storage fallback, welcome/verify/reset emails, mock billing
# Usage:  cd server ; .\test-providers.ps1

$BASE = "http://localhost:5000/api"
$CT   = @{ "Content-Type" = "application/json" }
$script:PASS = 0
$script:FAIL = 0

function Show-Section([string]$t) { Write-Host ""; Write-Host "--- $t ---" -ForegroundColor Yellow }
function Pass([string]$m) { Write-Host "[PASS] $m" -ForegroundColor Green; $script:PASS++ }
function Fail([string]$m) { Write-Host "[FAIL] $m" -ForegroundColor Red; $script:FAIL++ }

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH"
try { Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3 | Out-Null; Pass "Server up" }
catch { Fail "Server not reachable"; exit 1 }

# ── 1. Register — triggers welcome + verification email (Resend/Ethereal) ──
Show-Section "1. REGISTER (welcome + verification email)"
$email = "provider_test_$(Get-Random)@example.com"
$body  = "{`"fullName`":`"Provider Test`",`"email`":`"$email`",`"companyName`":`"Provider Test Co`",`"password`":`"TestPass123!`",`"confirmPassword`":`"TestPass123!`"}"
try {
    $reg = Invoke-RestMethod "$BASE/auth/register" -Method POST -Headers $CT -Body $body
    Pass "Registered $email - check server log above for 'EMAIL preview' (Ethereal) or 'Email sent' lines"
    $script:TOKEN = $reg.data.token
    $script:USER_ID = $reg.data.user.id
    Write-Host "  isEmailVerified: $($reg.data.user.isEmailVerified)" -ForegroundColor DarkYellow
} catch { Fail "Register failed: $($_.ErrorDetails.Message)"; exit 1 }

$A = @{ "Authorization" = "Bearer $script:TOKEN" }

# ── 2. Forgot password — always 200, never leaks existence ────────
Show-Section "2. FORGOT PASSWORD (existing + nonexistent email both return 200)"
try {
    $r1 = Invoke-RestMethod "$BASE/auth/forgot-password" -Method POST -Headers $CT -Body "{`"email`":`"$email`"}"
    Pass "Forgot-password (real email): $($r1.message)"
} catch { Fail "Forgot-password (real) failed: $($_.ErrorDetails.Message)" }

try {
    $r2 = Invoke-RestMethod "$BASE/auth/forgot-password" -Method POST -Headers $CT -Body '{"email":"definitely-not-registered@example.com"}'
    Pass "Forgot-password (fake email): $($r2.message)"
} catch { Fail "Forgot-password (fake) failed: $($_.ErrorDetails.Message)" }

# ── 3. Reset password with invalid token (expect 400) ─────────────
Show-Section "3. RESET PASSWORD with bad token (expect 400)"
try {
    Invoke-RestMethod "$BASE/auth/reset-password" -Method POST -Headers $CT -Body '{"token":"not-a-real-token","password":"NewPass123!"}' | Out-Null
    Fail "Should have returned 400"
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 400) { Pass "Got 400 for invalid token" } else { Fail "Expected 400, got $code" }
}

# ── 4. Verify email with bad token (expect 400) ────────────────────
Show-Section "4. VERIFY EMAIL with bad token (expect 400)"
try {
    Invoke-RestMethod "$BASE/auth/verify-email/not-a-real-token" -Method GET | Out-Null
    Fail "Should have returned 400"
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 400) { Pass "Got 400 for invalid verification token" } else { Fail "Expected 400, got $code" }
}

# ── 5. Resend verification (protected) ─────────────────────────────
Show-Section "5. RESEND VERIFICATION (authenticated)"
try {
    $r = Invoke-RestMethod "$BASE/auth/resend-verification" -Method POST -Headers $A
    Pass "Resend verification: $($r.message)"
} catch { Fail "Resend verification failed: $($_.ErrorDetails.Message)" }

# ── 6. Upload CSV — exercises Cloudinary/local storage fallback ───
Show-Section "6. UPLOAD CSV (storage fallback)"
$csvPath = Join-Path $PSScriptRoot "test-sales.csv"
if (Test-Path $csvPath) {
    $boundary = [System.Guid]::NewGuid().ToString()
    $LF = "`r`n"
    $bytes = [System.IO.File]::ReadAllBytes($csvPath)
    $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes((@(
        "--$boundary",
        "Content-Disposition: form-data; name=`"file`"; filename=`"test-sales.csv`"",
        "Content-Type: text/csv", "",
        [System.Text.Encoding]::UTF8.GetString($bytes),
        "--$boundary--"
    ) -join $LF))
    try {
        $up = Invoke-RestMethod "$BASE/uploads" -Method POST `
            -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
            -Body $bodyBytes
        Pass "Upload OK - $($up.data.upload.rowCount) rows, storage url: $($up.data.upload.s3Url)"
        $script:UPLOAD_ID = $up.data.upload._id
    } catch { Fail "Upload failed: $($_.ErrorDetails.Message)" }
} else {
    Write-Host "[SKIP] test-sales.csv not found in server/ - run test-analytics.ps1 once to generate it" -ForegroundColor DarkGray
}

# ── 7. Generate report — exercises Gemini fallback ─────────────────
Show-Section "7. GENERATE REPORT (Gemini or local fallback)"
if ($script:UPLOAD_ID) {
    try {
        $gen = Invoke-RestMethod "$BASE/analytics/generate/$script:UPLOAD_ID" -Method POST -Headers $A
        Pass "Report generated: $($gen.message)"
        Write-Host "  insights: $($gen.data.report.insights.Count), anomalies: $($gen.data.report.anomalies.Count), charts: $($gen.data.report.charts.Count)" -ForegroundColor DarkYellow
    } catch { Fail "Generate report failed: $($_.ErrorDetails.Message)" }
}

# ── 8. Billing — mock mode still works (Stripe placeholder) ───────
Show-Section "8. BILLING subscription (mock mode)"
try {
    $sub = Invoke-RestMethod "$BASE/billing/subscription" -Headers $A
    Pass "Subscription fetched - plan: $($sub.data.subscription.plan), mock: $($sub.data.subscription.isMockMode)"
} catch { Fail "Billing subscription failed: $($_.ErrorDetails.Message)" }

# ── Summary ───────────────────────────────────────────────────────
Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
Write-Host "=================================" -ForegroundColor DarkGray
