# Team Invite System Test Script - PowerShell
# Usage:  cd server ; .\test-invite.ps1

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
        Write-Host "[FAIL] $label - expected $expectedCode but got 2xx" -ForegroundColor Red
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        $msg  = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
        if ($code -eq $expectedCode) {
            Write-Host "[PASS] $label - got $code : $msg" -ForegroundColor Green
        } else {
            Write-Host "[FAIL] $label - expected $expectedCode, got $code : $msg" -ForegroundColor Red
        }
    }
}

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH CHECK"
try {
    $h = Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3
    Write-Host "[PASS] Server up - env: $($h.env)" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Server not reachable." -ForegroundColor Red
    Write-Host "  New terminal: cd server ; npx tsx src/index.ts" -ForegroundColor Yellow
    exit 1
}

# ── 1. Login as admin (Jane / Test Corp) ──────────────────────────
Show-Section "1. LOGIN as admin"
try {
    $login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT `
        -Body '{"email":"jane@testcorp.com","password":"MyPass123!"}'
    $script:ADMIN_TOKEN = $login.data.token
    $script:ADMIN_ID    = $login.data.user.id
    Write-Host "[PASS] Logged in as $($login.data.user.email) [role: $($login.data.user.role)]" -ForegroundColor Green
} catch {
    Write-Host "[FAIL] Login failed. Run .\test-auth.ps1 first." -ForegroundColor Red
    exit 1
}
$A = @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $script:ADMIN_TOKEN" }

# ── 2. List members (baseline) ────────────────────────────────────
Show-Section "2. LIST MEMBERS (baseline)"
try {
    $resp = Invoke-RestMethod "$BASE/invites/members" -Method GET -Headers $A
    Write-Host "[PASS] Members fetched - count: $($resp.data.count)" -ForegroundColor Green
    $resp.data.members | ForEach-Object {
        Write-Host "  - $($_.user.email) [$($_.role)]" -ForegroundColor DarkCyan
    }
} catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }

# ── 3. Send invite (editor role) ─────────────────────────────────
Show-Section "3. SEND INVITE - editor@newmember.com as editor"
try {
    $resp = Invoke-RestMethod "$BASE/invites" -Method POST -Headers $A `
        -Body '{"email":"editor@newmember.com","role":"editor"}'
    Show-Result "Send invite" $resp
    $script:INVITE_ID  = $resp.data.invite.id
    $script:INVITE_URL = $resp.data.invite.acceptUrl
    Write-Host "  invite id : $($script:INVITE_ID)" -ForegroundColor DarkYellow
    Write-Host "  accept url: $($script:INVITE_URL)" -ForegroundColor DarkYellow
} catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }

# ── 4. Send second invite (viewer role) ──────────────────────────
Show-Section "4. SEND INVITE - viewer@newmember.com as viewer"
try {
    $resp = Invoke-RestMethod "$BASE/invites" -Method POST -Headers $A `
        -Body '{"email":"viewer@newmember.com","role":"viewer"}'
    Show-Result "Send invite" $resp
    $script:VIEWER_INVITE_URL = $resp.data.invite.acceptUrl
    Write-Host "  accept url: $($script:VIEWER_INVITE_URL)" -ForegroundColor DarkYellow
} catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }

# ── 5. List invites ───────────────────────────────────────────────
Show-Section "5. LIST INVITES"
try {
    $resp = Invoke-RestMethod "$BASE/invites" -Method GET -Headers $A
    Write-Host "[PASS] Invites fetched - count: $($resp.data.count)" -ForegroundColor Green
    $resp.data.invites | ForEach-Object {
        Write-Host "  - $($_.email) [$($_.role)] status: $($_.status)" -ForegroundColor DarkCyan
    }
} catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }

# ── 6. Verify token (public) ──────────────────────────────────────
Show-Section "6. VERIFY INVITE TOKEN (public endpoint)"
if ($script:INVITE_URL) {
    $token = ($script:INVITE_URL -split "token=")[1]
    try {
        $resp = Invoke-RestMethod "$BASE/invites/verify/$token" -Method GET
        Show-Result "Verify token" $resp
    } catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }
}

# ── 7. Accept invite (creates new account) ────────────────────────
Show-Section "7. ACCEPT INVITE - editor@newmember.com (creates account)"
if ($script:INVITE_URL) {
    $token    = ($script:INVITE_URL -split "token=")[1]
    $accepted = $null
    try {
        $resp = Invoke-RestMethod "$BASE/invites/accept/$token" -Method POST -Headers $CT `
            -Body '{"fullName":"Ed Editor","password":"EdPass123!"}'
        Show-Result "Accept invite" $resp
        $script:EDITOR_TOKEN = $resp.data.token
        $script:EDITOR_ID    = $resp.data.user.id
        Write-Host "  logged in as: $($resp.data.user.email) [$($resp.data.user.role)]" -ForegroundColor DarkYellow
        $accepted = $true
    } catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }
}

