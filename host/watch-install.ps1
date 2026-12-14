$ErrorActionPreference = 'Stop'
$root = 'D:\DSH插件\dsh-browser-hub'
$log = Join-Path $root 'host\install-watch.log'
$done = Join-Path $root 'host\install-watch.done'
$install = Join-Path $root 'host\install-mainview.mjs'
$app = 'C:\Users\Lynn\AppData\Local\Programs\DeepSeek Harness'
$exe = Join-Path $app 'DeepSeek Harness.exe'
function Write-Log($text) {
  $line = "$(Get-Date -Format o) $text"
  Add-Content -LiteralPath $log -Value $line
}
Set-Content -LiteralPath $log -Value "watcher started; waiting for DSH Desktop to exit"
$clear = 0
while ($true) {
  $p = @(Get-CimInstance Win32_Process -Filter "Name='DeepSeek Harness.exe'")
  if ($p.Count -eq 0) { $clear++ } else { $clear = 0 }
  if ($clear -ge 3) { break }
  Start-Sleep -Seconds 2
}
Write-Log "DSH Desktop exited; applying main-view patch"
& node $install $app *>&1 | Tee-Object -FilePath $log -Append
$code = $LASTEXITCODE
Write-Log "installer exit code $code"
if ($code -eq 0 -and (Test-Path -LiteralPath $exe)) {
  Start-Process -FilePath $exe
  Write-Log "DSH Desktop restarted"
}
Set-Content -LiteralPath $done -Value "exit=$code"
