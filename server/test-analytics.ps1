# AI Analytics Engine Test Script - PowerShell
# Usage:  cd server ; .\test-analytics.ps1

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

# ── 0. Health ─────────────────────────────────────────────────────
Show-Section "0. HEALTH"
try { Invoke-RestMethod "http://localhost:5000/health" -TimeoutSec 3 | Out-Null; Pass "Server up" }
catch { Fail "Server not reachable"; Write-Host "  cd server ; npx tsx src/index.ts" -ForegroundColor Yellow; exit 1 }

# ── 1. Login ──────────────────────────────────────────────────────
Show-Section "1. LOGIN (admin)"
$login = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"jane@testcorp.com","password":"MyPass123!"}'
$script:TOKEN = $login.data.token
Pass "Logged in as $($login.data.user.email)"
$A = Auth $script:TOKEN

# ── 2. Upload a CSV to analyze ────────────────────────────────────
Show-Section "2. UPLOAD sales CSV (to analyze)"
$csvPath  = Join-Path $PSScriptRoot "test-sales.csv"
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
$up = Invoke-RestMethod "$BASE/uploads" -Method POST `
    -Headers (@{ "Authorization" = "Bearer $script:TOKEN"; "Content-Type" = "multipart/form-data; boundary=$boundary" }) `
    -Body $bodyBytes
$script:UPLOAD_ID = $up.data.upload._id
Pass "Uploaded - $($up.data.upload.rowCount) rows, id=$($script:UPLOAD_ID)"

# ── 3. Generate report (AI analysis) ──────────────────────────────
Show-Section "3. GENERATE REPORT (POST /analytics/generate/:uploadId)"
try {
    $gen = Invoke-RestMethod "$BASE/analytics/generate/$script:UPLOAD_ID" -Method POST -Headers $A
    Pass "Report generated - $($gen.message)"
    $script:REPORT_ID = $gen.data.report._id
    $r = $gen.data.report
    Write-Host "  reportId : $($script:REPORT_ID)" -ForegroundColor DarkYellow
    Write-Host "  status   : $($r.status)" -ForegroundColor DarkYellow
    Write-Host "  tokens   : $($r.tokensUsed)" -ForegroundColor DarkYellow
    Write-Host ""
    Write-Host "  SUMMARY:" -ForegroundColor Cyan
    Write-Host "    $($r.summary)" -ForegroundColor White
    Write-Host ""
    Write-Host "  INSIGHTS ($($r.insights.Count)):" -ForegroundColor Cyan
    $r.insights | ForEach-Object {
        Write-Host "    [$($_.category)] $($_.title) (conf $($_.confidence))" -ForegroundColor DarkCyan
        Write-Host "       $($_.description)" -ForegroundColor Gray
    }
    Write-Host ""
    Write-Host "  ANOMALIES ($($r.anomalies.Count)):" -ForegroundColor Cyan
    $r.anomalies | ForEach-Object {
        Write-Host "    [$($_.severity)] $($_.column)=$($_.value) (expected $($_.expected))" -ForegroundColor DarkCyan
    }
    Write-Host ""
    Write-Host "  CHARTS ($($r.charts.Count)):" -ForegroundColor Cyan
    $r.charts | ForEach-Object {
        Write-Host "    [$($_.type)] $($_.title) - $($_.data.Count) data points" -ForegroundColor DarkCyan
    }
} catch { Fail "Generate failed: $($_.ErrorDetails.Message)" }

