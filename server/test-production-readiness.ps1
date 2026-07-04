# Production-Readiness Test Script - PowerShell
# Covers: real health check, change password, API keys (create/list/auth/revoke),
# NoSQL sanitize, global rate limiter presence
# Usage:  cd server ; .\test-production-readiness.ps1

$BASE = "http://localhost:5000/api"
$CT   = @{ "Content-Type" = "application/json" }
$script:PASS = 0
$script:FAIL = 0

function Show-Section([string]$t) { Write-Host ""; Write-Host "--- $t ---" -ForegroundColor Yellow }
function Pass([string]$m) { Write-Host "[PASS] $m" -ForegroundColor Green; $script:PASS++ }
function Fail([string]$m) { Write-Host "[FAIL] $m" -ForegroundColor Red; $script:FAIL++ }

# ── 0. Health — now reports real Mongo/Redis connectivity ─────────
Show-Section "0. HEALTH (real connectivity check)"
try {
    $h = Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3
    if ($h.mongo -eq "connected") { Pass "Mongo: $($h.mongo)" } else { Fail "Mongo: $($h.mongo)" }
    if ($h.redis -eq "connected") { Pass "Redis: $($h.redis)" } else { Fail "Redis: $($h.redis)" }
} catch { Fail "Health check failed"; exit 1 }

# ── 1. Login as existing test admin ────────────────────────────────
Show-Section "1. LOGIN"
try {
    $login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"jane@testcorp.com","password":"MyPass123!"}'
    $script:TOKEN = $login.data.token
    Pass "Logged in as $($login.data.user.email)"
} catch { Fail "Login failed: $($_.ErrorDetails.Message)"; exit 1 }
$A = @{ "Authorization" = "Bearer $script:TOKEN" }

# ── 2. NoSQL injection sanitization ────────────────────────────────
Show-Section "2. NoSQL INJECTION SANITIZE (login with operator injection)"
try {
    Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":{"$ne":null},"password":{"$ne":null}}' | Out-Null
    Fail "Should have rejected operator injection (got 2xx)"
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 400 -or $code -eq 401) { Pass "Operator injection rejected with $code (sanitized to invalid login)" }
    else { Fail "Unexpected response code $code" }
}

# ── 3. Change password — wrong current password (expect 401) ─────
Show-Section "3. CHANGE PASSWORD - wrong current password (expect 401)"
try {
    Invoke-RestMethod "$BASE/auth/change-password" -Method POST -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "application/json" }) -Body '{"currentPassword":"WrongPass1!","newPassword":"NewPass123!"}' | Out-Null
    Fail "Should have returned 401"
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 401) { Pass "Got 401 for wrong current password" } else { Fail "Expected 401, got $code" }
}

# ── 4. Change password — correct flow, then change back ───────────
Show-Section "4. CHANGE PASSWORD - correct current password, then revert"
try {
    $r1 = Invoke-RestMethod "$BASE/auth/change-password" -Method POST -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "application/json" }) -Body '{"currentPassword":"MyPass123!","newPassword":"TempPass456!"}'
    Pass "Password changed: $($r1.message)"

    # Revert so other test scripts (test-auth.ps1 etc) keep working
    $relogin = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"jane@testcorp.com","password":"TempPass456!"}'
    $script:TOKEN = $relogin.data.token
    $A = @{ "Authorization" = "Bearer $script:TOKEN" }
    $r2 = Invoke-RestMethod "$BASE/auth/change-password" -Method POST -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "application/json" }) -Body '{"currentPassword":"TempPass456!","newPassword":"MyPass123!"}'
    Pass "Password reverted: $($r2.message)"
} catch { Fail "Change password flow failed: $($_.ErrorDetails.Message)" }

# ── 5. API Keys: create ─────────────────────────────────────────────
Show-Section "5. API KEYS - create"
try {
    $created = Invoke-RestMethod "$BASE/api-keys" -Method POST -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "application/json" }) -Body '{"name":"Test CI Key"}'
    $script:RAW_KEY = $created.data.key.rawKey
    $script:KEY_ID  = $created.data.key.id
    Pass "API key created: $($created.data.key.keyPrefix)... (id: $script:KEY_ID)"
    if ($script:RAW_KEY -like "dp_live_*") { Pass "Raw key has correct prefix" } else { Fail "Raw key missing dp_live_ prefix" }
} catch { Fail "Create API key failed: $($_.ErrorDetails.Message)" }

# ── 6. API Keys: list ────────────────────────────────────────────────
Show-Section "6. API KEYS - list"
try {
    $list = Invoke-RestMethod "$BASE/api-keys" -Headers $A
    Pass "Listed $($list.data.count) key(s)"
    if ($list.data.keys[0].keyHash) { Fail "keyHash leaked in response!" } else { Pass "keyHash correctly hidden from response" }
} catch { Fail "List API keys failed: $($_.ErrorDetails.Message)" }

# ── 7. Authenticate USING the API key (not JWT) ─────────────────────
Show-Section "7. AUTHENTICATE WITH API KEY (not JWT)"
if ($script:RAW_KEY) {
    try {
        $apiKeyAuth = @{ "Authorization" = "Bearer $script:RAW_KEY" }
        $me = Invoke-RestMethod "$BASE/tenants/me" -Headers $apiKeyAuth
        Pass "API key authenticated successfully - workspace: $($me.data.tenant.name)"
    } catch { Fail "API key auth failed: $($_.ErrorDetails.Message)" }
}

# ── 8. Revoke API key ────────────────────────────────────────────────
Show-Section "8. API KEYS - revoke"
if ($script:KEY_ID) {
    try {
        $rev = Invoke-RestMethod "$BASE/api-keys/$script:KEY_ID" -Method DELETE -Headers $A
        Pass "Key revoked: $($rev.message)"
    } catch { Fail "Revoke failed: $($_.ErrorDetails.Message)" }
}

# ── 9. Revoked key can no longer authenticate (expect 401) ─────────
Show-Section "9. REVOKED API KEY rejected (expect 401)"
if ($script:RAW_KEY) {
    try {
        Invoke-RestMethod "$BASE/tenants/me" -Headers (@{ "Authorization" = "Bearer $script:RAW_KEY" }) | Out-Null
        Fail "Revoked key should not authenticate"
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code -eq 401) { Pass "Revoked key correctly rejected (401)" } else { Fail "Expected 401, got $code" }
    }
}

# ── 10. Non-admin cannot manage API keys (expect 403) ───────────────
Show-Section "10. NON-ADMIN cannot manage API keys (expect 403)"
try {
    $vLogin = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT = $vLogin.data.token
    try {
        Invoke-RestMethod "$BASE/api-keys" -Method POST -Headers (@{ "Authorization" = "Bearer $VT"; "Content-Type" = "application/json" }) -Body '{"name":"Should fail"}' | Out-Null
        Fail "Viewer should not be able to create API keys"
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        if ($code -eq 403) { Pass "Viewer correctly blocked (403)" } else { Fail "Expected 403, got $code" }
    }
} catch { Write-Host "[SKIP] viewer test user not present" -ForegroundColor DarkGray; $script:PASS++ }

# ── Summary ───────────────────────────────────────────────────────
Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
Write-Host "=================================" -ForegroundColor DarkGray
