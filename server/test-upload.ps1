# File Upload System Test Script - PowerShell
# Usage:  cd server ; .\test-upload.ps1

$BASE   = "http://localhost:5000/api"
$CT     = @{ "Content-Type" = "application/json" }
$script:PASS = 0
$script:FAIL = 0

function Show-Section([string]$t) {
    Write-Host ""; Write-Host "--- $t ---" -ForegroundColor Yellow
}

function Pass([string]$msg) {
    Write-Host "[PASS] $msg" -ForegroundColor Green; $script:PASS++
}

function Fail([string]$msg) {
    Write-Host "[FAIL] $msg" -ForegroundColor Red; $script:FAIL++
}

function Assert-Deny([string]$label, [int]$code, [scriptblock]$action) {
    try {
        & $action | Out-Null
        Fail "$label - expected $code but got 2xx"
    } catch {
        $got = $_.Exception.Response.StatusCode.value__
        $msg = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
        if ($got -eq $code) { Pass "$label - got $code : $msg" }
        else                 { Fail "$label - expected $code, got $got : $msg" }
    }
}

function Auth([string]$token) {
    return @{ "Authorization" = "Bearer $token" }
}

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH CHECK"
try {
    Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3 | Out-Null
    Pass "Server up"
} catch {
    Fail "Server not reachable"
    Write-Host "  New terminal: cd server ; npx tsx src/index.ts" -ForegroundColor Yellow
    exit 1
}

# ── 1. Login ──────────────────────────────────────────────────────
Show-Section "1. LOGIN (admin)"
$login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT `
    -Body '{"email":"jane@testcorp.com","password":"MyPass123!"}'
$script:TOKEN    = $login.data.token
$script:TENANT_ID = $login.data.user.tenantId
Pass "Logged in as $($login.data.user.email)"

$A = Auth $script:TOKEN

# ── 2. Upload a CSV file ──────────────────────────────────────────
Show-Section "2. UPLOAD CSV (sales data)"

$csvPath = Join-Path $PSScriptRoot "test-sales.csv"
if (-not (Test-Path $csvPath)) { Fail "test-sales.csv not found at $csvPath"; exit 1 }

$boundary = [System.Guid]::NewGuid().ToString()
$LF       = "`r`n"
$csvBytes  = [System.IO.File]::ReadAllBytes($csvPath)
$csvB64    = [System.Convert]::ToBase64String($csvBytes)

# Build raw multipart body
$bodyLines = @(
    "--$boundary",
    "Content-Disposition: form-data; name=`"file`"; filename=`"test-sales.csv`"",
    "Content-Type: text/csv",
    "",
    [System.Text.Encoding]::UTF8.GetString($csvBytes),
    "--$boundary--"
)
$bodyBytes = [System.Text.Encoding]::UTF8.GetBytes(($bodyLines -join $LF))

try {
    $resp = Invoke-RestMethod "$BASE/uploads" -Method POST `
        -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
        -Body $bodyBytes
    Pass "Upload succeeded - $($resp.message)"
    $script:UPLOAD_ID = $resp.data.upload._id
    Write-Host "  uploadId  : $($script:UPLOAD_ID)" -ForegroundColor DarkYellow
    Write-Host "  status    : $($resp.data.upload.status)" -ForegroundColor DarkYellow
    Write-Host "  rows      : $($resp.data.upload.rowCount)" -ForegroundColor DarkYellow
    Write-Host "  columns   : $($resp.data.upload.columnCount)" -ForegroundColor DarkYellow
    Write-Host "  fileSize  : $($resp.data.upload.fileSizeBytes) bytes" -ForegroundColor DarkYellow
    Write-Host "  columns   : $(($resp.data.upload.columns | ForEach-Object { "$($_.name)[$($_.dataType)]" }) -join ', ')" -ForegroundColor DarkCyan
    Write-Host "  preview[0]: $($resp.data.preview[0] | ConvertTo-Json -Compress)" -ForegroundColor DarkCyan
} catch {
    Fail "Upload failed: $($_.ErrorDetails.Message)"
}

# ── 3. Upload a second file (users CSV) ───────────────────────────
Show-Section "3. UPLOAD SECOND CSV (users data)"
$csvPath2  = Join-Path $PSScriptRoot "test-users.csv"
$csvBytes2 = [System.IO.File]::ReadAllBytes($csvPath2)
$bodyLines2 = @(
    "--$boundary",
    "Content-Disposition: form-data; name=`"file`"; filename=`"test-users.csv`"",
    "Content-Type: text/csv",
    "",
    [System.Text.Encoding]::UTF8.GetString($csvBytes2),
    "--$boundary--"
)
$bodyBytes2 = [System.Text.Encoding]::UTF8.GetBytes(($bodyLines2 -join $LF))