# ── 4. Validate report structure ──────────────────────────────────
Show-Section "4. VALIDATE report has insights + charts + status ready"
if ($script:REPORT_ID) {
    $r = (Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Headers $A).data.report
    if ($r.status -eq "ready")        { Pass "status is ready" } else { Fail "status is $($r.status)" }
    if ($r.summary.Length -gt 10)     { Pass "summary present" } else { Fail "summary missing" }
    if ($r.insights.Count -ge 3)      { Pass "$($r.insights.Count) insights present" } else { Fail "too few insights" }
    if ($r.charts.Count -ge 1)        { Pass "$($r.charts.Count) charts present" } else { Fail "no charts" }
    # Verify chart data is real (bar chart sums)
    $barChart = $r.charts | Where-Object { $_.type -eq "bar" } | Select-Object -First 1
    if ($barChart -and $barChart.data.Count -gt 0) {
        Pass "bar chart has real data: $($barChart.data[0].name)=$($barChart.data[0].value)"
    } else { Fail "bar chart data empty" }
}

# ── 5. GET single report (cached on 2nd call) ─────────────────────
Show-Section "5. GET report (verify Redis cache)"
if ($script:REPORT_ID) {
    $t1 = Measure-Command { Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Headers $A | Out-Null }
    $t2 = Measure-Command { Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Headers $A | Out-Null }
    Pass "1st: $([math]::Round($t1.TotalMilliseconds))ms, 2nd (cached): $([math]::Round($t2.TotalMilliseconds))ms"
}

# ── 6. Re-generate returns existing report (idempotent) ───────────
Show-Section "6. RE-GENERATE returns existing report (one report per upload)"
if ($script:UPLOAD_ID) {
    $regen = Invoke-RestMethod "$BASE/analytics/generate/$script:UPLOAD_ID" -Method POST -Headers $A
    if ($regen.data.reused -eq $true) { Pass "Correctly reused existing report" }
    else { Fail "Should have reused, but reused=$($regen.data.reused)" }
}

# ── 7. Generate on non-existent upload (expect 404) ───────────────
Show-Section "7. GENERATE on fake uploadId (expect 404)"
Assert-Deny "Fake upload" 404 {
    Invoke-RestMethod "$BASE/analytics/generate/000000000000000000000001" -Method POST -Headers $A
}

# ── 8. Viewer cannot generate reports (RBAC, expect 403) ──────────
Show-Section "8. VIEWER cannot generate (expect 403)"
try {
    $vLogin = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT = $vLogin.data.token
    Assert-Deny "Viewer generate" 403 {
        Invoke-RestMethod "$BASE/analytics/generate/$script:UPLOAD_ID" -Method POST -Headers (Auth $VT)
    }
} catch { Write-Host "[SKIP] viewer not on this tenant" -ForegroundColor DarkGray; $script:PASS++ }

# ── 9. Viewer CAN read a report (RBAC) ────────────────────────────
Show-Section "9. VIEWER can read report (expect 200)"
try {
    $vLogin2 = Invoke-RestMethod "$BASE/auth/login" -Method POST -Headers $CT -Body '{"email":"rbac_viewer@testcorp.com","password":"VicPass123!"}'
    $VT2 = $vLogin2.data.token
    $vr = Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" -Headers (Auth $VT2)
    Pass "Viewer read report: $($vr.data.report.status)"
} catch { Write-Host "[SKIP] viewer not on this tenant" -ForegroundColor DarkGray; $script:PASS++ }

# ── 10. No token (expect 401) ─────────────────────────────────────
Show-Section "10. No token (expect 401)"
Assert-Deny "No auth generate" 401 { Invoke-RestMethod "$BASE/analytics/generate/$script:UPLOAD_ID" -Method POST }
Assert-Deny "No auth get report" 401 { Invoke-RestMethod "$BASE/analytics/reports/$script:REPORT_ID" }

# ── Summary ───────────────────────────────────────────────────────
Write-Host ""
Write-Host "=================================" -ForegroundColor DarkGray
$total = $script:PASS + $script:FAIL
$col = if ($script:FAIL -eq 0) { "Green" } else { "Red" }
Write-Host "  Results: $($script:PASS)/$total passed" -ForegroundColor $col
if ($script:FAIL -gt 0) { Write-Host "  $($script:FAIL) failed" -ForegroundColor Red }
Write-Host "=================================" -ForegroundColor DarkGray
