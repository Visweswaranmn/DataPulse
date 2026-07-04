# Auth API Test Script - PowerShell
# Usage:  cd server ; .\test-auth.ps1

$BASE = "http://localhost:5000/api"
$CT   = @{ "Content-Type" = "application/json" }

function Show-Section([string]$t) {
    Write-Host ""
    Write-Host "--- $t ---" -ForegroundColor Yellow
}

function Show-Result([string]$label, $resp) {
    $col = if ($resp.success) { "Green" } else { "Red" }
    $tag = if ($resp.success) { "PASS" } else { "FAIL" }
    Write-Host "[$tag] $label - $($resp.message)" -ForegroundColor $col
    if ($resp.data) {
        Write-Host ($resp.data | ConvertTo-Json -Depth 3) -ForegroundColor DarkCyan
    }
}

function Expect-Error([string]$label, [int]$expectedCode, [scriptblock]$action) {
    try {
        & $action | Out-Null
        Write-Host "[FAIL] $label - expected HTTP $expectedCode but got 2xx" -ForegroundColor Red
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        $msg  = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
        if ($code -eq $expectedCode) {
            Write-Host "[PASS] $label - got $code : $msg" -ForegroundColor Green
        } else {
            Write-Host "[FAIL] $label - expected $expectedCode but got $code : $msg" -ForegroundColor Red
        }
    }
}

# ── 1. Health (retries so you can run immediately after starting the server) ──
Show-Section "1. HEALTH CHECK"
$healthy = $false
for ($i = 1; $i -le 5; $i++) {
    try {
        $h = Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3
        Write-Host "[PASS] Server up - env: $($h.env)" -ForegroundColor Green
        $healthy = $true; break
    } catch {
        Write-Host "  Waiting for server... attempt $i/5" -ForegroundColor DarkGray
        Start-Sleep -Seconds 2
    }
}
if (-not $healthy) {
    Write-Host "[FAIL] Server not reachable. Open a NEW terminal and run:" -ForegroundColor Red
    Write-Host "  cd server" -ForegroundColor Yellow
    Write-Host "  npx tsx src/index.ts" -ForegroundColor Yellow
    exit 1
}

# ── 2. Register ───────────────────────────────────────────────────────────────
Show-Section "2. REGISTER (creates tenant + user + subscription)"
$regBody = '{"fullName":"Jane Smith","email":"jane@testcorp.com","companyName":"Test Corp","password":"MyPass123!","confirmPassword":"MyPass123!"}'
try {
    $reg = Invoke-RestMethod "$BASE/auth/register" -Method POST -Headers $CT -Body $regBody
    Show-Result "Register" $reg
    $script:TOKEN = $reg.data.token
} catch {
    $msg = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
    Write-Host "[NOTE] $msg - user already exists, logging in instead" -ForegroundColor Yellow
}

# ── 3. Login ──────────────────────────────────────────────────────────────────
Show-Section "3. LOGIN"
$loginBody = '{"email":"jane@testcorp.com","password":"MyPass123!"}'
try {
    $login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body $loginBody
    Show-Result "Login" $login
    $script:TOKEN = $login.data.token
    Write-Host "  Token: $($script:TOKEN.Substring(0,40))..." -ForegroundColor DarkYellow
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
    exit 1
}

# ── 4. GET /me with valid token ───────────────────────────────────────────────
Show-Section "4. GET /me (valid token)"
try {
    $me = Invoke-RestMethod "$BASE/auth/me" -Method GET -Headers @{ "Authorization" = "Bearer $script:TOKEN" }
    Show-Result "GET /me" $me
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
}

# ── 5-8. Error cases ──────────────────────────────────────────────────────────
Show-Section "5. GET /me - no token (expect 401)"
Expect-Error "No token" 401 { Invoke-RestMethod "$BASE/auth/me" -Method GET }

Show-Section "6. Wrong password (expect 401)"
Expect-Error "Wrong password" 401 {
    Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT `
        -Body '{"email":"jane@testcorp.com","password":"Wrong99!"}'
}

Show-Section "7. Duplicate email (expect 409)"
Expect-Error "Duplicate email" 409 {
    Invoke-RestMethod "$BASE/auth/register" -Method POST -Headers $CT `
        -Body '{"fullName":"X","email":"jane@testcorp.com","companyName":"Y","password":"MyPass123!","confirmPassword":"MyPass123!"}'
}

Show-Section "8. Password mismatch (expect 400)"
Expect-Error "Password mismatch" 400 {
    Invoke-RestMethod "$BASE/auth/register" -Method POST -Headers $CT `
        -Body '{"fullName":"Bob","email":"bob@new.com","companyName":"New Co","password":"MyPass123!","confirmPassword":"Different1!"}'
}

# ── 9. Logout ─────────────────────────────────────────────────────────────────
Show-Section "9. LOGOUT"
try {
    $out = Invoke-RestMethod "$BASE/auth/logout" -Method POST `
        -Headers @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $script:TOKEN" }
    Show-Result "Logout" $out
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
}

Write-Host ""
Write-Host "All tests complete." -ForegroundColor Cyan
