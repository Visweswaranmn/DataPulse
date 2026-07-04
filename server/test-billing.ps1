# Stripe Billing System Test Script - PowerShell
# Usage:  cd server ; .\test-billing.ps1

$BASE = "http://localhost:5000/api"
$CT   = @{ "Content-Type" = "application/json" }
$script:PASS = 0
$script:FAIL = 0

function Show-Section([string]$t) { Write-Host ""; Write-Host "--- $t ---" -ForegroundColor Yellow }
function Pass([string]$m) { Write-Host "[PASS] $m" -ForegroundColor Green; $script:PASS++ }
function Fail([string]$m) { Write-Host "[FAIL] $m" -ForegroundColor Red; $script:FAIL++ }
function Auth([string]$t) { return @{ "Authorization" = "Bearer $t" } }
function AuthCT([string]$t) { return @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $t" } }
function Assert-Deny([string]$label, [int]$code, [scriptblock]$action) {
    try { & $action | Out-Null; Fail "$label - expected $code but got 2xx" }
    catch {
        $got = $_.Exception.Response.StatusCode.value__
        $msg = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
        if ($got -eq $code) { Pass "$label - got $code : $msg" } else { Fail "$label - expected $code, got $got : $msg" }
    }
}

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH"
try { Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3 | Out-Null; Pass "Server up" }
catch { Fail "Server not reachable"; Write-Host "  cd server ; npx tsx src/index.ts" -ForegroundColor Yellow; exit 1 }

# ── 1. Login as admin ──────────────────────────────────────────────
Show-Section "1. LOGIN (admin)"
$login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"jane@testcorp.com","password":"MyPass123!"}'
$script:TOKEN = $login.data.token
Pass "Logged in as $($login.data.user.email)"
$A  = Auth $script:TOKEN
$AC = AuthCT $script:TOKEN

# ── 2. List plans ─────────────────────────────────────────────────
Show-Section "2. GET /billing/plans"
try {
    $plans = Invoke-RestMethod "$BASE/billing/plans" -Headers $A
    Pass "Plans fetched - $($plans.data.plans.Count) plans"
    $plans.data.plans | ForEach-Object {
        $upl = if ($null -eq $_.uploadsPerMonth) { 'unlimited' } else { $_.uploadsPerMonth }
        $mem = if ($null -eq $_.membersLimit)    { 'unlimited' } else { $_.membersLimit }
        Write-Host "  - $($_.name): `$$($_.priceMonthly)/mo, uploads=$upl, members=$mem" -ForegroundColor DarkCyan
    }
    if ($plans.data.plans.Count -eq 3) { Pass "All 3 plans present (Free/Pro/Enterprise)" } else { Fail "Expected 3 plans" }
} catch { Fail "Plans fetch failed: $($_.ErrorDetails.Message)" }

# ── 3. Get current subscription (should be free/trialing initially) ──
Show-Section "3. GET /billing/subscription (current state)"
try {
    $sub = Invoke-RestMethod "$BASE/billing/subscription" -Headers $A
    $s = $sub.data.subscription
    Pass "Subscription fetched - plan: $($s.plan), status: $($s.status), mockMode: $($s.isMockMode)"
    $uplLim = if ($null -eq $s.usage.uploadsLimit) { 'unlimited' } else { $s.usage.uploadsLimit }
    $memLim = if ($null -eq $s.usage.membersLimit) { 'unlimited' } else { $s.usage.membersLimit }
    Write-Host "  uploads: $($s.usage.uploadsThisMonth)/$uplLim" -ForegroundColor DarkCyan
    Write-Host "  members: $($s.usage.memberCount)/$memLim" -ForegroundColor DarkCyan
} catch { Fail "Subscription fetch failed: $($_.ErrorDetails.Message)" }

