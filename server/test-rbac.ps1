# RBAC Middleware Test Script - PowerShell
# Usage:  cd server ; .\test-rbac.ps1
#
# Tests every role (admin / editor / viewer) against every protected
# route and verifies allow/deny matches the permissions matrix.

$BASE = "http://localhost:5000/api"
$CT   = @{ "Content-Type" = "application/json" }

$script:PASS = 0
$script:FAIL = 0

function Show-Section([string]$t) {
    Write-Host ""
    Write-Host "--- $t ---" -ForegroundColor Yellow
}

function Assert-Allow([string]$label, [scriptblock]$action) {
    try {
        & $action | Out-Null
        Write-Host "[PASS] ALLOW  $label" -ForegroundColor Green
        $script:PASS++
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        Write-Host "[FAIL] ALLOW  $label  (got $code)" -ForegroundColor Red
        $script:FAIL++
    }
}

function Assert-Deny([string]$label, [int]$expectedCode, [scriptblock]$action) {
    try {
        & $action | Out-Null
        Write-Host "[FAIL] DENY   $label  (expected $expectedCode, got 2xx)" -ForegroundColor Red
        $script:FAIL++
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code -eq $expectedCode) {
            Write-Host "[PASS] DENY   $label  ($code)" -ForegroundColor Green
            $script:PASS++
        } else {
            Write-Host "[FAIL] DENY   $label  (expected $expectedCode, got $code)" -ForegroundColor Red
            $script:FAIL++
        }
    }
}

function Get-Token([string]$email, [string]$password) {
    $body = "{`"email`":`"$email`",`"password`":`"$password`"}"
    $r    = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body $body
    return $r.data.token
}

function Auth([string]$token) {
    return @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $token" }
}

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH"
try {
    Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3 | Out-Null
    Write-Host "[PASS] Server up" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Server not reachable." -ForegroundColor Red
    Write-Host "  New terminal: cd server ; npx tsx src/index.ts" -ForegroundColor Yellow
    exit 1
}

# ── 1. Setup: create editor + viewer accounts via invites ─────────
Show-Section "1. SETUP — get tokens for all 3 roles"

$ADMIN_TOKEN = Get-Token "jane@testcorp.com" "MyPass123!"
Write-Host "[INFO] Admin  token acquired" -ForegroundColor DarkGray

# Register viewer if not already there
try {
    $reg = Invoke-RestMethod "$BASE/auth/register" -Method POST -Headers $CT `
        -Body '{"fullName":"Victor Viewer","email":"viewer@testcorp.com","companyName":"Viewer Corp","password":"MyPass123!","confirmPassword":"MyPass123!"}'
    $script:VIEWER_TOKEN = $reg.data.token
    Write-Host "[INFO] Viewer registered fresh" -ForegroundColor DarkGray
} catch {
    # Already exists on their own tenant — we need them on the admin's tenant
    # Use invite flow to put them on Test Corp
    Write-Host "[INFO] Viewer exists, will invite them to Test Corp tenant" -ForegroundColor DarkGray
}

# Invite & create editor on admin's tenant
$invResp = Invoke-RestMethod "$BASE/invites" -Method POST -Headers (Auth $ADMIN_TOKEN) `
    -Body '{"email":"rbac_editor@testcorp.com","role":"editor"}'
$editorUrl   = $invResp.data.invite.acceptUrl
$editorToken = ($invResp.data.invite.acceptUrl -split "token=")[1]

try {
    $acc = Invoke-RestMethod "$BASE/invites/accept/$editorToken" -Method POST -Headers $CT `
        -Body '{"fullName":"Ed Editor","password":"EdPass123!"}'
    $script:EDITOR_TOKEN = $acc.data.token
    $script:EDITOR_ID    = $acc.data.user.id
    Write-Host "[INFO] Editor created on admin tenant" -ForegroundColor DarkGray
} catch {
    $msg = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
    Write-Host "[INFO] Editor: $msg" -ForegroundColor DarkGray
    # Login as existing editor
    $script:EDITOR_TOKEN = Get-Token "rbac_editor@testcorp.com" "EdPass123!"
}

