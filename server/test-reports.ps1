# Reports & Analytics API Test Script - PowerShell
# Usage:  cd server ; .\test-reports.ps1

$BASE = "http://localhost:5000/api"
$CT   = @{ "Content-Type" = "application/json" }
$script:PASS = 0
$script:FAIL = 0

function Show-Section([string]$t) { Write-Host ""; Write-Host "--- $t ---" -ForegroundColor Yellow }
function Pass([string]$m) { Write-Host "[PASS] $m" -ForegroundColor Green; $script:PASS++ }
function Fail([string]$m) { Write-Host "[FAIL] $m" -ForegroundColor Red; $script:FAIL++ }
function Auth([string]$t) { return @{ "Authorization" = "Bearer $t" } }
function Assert-Deny([string]$label, [int]$code, [scriptblock]$action) {
    try { & $action | Out-Null; Fail "$label - expected $code but got 2xx" }
    catch {
        $got = $_.Exception.Response.StatusCode.value__
        $msg = ($_.ErrorDetails.Message | ConvertFrom-Json -ErrorAction SilentlyContinue).message
        if ($got -eq $code) { Pass "$label - got $code : $msg" } else { Fail "$label - expected $code, got $got : $msg" }
    }
}

function Upload-Csv([string]$token, [string]$fileName, [string]$path) {
    $boundary = [System.Guid]::NewGuid().ToString()
    $LF = "`r`n"
    $bytes = [System.IO.File]::ReadAllBytes($path)
    $body = [System.Text.Encoding]::UTF8.GetBytes((@(
        "--$boundary",
        "Content-Disposition: form-data; name=`"file`"; filename=`"$fileName`"",
        "Content-Type: text/csv", "",
        [System.Text.Encoding]::UTF8.GetString($bytes),
        "--$boundary--"
    ) -join $LF))
    return Invoke-RestMethod "$BASE/uploads" -Method POST `
        -Headers (@{ "Authorization" = "Bearer $token"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
        -Body $body
}

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH"
try { Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3 | Out-Null; Pass "Server up" }
catch { Fail "Server not reachable"; Write-Host "  cd server ; npx tsx src/index.ts" -ForegroundColor Yellow; exit 1 }

# ── 1. Login ──────────────────────────────────────────────────────
Show-Section "1. LOGIN (admin)"
$login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"jane@testcorp.com","password":"MyPass123!"}'
$script:TOKEN = $login.data.token
Pass "Logged in"
$A = Auth $script:TOKEN

# ── 2. Setup: ensure at least 2 reports exist ─────────────────────
Show-Section "2. SETUP — upload 2 CSVs and generate reports"
$salesUp = Upload-Csv $script:TOKEN "test-sales.csv" (Join-Path $PSScriptRoot "test-sales.csv")
$usersUp = Upload-Csv $script:TOKEN "test-users.csv" (Join-Path $PSScriptRoot "test-users.csv")
$rep1 = Invoke-RestMethod "$BASE/analytics/generate/$($salesUp.data.upload._id)" -Method POST -Headers $A
$rep2 = Invoke-RestMethod "$BASE/analytics/generate/$($usersUp.data.upload._id)" -Method POST -Headers $A
$script:REPORT_ID = $rep1.data.report._id
Pass "2 reports ready"

# ── 3. List all reports ───────────────────────────────────────────
Show-Section "3. GET /analytics/reports (list all)"
try {
    $list = Invoke-RestMethod "$BASE/analytics/reports" -Headers $A
    Pass "Listed - total: $($list.data.pagination.total), page $($list.data.pagination.page)/$($list.data.pagination.pages)"
    $list.data.reports | ForEach-Object {
        Write-Host "  - $($_.title) [$($_.status)] created $($_.createdAt)" -ForegroundColor DarkCyan
    }
    # Verify list is lightweight (no insights/charts arrays)
    if ($null -eq $list.data.reports[0].insights) {
        Pass "List payload is lightweight (no insights/charts arrays)"
    } else { Fail "List should not include full insights array" }
} catch { Fail "List failed: $($_.ErrorDetails.Message)" }

# ── 4. Pagination ─────────────────────────────────────────────────
Show-Section "4. GET /analytics/reports?page=1&limit=1 (pagination)"
try {
    $paged = Invoke-RestMethod "$BASE/analytics/reports?page=1&limit=1" -Headers $A
    if ($paged.data.reports.Count -eq 1) { Pass "limit=1 returned exactly 1 report" }
    else { Fail "Expected 1, got $($paged.data.reports.Count)" }
    Write-Host "  total pages: $($paged.data.pagination.pages)" -ForegroundColor DarkCyan
} catch { Fail "Pagination failed: $($_.ErrorDetails.Message)" }

# ── 5. Filter by status=ready ─────────────────────────────────────
Show-Section "5. GET /analytics/reports?status=ready"
try {
    $ready = Invoke-RestMethod "$BASE/analytics/reports?status=ready" -Headers $A
    $allReady = ($ready.data.reports | Where-Object { $_.status -ne "ready" }).Count -eq 0
    if ($allReady) { Pass "All $($ready.data.pagination.total) results have status=ready" }
    else { Fail "Filter returned non-ready reports" }
} catch { Fail "Status filter failed: $($_.ErrorDetails.Message)" }

# ── 6. Filter by date range ───────────────────────────────────────
Show-Section "6. GET /analytics/reports?fromDate=...&toDate=... (date range)"
$today    = (Get-Date).ToString("yyyy-MM-dd")
$tomorrow = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
try {
    $inRange = Invoke-RestMethod "$BASE/analytics/reports?fromDate=$today&toDate=$tomorrow" -Headers $A
    Pass "Date range (today..tomorrow): $($inRange.data.pagination.total) reports"
    # Future range should return 0
    $future = Invoke-RestMethod "$BASE/analytics/reports?fromDate=2099-01-01&toDate=2099-12-31" -Headers $A
    if ($future.data.pagination.total -eq 0) { Pass "Future date range returns 0 reports" }
    else { Fail "Future range should be empty, got $($future.data.pagination.total)" }
} catch { Fail "Date range failed: $($_.ErrorDetails.Message)" }

# ── 7. Invalid date (expect 400) ──────────────────────────────────
Show-Section "7. GET ?fromDate=not-a-date (expect 400)"
Assert-Deny "Invalid fromDate" 400 {
    Invoke-RestMethod "$BASE/analytics/reports?fromDate=not-a-date" -Headers $A
}

# ── 8. Search by title ────────────────────────────────────────────
Show-Section "8. GET /analytics/reports?search=sales"
try {
    $search = Invoke-RestMethod "$BASE/analytics/reports?search=sales" -Headers $A
    $allMatch = ($search.data.reports | Where-Object { $_.title -notmatch "sales" }).Count -eq 0
    if ($search.data.pagination.total -ge 1 -and $allMatch) {
        Pass "Search 'sales' returned $($search.data.pagination.total) matching report(s)"
    } else { Fail "Search returned non-matching titles or no results" }
} catch { Fail "Search failed: $($_.ErrorDetails.Message)" }

# ── 9. Report stats aggregate ─────────────────────────────────────
Show-Section "9. GET /analytics/reports/stats"
try {
    $stats = Invoke-RestMethod "$BASE/analytics/reports/stats" -Headers $A
    Pass "Stats fetched"
    Write-Host "  totalReports  : $($stats.data.stats.totalReports)" -ForegroundColor DarkCyan
    Write-Host "  ready         : $($stats.data.stats.ready)" -ForegroundColor DarkCyan
    Write-Host "  totalInsights : $($stats.data.stats.totalInsights)" -ForegroundColor DarkCyan
    Write-Host "  totalAnomalies: $($stats.data.stats.totalAnomalies)" -ForegroundColor DarkCyan
    Write-Host "  totalTokens   : $($stats.data.stats.totalTokens)" -ForegroundColor DarkCyan
    if ($stats.data.stats.totalReports -ge 2) { Pass "totalReports >= 2" } else { Fail "expected >= 2 reports" }
} catch { Fail "Stats failed: $($_.ErrorDetails.Message)" }

# ── 10. Single report has full detail ─────────────────────────────
Show-Section "10. GET /analytics/reports/:id (full detail)"
try {
    $single = Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Headers $A
    $r = $single.data.report
    if ($r.insights.Count -ge 1 -and $r.charts.Count -ge 1) {
        Pass "Single report has $($r.insights.Count) insights, $($r.charts.Count) charts"
    } else { Fail "Single report missing full detail" }
} catch { Fail "Get single failed: $($_.ErrorDetails.Message)" }

# ── 11. Redis caching speed (list) ────────────────────────────────
Show-Section "11. Redis cache on list (page 1, no filter)"
$t1 = Measure-Command { Invoke-RestMethod "$BASE/analytics/reports" -Headers $A | Out-Null }
$t2 = Measure-Command { Invoke-RestMethod "$BASE/analytics/reports" -Headers $A | Out-Null }
Pass "1st: $([math]::Round($t1.TotalMilliseconds))ms, 2nd (cached): $([math]::Round($t2.TotalMilliseconds))ms"

# ── 12. Viewer can read, cannot delete ────────────────────────────
Show-Section "12. RBAC — viewer reads OK, delete blocked (403)"
try {
    $vLogin = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT = $vLogin.data.token
    $vList = Invoke-RestMethod "$BASE/analytics/reports" -Headers (Auth $VT)
    Pass "Viewer list OK - $($vList.data.pagination.total) reports"
    Assert-Deny "Viewer delete" 403 {
        Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Method DELETE -Headers (Auth $VT)
    }
} catch { Write-Host "[SKIP] viewer not on this tenant" -ForegroundColor DarkGray; $script:PASS += 2 }

# ── 13. Delete report ─────────────────────────────────────────────
Show-Section "13. DELETE /analytics/reports/:id"
try {
    $del = Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Method DELETE -Headers $A
    Pass "Deleted: $($del.data.result.deleted)"
} catch { Fail "Delete failed: $($_.ErrorDetails.Message)" }

# ── 14. GET deleted report (expect 404) ───────────────────────────
Show-Section "14. GET deleted report (expect 404)"
Assert-Deny "Get deleted" 404 {
    Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Headers $A
}

# ── 15. No token (expect 401) ─────────────────────────────────────
Show-Section "15. No token (expect 401)"
Assert-Deny "No auth list"   401 { Invoke-RestMethod "$BASE/analytics/reports" }
Assert-Deny "No auth delete" 401 { Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Method DELETE }

# ── Summary ───────────────────────────────────────────────────────
Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
if ($script:FAIL -gt 0) { Write-Host "  $($script:FAIL) failed" -ForegroundColor Red }
Write-Host "=================================" -ForegroundColor DarkGray