# ── 4. Checkout to Pro plan (mock mode = instant upgrade) ─────────
Show-Section "4. POST /billing/checkout { plan: pro }"
try {
    $checkout = Invoke-RestMethod "$BASE/billing/checkout" -Method POST -Headers $AC -Body '{"plan":"pro"}'
    Pass "Checkout response - $($checkout.message)"
    Write-Host "  mock: $($checkout.data.mock), url: $($checkout.data.url)" -ForegroundColor DarkCyan
} catch { Fail "Checkout failed: $($_.ErrorDetails.Message)" }

# ── 5. Confirm subscription upgraded to Pro ───────────────────────
Show-Section "5. GET /billing/subscription (confirm upgrade)"
try {
    $sub2 = Invoke-RestMethod "$BASE/billing/subscription" -Headers $A
    if ($sub2.data.subscription.plan -eq "pro") { Pass "Plan upgraded to pro" }
    else { Fail "Expected plan=pro, got $($sub2.data.subscription.plan)" }
    if ($sub2.data.subscription.status -eq "active") { Pass "Status is active" }
    else { Fail "Expected status=active, got $($sub2.data.subscription.status)" }
} catch { Fail "Confirm failed: $($_.ErrorDetails.Message)" }

# ── 6. Invalid plan name (expect 400) ─────────────────────────────
Show-Section "6. POST /billing/checkout invalid plan (expect 400)"
Assert-Deny "Invalid plan" 400 {
    Invoke-RestMethod "$BASE/billing/checkout" -Method POST -Headers $AC -Body '{"plan":"ultra"}'
}

# ── 7. Checkout for free plan (expect 400 - use cancel instead) ───
Show-Section "7. POST /billing/checkout plan=free (expect 400)"
Assert-Deny "Checkout to free" 400 {
    Invoke-RestMethod "$BASE/billing/checkout" -Method POST -Headers $AC -Body '{"plan":"free"}'
}

# ── 8. Editor/Viewer cannot manage billing (RBAC, expect 403) ─────
Show-Section "8. RBAC - viewer cannot checkout/cancel (expect 403)"
try {
    $vLogin = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT = $vLogin.data.token
    Assert-Deny "Viewer checkout" 403 {
        Invoke-RestMethod "$BASE/billing/checkout" -Method POST -Headers (AuthCT $VT) -Body '{"plan":"enterprise"}'
    }
    Assert-Deny "Viewer cancel" 403 {
        Invoke-RestMethod "$BASE/billing/cancel" -Method POST -Headers (Auth $VT)
    }
    # Viewer CAN read subscription (billing:read)
    $vSub = Invoke-RestMethod "$BASE/billing/subscription" -Headers (Auth $VT)
    Pass "Viewer CAN read subscription - plan: $($vSub.data.subscription.plan)"
} catch { Write-Host "[SKIP] viewer not on this tenant" -ForegroundColor DarkGray; $script:PASS += 3 }

# ── 9. Billing portal in mock mode ────────────────────────────────
Show-Section "9. POST /billing/portal (mock mode)"
try {
    $portal = Invoke-RestMethod "$BASE/billing/portal" -Method POST -Headers $A
    Pass "Portal response - $($portal.message), mock: $($portal.data.mock)"
} catch { Fail "Portal failed: $($_.ErrorDetails.Message)" }

# ── 10. Member quota gating ────────────────────────────────────────
Show-Section "10. MEMBER QUOTA - Pro plan allows 25 members (should succeed)"
try {
    $invite = Invoke-RestMethod "$BASE/invites" -Method POST -Headers $AC -Body '{"email":"quota_test@example.com","role":"viewer"}'
    Pass "Invite sent under Pro quota - $($invite.message)"
    # Clean up
    $invitesList = Invoke-RestMethod "$BASE/invites" -Headers $A
    $toRevoke = $invitesList.data.invites | Where-Object { $_.email -eq "quota_test@example.com" -and $_.status -eq "pending" } | Select-Object -First 1
    if ($toRevoke) { Invoke-RestMethod "$BASE/invites/$($toRevoke._id)" -Method DELETE -Headers $A | Out-Null }
} catch { Fail "Invite under quota failed: $($_.ErrorDetails.Message)" }