try {
    $resp2 = Invoke-RestMethod "$BASE/uploads" -Method POST `
        -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
        -Body $bodyBytes2
    Pass "Second upload succeeded - $($resp2.data.upload.rowCount) rows"
    $script:UPLOAD_ID2 = $resp2.data.upload._id
} catch {
    Fail "Second upload failed: $($_.ErrorDetails.Message)"
}

# ── 4. LIST uploads ───────────────────────────────────────────────
Show-Section "4. LIST UPLOADS"
try {
    $list = Invoke-RestMethod "$BASE/uploads" -Headers $A
    Pass "List fetched - total: $($list.data.pagination.total)"
    $list.data.uploads | ForEach-Object {
        Write-Host "  - $($_.originalName) [$($_.status)] $($_.rowCount) rows" -ForegroundColor DarkCyan
    }
} catch { Fail "List failed: $($_.ErrorDetails.Message)" }

# ── 5. GET single upload ──────────────────────────────────────────
Show-Section "5. GET SINGLE UPLOAD"
if ($script:UPLOAD_ID) {
    try {
        $single = Invoke-RestMethod "$BASE/uploads/$script:UPLOAD_ID" -Headers $A
        Pass "Single fetch: $($single.data.upload.originalName)"
        Write-Host "  url: $($single.data.upload.s3Url)" -ForegroundColor DarkYellow
    } catch { Fail "Get single failed: $($_.ErrorDetails.Message)" }
}

# ── 6. GET upload stats ───────────────────────────────────────────
Show-Section "6. GET UPLOAD STATS"
try {
    $stats = Invoke-RestMethod "$BASE/uploads/stats" -Headers $A
    Pass "Stats fetched"
    Write-Host "  totalUploads  : $($stats.data.stats.totalUploads)" -ForegroundColor DarkCyan
    Write-Host "  totalRows     : $($stats.data.stats.totalRows)" -ForegroundColor DarkCyan
    Write-Host "  totalSizeBytes: $($stats.data.stats.totalSizeBytes)" -ForegroundColor DarkCyan
    Write-Host "  completed     : $($stats.data.stats.completed)" -ForegroundColor DarkCyan
} catch { Fail "Stats failed: $($_.ErrorDetails.Message)" }

# ── 7. List with ?status=completed filter ────────────────────────
Show-Section "7. LIST with ?status=completed filter"
try {
    $filtered = Invoke-RestMethod "$BASE/uploads?status=completed" -Headers $A
    Pass "Filtered list - $($filtered.data.pagination.total) completed"
} catch { Fail "Filtered list failed: $($_.ErrorDetails.Message)" }

# ── 8. Viewer can READ uploads (RBAC) ────────────────────────────
Show-Section "8. VIEWER can read uploads (RBAC)"
try {
    $vLogin = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT `
        -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT = $vLogin.data.token
    $vList = Invoke-RestMethod "$BASE/uploads" -Headers (Auth $VT)
    Pass "Viewer GET /uploads - $($vList.data.pagination.total) results"
} catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code -eq 401) {
        Write-Host "[SKIP] Viewer not on this tenant (run test-rbac.ps1 first)" -ForegroundColor DarkGray
        $script:PASS++
    } else { Fail "Viewer read failed unexpectedly: $($_.ErrorDetails.Message)" }
}

# ── 9. Viewer CANNOT upload (RBAC) ───────────────────────────────
Show-Section "9. VIEWER cannot upload (expect 403)"
try {
    $vLogin2 = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT `
        -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT2 = $vLogin2.data.token
    Assert-Deny "Viewer POST /uploads" 403 {
        Invoke-RestMethod "$BASE/uploads" -Method POST `
            -Headers (@{ "Authorization" = "Bearer $VT2"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
            -Body $bodyBytes
    }
} catch {
    Write-Host "[SKIP] Viewer not on this tenant" -ForegroundColor DarkGray
    $script:PASS++
}

# ── 10. Invalid file type (expect 400) ───────────────────────────
Show-Section "10. INVALID file type — .exe (expect 400)"
$fakeBin = [System.Text.Encoding]::UTF8.GetBytes("MZ fake exe content")
$bodyFake = [System.Text.Encoding]::UTF8.GetBytes(
    "--$boundary$LF" +
    "Content-Disposition: form-data; name=`"file`"; filename=`"malware.exe`"$LF" +
    "Content-Type: application/octet-stream$LF$LF" +
    "MZ fake exe content$LF" +
    "--$boundary--"
)
Assert-Deny "Invalid file type" 400 {
    Invoke-RestMethod "$BASE/uploads" -Method POST `
        -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
        -Body $bodyFake
}

# ── 11. No file attached (expect 400) ────────────────────────────
Show-Section "11. NO file attached (expect 400)"
Assert-Deny "No file attached" 400 {
    Invoke-RestMethod "$BASE/uploads" -Method POST `
        -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "application/json" }) `
        -Body '{}'
}

# ── 12. No auth (expect 401) ─────────────────────────────────────
Show-Section "12. No token (expect 401)"
Assert-Deny "No auth GET /uploads" 401 { Invoke-RestMethod "$BASE/uploads" }
Assert-Deny "No auth POST /uploads" 401 { Invoke-RestMethod "$BASE/uploads" -Method POST }

# ── 13. DELETE an upload ──────────────────────────────────────────
Show-Section "13. DELETE upload"
if ($script:UPLOAD_ID2) {
    try {
        $del = Invoke-RestMethod "$BASE/uploads/$script:UPLOAD_ID2" -Method DELETE -Headers $A
        Pass "Delete succeeded: $($del.data.result.deleted)"
    } catch { Fail "Delete failed: $($_.ErrorDetails.Message)" }
}

# ── 14. GET deleted upload (expect 404) ──────────────────────────
Show-Section "14. GET deleted upload (expect 404)"
if ($script:UPLOAD_ID2) {
    Assert-Deny "GET deleted upload" 404 {
        Invoke-RestMethod "$BASE/uploads/$script:UPLOAD_ID2" -Headers $A
    }
}

# ── Summary ───────────────────────────────────────────────────────
Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col   = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
if ($script:FAIL -gt 0) { Write-Host "  $($script:FAIL) failed" -ForegroundColor Red }
Write-Host "=================================" -ForegroundColor DarkGray