# Invite & create viewer on admin's tenant
$invResp2 = Invoke-RestMethod "$BASE/invites" -Method POST -Headers (Auth $ADMIN_TOKEN) `
    -Body '{"email":"rbac_viewer@testcorp.com","role":"viewer"}'
$viewerToken = ($invResp2.data.invite.acceptUrl -split "token=")[1]

try {
    $acc2 = Invoke-RestMethod "$BASE/invites/accept/$viewerToken" -Method POST -Headers $CT `
        -Body '{"fullName":"Vic Viewer","password":"VicPass123!"}'
    $script:VIEWER_TOKEN = $acc2.data.token
    $script:VIEWER_ID    = $acc2.data.user.id
    Write-Host "[INFO] Viewer created on admin tenant" -ForegroundColor DarkGray
} catch {
    $msg = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
    Write-Host "[INFO] Viewer: $msg" -ForegroundColor DarkGray
    $script:VIEWER_TOKEN = Get-Token "rbac_viewer@testcorp.com" "VicPass123!"
}

Write-Host "[INFO] All 3 tokens ready" -ForegroundColor DarkGray

$A = Auth $ADMIN_TOKEN
$E = Auth $script:EDITOR_TOKEN
$V = Auth $script:VIEWER_TOKEN

# ── 2. GET /auth/permissions — shows role's permission set ────────
Show-Section "2. GET /auth/permissions (each role sees their own set)"

$admPerms = (Invoke-RestMethod "$BASE/auth/permissions" -Headers $A).data
Write-Host "  Admin  permissions ($($admPerms.permissions.Count)): all" -ForegroundColor DarkCyan

$edPerms  = (Invoke-RestMethod "$BASE/auth/permissions" -Headers $E).data
Write-Host "  Editor permissions ($($edPerms.permissions.Count)): $($edPerms.permissions -join ', ')" -ForegroundColor DarkCyan

$vwPerms  = (Invoke-RestMethod "$BASE/auth/permissions" -Headers $V).data
Write-Host "  Viewer permissions ($($vwPerms.permissions.Count)): $($vwPerms.permissions -join ', ')" -ForegroundColor DarkCyan

# Sanity checks on the matrix
if ($admPerms.permissions.Count -gt $edPerms.permissions.Count -and
    $edPerms.permissions.Count  -gt $vwPerms.permissions.Count) {
    Write-Host "[PASS] Permission counts: admin > editor > viewer" -ForegroundColor Green
    $script:PASS++
} else {
    Write-Host "[FAIL] Permission hierarchy broken!" -ForegroundColor Red
    $script:FAIL++
}

# ── 3. workspace:read — ALL roles allowed ─────────────────────────
Show-Section "3. workspace:read — ALL roles allowed"
Assert-Allow "Admin  GET /tenants/me"  { Invoke-RestMethod "$BASE/tenants/me" -Headers $A }
Assert-Allow "Editor GET /tenants/me"  { Invoke-RestMethod "$BASE/tenants/me" -Headers $E }
Assert-Allow "Viewer GET /tenants/me"  { Invoke-RestMethod "$BASE/tenants/me" -Headers $V }