# ── 8. Accept same token again (expect 404/410) ───────────────────
Show-Section "8. ACCEPT already-used token (expect 410)"
if ($script:INVITE_URL) {
    $token = ($script:INVITE_URL -split "token=")[1]
    Expect-Error "Reuse token" 410 {
        Invoke-RestMethod "$BASE/invites/accept/$token" -Method POST -Headers $CT `
            -Body '{"fullName":"Hacker","password":"Hack123!"}'
    }
}

# ── 9. List members after acceptance ─────────────────────────────
Show-Section "9. LIST MEMBERS (after editor joined)"
try {
    $resp = Invoke-RestMethod "$BASE/invites/members" -Method GET -Headers $A
    Write-Host "[PASS] Members count: $($resp.data.count)" -ForegroundColor Green
    $resp.data.members | ForEach-Object {
        Write-Host "  - $($_.user.email) [$($_.role)]" -ForegroundColor DarkCyan
    }
} catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }

# ── 10. Update member role: editor -> viewer ──────────────────────
Show-Section "10. UPDATE MEMBER ROLE (editor -> viewer)"
if ($script:EDITOR_ID) {
    try {
        $resp = Invoke-RestMethod "$BASE/invites/members/$script:EDITOR_ID/role" -Method PATCH -Headers $A `
            -Body '{"role":"viewer"}'
        Show-Result "Update role" $resp
    } catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }
}

# ── 11. Admin cannot change own role ─────────────────────────────
Show-Section "11. ADMIN cannot change own role (expect 400)"
Expect-Error "Self role change" 400 {
    Invoke-RestMethod "$BASE/invites/members/$script:ADMIN_ID/role" -Method PATCH -Headers $A `
        -Body '{"role":"viewer"}'
}

# ── 12. Editor cannot send invites (expect 403) ───────────────────
Show-Section "12. EDITOR cannot send invites (expect 403)"
if ($script:EDITOR_TOKEN) {
    $EA = @{ "Content-Type" = "application/json"; "Authorization" = "Bearer $script:EDITOR_TOKEN" }
    Expect-Error "Editor invite blocked" 403 {
        Invoke-RestMethod "$BASE/invites" -Method POST -Headers $EA `
            -Body '{"email":"hack@example.com","role":"admin"}'
    }
}

# ── 13. Revoke the pending viewer invite ─────────────────────────
Show-Section "13. REVOKE pending invite (viewer@newmember.com)"
try {
    $invites = Invoke-RestMethod "$BASE/invites" -Method GET -Headers $A
    $viewerInvite = $invites.data.invites | Where-Object { $_.email -eq "viewer@newmember.com" -and $_.status -eq "pending" } | Select-Object -First 1
    if ($viewerInvite) {
        $resp = Invoke-RestMethod "$BASE/invites/$($viewerInvite._id)" -Method DELETE -Headers $A
        Show-Result "Revoke invite" $resp
    } else {
        Write-Host "[SKIP] No pending viewer invite found (may already be revoked)" -ForegroundColor DarkGray
    }
} catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }

# ── 14. Remove member ─────────────────────────────────────────────
Show-Section "14. REMOVE MEMBER (editor)"
if ($script:EDITOR_ID) {
    try {
        $resp = Invoke-RestMethod "$BASE/invites/members/$script:EDITOR_ID" -Method DELETE -Headers $A
        Show-Result "Remove member" $resp
    } catch { Write-Host "[FAIL] $($_.ErrorDetails.Message)" -ForegroundColor Red }
}

# ── 15. Duplicate invite (same email, same tenant) → 409 ─────────
Show-Section "15. INVITE already-active member (expect 409)"
Expect-Error "Duplicate member invite" 409 {
    Invoke-RestMethod "$BASE/invites" -Method POST -Headers $A `
        -Body '{"email":"jane@testcorp.com","role":"editor"}'
}

Write-Host ""
Write-Host "All tests complete." -ForegroundColor Cyan