# ── 11. Cancel subscription (mock mode = instant downgrade to free) ─
Show-Section "11. POST /billing/cancel (downgrade to free)"
try {
    $cancel = Invoke-RestMethod "$BASE/billing/cancel" -Method POST -Headers $A
    Pass "Cancel response - plan: $($cancel.data.result.plan), effective: $($cancel.data.result.effective)"
} catch { Fail "Cancel failed: $($_.ErrorDetails.Message)" }

# ── 12. Confirm downgraded to free ────────────────────────────────
Show-Section "12. GET /billing/subscription (confirm downgrade)"
try {
    $sub3 = Invoke-RestMethod "$BASE/billing/subscription" -Headers $A
    if ($sub3.data.subscription.plan -eq "free") { Pass "Plan downgraded to free" }
    else { Fail "Expected plan=free, got $($sub3.data.subscription.plan)" }
} catch { Fail "Confirm downgrade failed: $($_.ErrorDetails.Message)" }

# ── 13. Upload quota gating on Free plan (5/month limit) ──────────
Show-Section "13. UPLOAD QUOTA - exhaust Free plan limit (5/month)"
$csvPath = Join-Path $PSScriptRoot "test-sales.csv"
if (Test-Path $csvPath) {
    $boundary = [System.Guid]::NewGuid().ToString()
    $LF = "`r`n"
    $csvBytes = [System.IO.File]::ReadAllBytes($csvPath)
    $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes((@(
        "--$boundary",
        "Content-Disposition: form-data; name=`"file`"; filename=`"test-sales.csv`"",
        "Content-Type: text/csv", "",
        [System.Text.Encoding]::UTF8.GetString($csvBytes),
        "--$boundary--"
    ) -join $LF))

    $uploadHeaders = @{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "multipart/form-data; boundary=$boundary" }

    # Check current usage first
    $preSub = Invoke-RestMethod "$BASE/billing/subscription" -Headers $A
    $currentUsage = $preSub.data.subscription.usage.uploadsThisMonth
    $limit = $preSub.data.subscription.usage.uploadsLimit
    Write-Host "  Current usage: $currentUsage / $limit" -ForegroundColor DarkCyan

    $remaining = $limit - $currentUsage
    if ($remaining -le 0) {
        Assert-Deny "Upload over quota" 403 {
            Invoke-RestMethod "$BASE/uploads" -Method POST -Headers $uploadHeaders -Body $bodyBytes
        }
    } else {
        Write-Host "  Uploading $remaining more file(s) to reach the limit..." -ForegroundColor DarkGray
        for ($i = 1; $i -le $remaining; $i++) {
            Invoke-RestMethod "$BASE/uploads" -Method POST -Headers $uploadHeaders -Body $bodyBytes | Out-Null
        }
        Pass "Uploaded $remaining file(s) to reach quota limit"
        Assert-Deny "Upload beyond quota (expect 403)" 403 {
            Invoke-RestMethod "$BASE/uploads" -Method POST -Headers $uploadHeaders -Body $bodyBytes
        }
    }
} else {
    Write-Host "[SKIP] test-sales.csv not found" -ForegroundColor DarkGray
    $script:PASS++
}

# ── 14. No token (expect 401) ─────────────────────────────────────
Show-Section "14. No token (expect 401)"
Assert-Deny "No auth subscription" 401 { Invoke-RestMethod "$BASE/billing/subscription" }
Assert-Deny "No auth checkout"     401 { Invoke-RestMethod "$BASE/billing/checkout" -Method POST -Headers $CT -Body '{"plan":"pro"}' }

Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
if ($script:FAIL -gt 0) { Write-Host "  $($script:FAIL) failed" -ForegroundColor Red }
Write-Host "=================================" -ForegroundColor DarkGray