# ── 4. workspace:update — admin only ─────────────────────────────
Show-Section "4. workspace:update — admin only"
Assert-Allow "Admin  PATCH /tenants/me" {
    Invoke-RestMethod "$BASE/tenants/me" -Method PATCH -Headers $A `
        -Body '{"name":"Test Corp Updated"}'
}
Assert-Deny "Editor PATCH /tenants/me" 403 {
    Invoke-RestMethod "$BASE/tenants/me" -Method PATCH -Headers $E `
        -Body '{"name":"Hacked"}'
}
Assert-Deny "Viewer PATCH /tenants/me" 403 {
    Invoke-RestMethod "$BASE/tenants/me" -Method PATCH -Headers $V `
        -Body '{"name":"Hacked"}'
}

# ── 5. billing:read — ALL roles allowed ──────────────────────────
Show-Section "5. billing:read — ALL roles allowed"
Assert-Allow "Admin  GET /tenants/me/subscription" { Invoke-RestMethod "$BASE/tenants/me/subscription" -Headers $A }
Assert-Allow "Editor GET /tenants/me/subscription" { Invoke-RestMethod "$BASE/tenants/me/subscription" -Headers $E }
Assert-Allow "Viewer GET /tenants/me/subscription" { Invoke-RestMethod "$BASE/tenants/me/subscription" -Headers $V }

# ── 6. members:read — ALL roles allowed ──────────────────────────
Show-Section "6. members:read — ALL roles allowed"
Assert-Allow "Admin  GET /invites/members" { Invoke-RestMethod "$BASE/invites/members" -Headers $A }
Assert-Allow "Editor GET /invites/members" { Invoke-RestMethod "$BASE/invites/members" -Headers $E }
Assert-Allow "Viewer GET /invites/members" { Invoke-RestMethod "$BASE/invites/members" -Headers $V }

# ── 7. invites:read — ALL roles allowed ──────────────────────────
Show-Section "7. invites:read — ALL roles allowed"
Assert-Allow "Admin  GET /invites" { Invoke-RestMethod "$BASE/invites" -Headers $A }
Assert-Allow "Editor GET /invites" { Invoke-RestMethod "$BASE/invites" -Headers $E }
Assert-Allow "Viewer GET /invites" { Invoke-RestMethod "$BASE/invites" -Headers $V }

# ── 8. members:invite — admin only ───────────────────────────────
Show-Section "8. members:invite — admin only"
$inviteBody = '{"email":"blocked@test.com","role":"viewer"}'
Assert-Allow "Admin  POST /invites" {
    Invoke-RestMethod "$BASE/invites" -Method POST -Headers $A -Body $inviteBody
}
Assert-Deny "Editor POST /invites" 403 {
    Invoke-RestMethod "$BASE/invites" -Method POST -Headers $E -Body $inviteBody
}
Assert-Deny "Viewer POST /invites" 403 {
    Invoke-RestMethod "$BASE/invites" -Method POST -Headers $V -Body $inviteBody
}

# ── 9. members:role:update — admin only ──────────────────────────
Show-Section "9. members:role:update — admin only"
# Use a fake userId — 403 must fire before 404
$fakeId    = "000000000000000000000001"
$roleBody  = '{"role":"viewer"}'
Assert-Allow "Admin  PATCH /invites/members/:id/role" {
    # Will get 404 (fake id) but NOT 403 — proves permission check passed
    try { Invoke-RestMethod "$BASE/invites/members/$fakeId/role" -Method PATCH -Headers $A -Body $roleBody }
    catch { if ($_.Exception.Response.StatusCode.value__ -eq 404) { return } else { throw } }
}
Assert-Deny "Editor PATCH /invites/members/:id/role" 403 {
    Invoke-RestMethod "$BASE/invites/members/$fakeId/role" -Method PATCH -Headers $E -Body $roleBody
}
Assert-Deny "Viewer PATCH /invites/members/:id/role" 403 {
    Invoke-RestMethod "$BASE/invites/members/$fakeId/role" -Method PATCH -Headers $V -Body $roleBody
}

# ── 10. members:remove — admin only ──────────────────────────────
Show-Section "10. members:remove — admin only"
Assert-Allow "Admin  DELETE /invites/members/:id" {
    try { Invoke-RestMethod "$BASE/invites/members/$fakeId" -Method DELETE -Headers $A }
    catch { if ($_.Exception.Response.StatusCode.value__ -eq 404) { return } else { throw } }
}
Assert-Deny "Editor DELETE /invites/members/:id" 403 {
    Invoke-RestMethod "$BASE/invites/members/$fakeId" -Method DELETE -Headers $E
}
Assert-Deny "Viewer DELETE /invites/members/:id" 403 {
    Invoke-RestMethod "$BASE/invites/members/$fakeId" -Method DELETE -Headers $V
}

# ── 11. No token — all protected routes return 401 ───────────────
Show-Section "11. No token — all protected routes return 401"
Assert-Deny "No token GET /tenants/me"            401 { Invoke-RestMethod "$BASE/tenants/me" }
Assert-Deny "No token PATCH /tenants/me"          401 { Invoke-RestMethod "$BASE/tenants/me" -Method PATCH }
Assert-Deny "No token GET /invites"               401 { Invoke-RestMethod "$BASE/invites" }
Assert-Deny "No token GET /invites/members"       401 { Invoke-RestMethod "$BASE/invites/members" }
Assert-Deny "No token GET /auth/permissions"      401 { Invoke-RestMethod "$BASE/auth/permissions" }

# ── 12. workspace:delete — admin only ────────────────────────────
Show-Section "12. workspace:delete — admin only (editor + viewer blocked)"
Assert-Deny "Editor DELETE /tenants/me" 403 {
    Invoke-RestMethod "$BASE/tenants/me" -Method DELETE -Headers $E
}
Assert-Deny "Viewer DELETE /tenants/me" 403 {
    Invoke-RestMethod "$BASE/tenants/me" -Method DELETE -Headers $V
}

# ── Summary ───────────────────────────────────────────────────────
Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col   = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
if ($script:FAIL -gt 0) {
    Write-Host "  $($script:FAIL) test(s) failed — check output above" -ForegroundColor Red
}
Write-Host "=================================" -ForegroundColor DarkGray
Write-Host ""
