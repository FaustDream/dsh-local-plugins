$ErrorActionPreference = 'Stop'
Start-Sleep -Seconds 8
$visible = @(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
foreach ($p in $visible) { try { [void]$p.CloseMainWindow() } catch {} }
Start-Sleep -Seconds 5
$visible = @(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 })
foreach ($p in $visible) { try { Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue } catch {} }
try { Unregister-ScheduledTask -TaskName 'DSH MainView Trigger' -Confirm:$false -ErrorAction SilentlyContinue } catch {}
