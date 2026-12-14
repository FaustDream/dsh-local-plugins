$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $root 'host\install-watch.log'
$done = Join-Path $root 'host\install-watch.done'
$lock = Join-Path $root 'host\install-watch.lock'
$marker = 'C:\Users\Lynn\AppData\Local\Programs\DeepSeek Harness\resources\app\dsh-mainview-patch.json'
$install = Join-Path $root 'host\install-mainview.mjs'
$app = 'C:\Users\Lynn\AppData\Local\Programs\DeepSeek Harness'
$exe = Join-Path $app 'DeepSeek Harness.exe'
$task = 'DSH MainView Patch'

function Write-Log($text) {
  Add-Content -LiteralPath $log -Value "$(Get-Date -Format o) $text"
}

if (Test-Path -LiteralPath $marker) {
  $installed = Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json
  if ($installed.version -eq '1.1.0') {
    foreach ($name in @('DSH MainView Patch', 'DSH MainView Patch Logon')) {
      Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
    }
    exit 0
  }
  Write-Log "older patch $($installed.version) found; will upgrade to 1.1.0"
}
if (Test-Path -LiteralPath $lock) { exit 0 }
Set-Content -LiteralPath $lock -Value $PID
try {
  if (-not (Test-Path -LiteralPath $log)) { Set-Content -LiteralPath $log -Value "watcher started" }
  Write-Log "watcher running; waiting for DSH Desktop to exit"
  $clear = 0
  while ($true) {
    # Wait for the visible DSH window, not every helper/background process.
    $visible = @(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
    if ($visible.Count -eq 0) { $clear++ } else { $clear = 0 }
    if ($clear -ge 2) { break }
    Start-Sleep -Seconds 2
  }
  Write-Log "DSH Desktop window closed; stopping helper processes"
  Stop-Process -Name 'DeepSeek Harness' -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 2
  Write-Log "DSH Desktop exited; applying main-view patch"
  & node $install $app *>&1 | Tee-Object -FilePath $log -Append
  $code = $LASTEXITCODE
  Write-Log "installer exit code $code"
  if ($code -eq 0 -and (Test-Path -LiteralPath $exe)) {
    Start-Process -FilePath $exe
    Write-Log "DSH Desktop restarted"
  }
  Set-Content -LiteralPath $done -Value "exit=$code"
} finally {
  Remove-Item -LiteralPath $lock -Force -ErrorAction SilentlyContinue
}
foreach ($name in @('DSH MainView Patch', 'DSH MainView Patch Logon')) {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
}
