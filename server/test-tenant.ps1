# Tenant API Test Script - PowerShell
# Usage:  cd server ; .\test-tenant.ps1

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
        Write-Host ($resp.data | ConvertTo-Json -Depth 5) -ForegroundColor DarkCyan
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

# ── 0. Health check ───────────────────────────────────────────────
Show-Section "0. HEALTH CHECK"
try {
    $h = Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3
    Write-Host "[PASS] Server up - env: $($h.env)" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Server not reachable. In a new terminal:" -ForegroundColor Red
    Write-Host "  cd server ; npx tsx src/index.ts" -ForegroundColor Yellow
    exit 1
}

# ── 1. Login as admin to get token ────────────────────────────────
Show-Section "1. LOGIN (get admin token)"
$loginBody = '{"email":"jane@testcorp.com","password":"MyPass123!"}'
try {
    $login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body $loginBody
    $script:TOKEN = $login.data.token
    $script:TENANT_ID = $login.data.user.tenantId
    Write-Host "[PASS] Logged in as $($login.data.user.email) | role: $($login.data.user.role)" -ForegroundColor Green
    Write-Host "  tenantId: $($script:TENANT_ID)" -ForegroundColor DarkYellow
} catch {
    Write-Host "[FAIL] Login failed. Run test-auth.ps1 first to create the test user." -ForegroundColor Red
    exit 1
}

$authCT   = @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $script:TOKEN" }
$authOnly = @{ "Authorization" = "Bearer $script:TOKEN" }

# ── 2. GET /tenants/me ────────────────────────────────────────────
Show-Section "2. GET /tenants/me (workspace details)"
try {
    $resp = Invoke-RestMethod "$BASE/tenants/me" -Method GET -Headers $authOnly
    Show-Result "GET /tenants/me" $resp
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
}

# ── 3. PATCH /tenants/me - update name ───────────────────────────
Show-Section "3. PATCH /tenants/me (update workspace name)"
$updateBody = '{"name":"Test Corp Updated","settings":{"timezone":"America/New_York","allowPublicReports":true}}'
try {
    $resp = Invoke-RestMethod "$BASE/tenants/me" -Method PATCH -Headers $authCT -Body $updateBody
    Show-Result "PATCH /tenants/me" $resp
    Write-Host "  new name : $($resp.data.tenant.name)" -ForegroundColor DarkYellow
    Write-Host "  new slug : $($resp.data.tenant.slug)" -ForegroundColor DarkYellow
    Write-Host "  timezone : $($resp.data.tenant.settings.timezone)" -ForegroundColor DarkYellow
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
}

# ── 4. GET /tenants/me again - confirm update persisted ──────────
Show-Section "4. GET /tenants/me (confirm update persisted + cache works)"
try {
    $resp = Invoke-RestMethod "$BASE/tenants/me" -Method GET -Headers $authOnly
    $name = $resp.data.tenant.name
    if ($name -eq "Test Corp Updated") {
        Write-Host "[PASS] Name persisted correctly: $name" -ForegroundColor Green
    } else {
        Write-Host "[FAIL] Expected 'Test Corp Updated', got: $name" -ForegroundColor Red
    }
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
}

# ── 5. GET /tenants/me/subscription ──────────────────────────────
Show-Section "5. GET /tenants/me/subscription"
try {
    $resp = Invoke-RestMethod "$BASE/tenants/me/subscription" -Method GET -Headers $authOnly
    Show-Result "GET /tenants/me/subscription" $resp
} catch {
    Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red
}

# ── 6. No token - expect 401 ──────────────────────────────────────
Show-Section "6. GET /tenants/me - no token (expect 401)"
Expect-Error "No token" 401 { Invoke-RestMethod "$BASE/tenants/me" -Method GET }

# ── 7. PATCH empty body - expect 400 ─────────────────────────────
Show-Section "7. PATCH /tenants/me - empty body (expect 400)"
Expect-Error "Empty update" 400 {
    Invoke-RestMethod "$BASE/tenants/me" -Method PATCH -Headers $authCT -Body '{}'
}

# ── 8. Tenant isolation demo ──────────────────────────────────────
Show-Section "8. TENANT ISOLATION - register second tenant, confirm data separation"
$reg2 = '{"fullName":"Bob Jones","email":"bob@othercorp.com","companyName":"Other Corp","password":"MyPass123!","confirmPassword":"MyPass123!"}'
try {
    $reg = Invoke-RestMethod "$BASE/auth/register" -Method POST -Headers $CT -Body $reg2
    $script:TOKEN2     = $reg.data.token
    $script:TENANT_ID2 = $reg.data.user.tenantId
    Write-Host "[PASS] Second tenant registered - tenantId: $($script:TENANT_ID2)" -ForegroundColor Green
} catch {
    $err = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
    Write-Host "[NOTE] $err - logging in as existing second user" -ForegroundColor Yellow
    $login2 = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT `
        -Body '{"email":"bob@othercorp.com","password":"MyPass123!"}'
    $script:TOKEN2     = $login2.data.token
    $script:TENANT_ID2 = $login2.data.user.tenantId
}

# Tenant 2 calls /me - must only see their own workspace, NOT Test Corp
$auth2 = @{ "Authorization" = "Bearer $script:TOKEN2" }
$resp2 = Invoke-RestMethod "$BASE/tenants/me" -Method GET -Headers $auth2
$isSeparate = ($resp2.data.tenant.id -ne $script:TENANT_ID) -and
              ($resp2.data.tenant.name -ne "Test Corp Updated")

if ($isSeparate) {
    Write-Host "[PASS] Tenant isolation confirmed" -ForegroundColor Green
    Write-Host "  Tenant 1 id : $($script:TENANT_ID)"   -ForegroundColor DarkGray
    Write-Host "  Tenant 2 id : $($script:TENANT_ID2)"  -ForegroundColor DarkGray
    Write-Host "  Tenant 2 name: $($resp2.data.tenant.name)" -ForegroundColor DarkYellow
} else {
    Write-Host "[FAIL] Tenant isolation BROKEN - tenants can see each other's data!" -ForegroundColor Red
}

Write-Host ""
Write-Host "All tests complete." -ForegroundColor Cyan
