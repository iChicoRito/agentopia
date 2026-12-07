param([int]$Minutes = 60, [string]$Out = "soak-samples.csv", [int]$EverySeconds = 30)
# Soak sampler: every $EverySeconds, the CPU seconds and working set of Agentopia and of its
# WebView2 processes (their command line names our data folder). At the end, per 5-minute window:
# CPU in % of one core and the average working set, for the app and for WebView2.
function Get-Usage([object[]]$ids) {
  $cpu = 0.0; $ws = 0
  foreach ($id in $ids) { $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p) { $cpu += $p.TotalProcessorTime.TotalSeconds; $ws += $p.WorkingSet64 } }
  , @($cpu, $ws)
}
"t_s,app_cpu_s,app_ws_mb,webview_cpu_s,webview_ws_mb,webview_procs" | Set-Content -Encoding utf8 $Out
$start = Get-Date
while (((Get-Date) - $start).TotalMinutes -lt $Minutes) {
  $app = @(Get-CimInstance Win32_Process -Filter "Name='agentopia.exe' OR Name='agentic-office.exe'")
  $wv = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like "*com.agenticoffice.desktop*" })
  $a = Get-Usage $app.ProcessId; $w = Get-Usage $wv.ProcessId
  "{0:F0},{1:F2},{2:F1},{3:F2},{4:F1},{5}" -f ((Get-Date) - $start).TotalSeconds, $a[0], ($a[1] / 1MB), $w[0], ($w[1] / 1MB), $wv.Count | Add-Content -Encoding utf8 $Out
  Start-Sleep -Seconds $EverySeconds
}
$rows = @(Import-Csv $Out | ForEach-Object { [pscustomobject]@{ t = [double]$_.t_s; ac = [double]$_.app_cpu_s; aw = [double]$_.app_ws_mb; wc = [double]$_.webview_cpu_s; ww = [double]$_.webview_ws_mb } })
"window      app CPU %   app MB   webview CPU %   webview MB"
for ($from = 0; $from -lt $Minutes * 60; $from += 300) {
  $win = @($rows | Where-Object { $_.t -ge $from -and $_.t -lt $from + 300 })
  if ($win.Count -lt 2) { continue }
  $dt = $win[-1].t - $win[0].t
  "{0,3}-{1,3} min  {2,8:F1}  {3,7:F0}  {4,13:F1}  {5,11:F0}" -f ($from / 60), (($from + 300) / 60), (($win[-1].ac - $win[0].ac) / $dt * 100), (($win | Measure-Object aw -Average).Average), (($win[-1].wc - $win[0].wc) / $dt * 100), (($win | Measure-Object ww -Average).Average)
}
