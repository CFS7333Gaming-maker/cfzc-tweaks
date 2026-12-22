# Misst 2 Sekunden lang, welche Programme Prozessor und RAM benutzen.
# Mit CFZC_CLOSE wird ein Programm hoeflich geschlossen (wie Klick auf das X).
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$win = "$env:windir\"
function Is-Windows($p) { -not $p.Path -or $p.Path.StartsWith($win, [StringComparison]::OrdinalIgnoreCase) }

if ($env:CFZC_CLOSE) {
  Get-Process -Name ([WildcardPattern]::Escape($env:CFZC_CLOSE)) -ErrorAction SilentlyContinue |
    Where-Object { $_.MainWindowHandle -ne 0 -and -not (Is-Windows $_) } | ForEach-Object { [void]$_.CloseMainWindow() }
  Start-Sleep -Milliseconds 1200
}

$cores = [Environment]::ProcessorCount
$first = @{}
foreach ($p in Get-Process) { try { $first[$p.Id] = $p.TotalProcessorTime.TotalMilliseconds } catch {} }
$watch = [Diagnostics.Stopwatch]::StartNew()
Start-Sleep -Seconds 2
$after = Get-Process; $ms = $watch.ElapsedMilliseconds
$skip = @($env:CFZC_SELF, 'Idle', 'powershell', 'conhost', 'Memory Compression')
$rows = foreach ($g in ($after | Where-Object { $skip -notcontains $_.Name } | Group-Object Name)) {
  $used = 0; $ram = 0; $label = $null; $canClose = $false
  foreach ($p in $g.Group) {
    if ($first.ContainsKey($p.Id)) { try { $used += $p.TotalProcessorTime.TotalMilliseconds - $first[$p.Id] } catch {} }
    $ram += $p.WorkingSet64
    if (-not $label) { try { $label = $p.Description } catch {} }
    if ($p.MainWindowHandle -ne 0 -and -not (Is-Windows $p)) { $canClose = $true }
  }
  @{ name = $g.Name; label = $(if ($label) { $label } else { $g.Name }); cpu = [math]::Round(100 * $used / $ms / $cores, 1); ram = [long]$ram; canClose = $canClose }
}
$top = @($rows | Sort-Object { $_.cpu * 1.0 + $_.ram / 1GB * 3 } -Descending | Select-Object -First 12)
ConvertTo-Json -InputObject $top -Compress
