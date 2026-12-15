<#
.SYNOPSIS
  Unified automated QA runner for FarmConnect.

.PARAMETER Mode
  Default  : Runs Backend + Frontend static checks + Playwright Browser tests (no remote DB writes).
  Backend  : Runs Python compileall + backend unittest suite.
  Frontend : Runs TypeScript typecheck + Next.js production build.
  Browser  : Runs Playwright Chromium E2E tests.
  Staging  : Runs isolated staging integration tests (strictly gated by staging_guard).
  All      : Runs Default + Staging check (never silently writes to protected DB).
#>
param(
  [ValidateSet("Default", "Backend", "Frontend", "Browser", "Staging", "All")]
  [string]$Mode = "Default"
)

$ErrorActionPreference = "Continue"
$RootDir = Resolve-Path (Join-Path $PSScriptRoot "..")
$FrontendDir = Join-Path $RootDir "farmconnect-frontend"
$VenvPython = Join-Path $RootDir "venv\Scripts\python.exe"
$ReportsDir = Join-Path $RootDir "test-reports"

New-Item -ItemType Directory -Force -Path $ReportsDir | Out-Null

$StageResults = @()
$AnyFailed = $false

function Invoke-Stage {
  param(
    [string]$Name,
    [scriptblock]$Action
  )
  Write-Host "`n=== [$Name] ===" -ForegroundColor Cyan
  & $Action
  $code = $LASTEXITCODE
  $status = if ($code -eq 0) { "PASSED" } else { "FAILED" }
  if ($code -ne 0) { $script:AnyFailed = $true }
  Write-Host "[$Name] -> $status (exit code $code)" -ForegroundColor $(if ($code -eq 0) { "Green" } else { "Red" })
  $script:StageResults += [PSCustomObject]@{
    Stage = $Name
    Status = $status
    ExitCode = $code
  }
}

$runBackend = $Mode -in @("Default", "Backend", "All")
$runFrontend = $Mode -in @("Default", "Frontend", "All")
$runBrowser = $Mode -in @("Default", "Browser", "All")
$runStaging = $Mode -in @("Staging", "All")

if ($runBackend) {
  Push-Location $RootDir
  Invoke-Stage "Backend Python Compile" {
    & $VenvPython -m compileall -q app
  }
  if (-not $script:AnyFailed) {
    Invoke-Stage "Backend Unit & Mocked Integration Tests" {
      & $VenvPython -m unittest discover -s tests -p "test_farmconnect*.py" -v
    }
    Invoke-Stage "Migration & Schema Static Checks" {
      & $VenvPython -m unittest tests/test_migrations_and_schema.py -v
    }
  }
  Pop-Location
}

if ($runFrontend) {
  Push-Location $FrontendDir
  Invoke-Stage "Frontend TypeScript Check" {
    npm exec tsc -- --noEmit
  }
  if (-not $script:AnyFailed) {
    Invoke-Stage "Frontend Production Build" {
      npm run build
    }
  }
  Pop-Location
}

if ($runBrowser) {
  if ($runFrontend -and $script:AnyFailed) {
    Write-Host "`n[Playwright Browser Tests] -> SKIPPED (frontend build failed)" -ForegroundColor Yellow
    $StageResults += [PSCustomObject]@{
      Stage = "Playwright Browser Tests"
      Status = "SKIPPED"
      ExitCode = 0
    }
  } else {
    Push-Location $FrontendDir
    Invoke-Stage "Playwright Browser Tests (Chromium)" {
      npx playwright test --reporter=list
    }
    Pop-Location
  }
}

$stagingGuardStatus = & $VenvPython -c "from tests.staging_guard import validate_staging_environment; ok, msg = validate_staging_environment(); print(('READY: ' if ok else 'BLOCKED: ') + msg)"
if ($runStaging) {
  Push-Location $RootDir
  Invoke-Stage "Staging Guard & Isolated Integration Tests" {
    & $VenvPython -m unittest tests/test_staging_integration.py -v
  }
  Pop-Location
} else {
  $StageResults += [PSCustomObject]@{
    Stage = "Live Staging Database E2E"
    Status = if ($stagingGuardStatus -like "READY:*") { "SKIPPED (not requested in Mode=$Mode)" } else { "BLOCKED" }
    ExitCode = 0
  }
}

$summary = [PSCustomObject]@{
  timestamp = (Get-Date).ToString("o")
  mode = $Mode
  stages = $StageResults
  staging_guard = $stagingGuardStatus
  payu_status = "EXCLUDED (PayU is ON HOLD)"
  playwright_html_report = "farmconnect-frontend/playwright-report/index.html"
  playwright_json_report = "farmconnect-frontend/test-results/results.json"
}

$summaryPath = Join-Path $ReportsDir "summary.json"
$summary | ConvertTo-Json -Depth 5 | Set-Content -Path $summaryPath -Encoding UTF8

$rowsHtml = ($StageResults | ForEach-Object {
  "<tr><td>$($_.Stage)</td><td>$($_.Status)</td><td>$($_.ExitCode)</td></tr>"
}) -join "`n"

$html = @"
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>FarmConnect QA Summary</title>
<style>body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f5f5f4}</style>
</head>
<body>
<h1>FarmConnect Automated QA Summary</h1>
<p><strong>Timestamp:</strong> $($summary.timestamp) | <strong>Mode:</strong> $Mode</p>
<p><strong>Staging Guard:</strong> $stagingGuardStatus</p>
<p><strong>PayU:</strong> $($summary.payu_status)</p>
<table><thead><tr><th>Stage</th><th>Status</th><th>Exit Code</th></tr></thead><tbody>
$rowsHtml
</tbody></table>
</body></html>
"@
Set-Content -Path (Join-Path $ReportsDir "summary.html") -Value $html -Encoding UTF8

Write-Host "`n================ QA SUMMARY ================" -ForegroundColor Cyan
$StageResults | Format-Table -AutoSize
Write-Host "Staging Guard: $stagingGuardStatus"
Write-Host "PayU: EXCLUDED (PayU is ON HOLD)"
Write-Host "JSON Report: $summaryPath"
Write-Host "HTML Report: $(Join-Path $ReportsDir 'summary.html')"

if ($AnyFailed) { exit 1 }
exit 0
