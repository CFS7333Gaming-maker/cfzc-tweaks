# Listet Autostart-Programme deines Benutzers oder schaltet eins um.
# Nutzt denselben Schalter wie der Task-Manager; geloescht wird nichts.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$ok  = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run'
$names = @()
if (Test-Path $run) { $names = @((Get-Item $run).GetValueNames() | Where-Object { $_ }) }

if ($env:CFZC_NAME) {
  if ($names -notcontains $env:CFZC_NAME) { throw 'Programm nicht gefunden' }
  if (-not (Test-Path $ok)) { New-Item $ok -Force | Out-Null }
  $bytes = New-Object byte[] 12
  if ($env:CFZC_ON -eq '1') { $bytes[0] = 2 } else {
    $bytes[0] = 3
    [BitConverter]::GetBytes([DateTime]::Now.ToFileTime()).CopyTo($bytes, 4)
  }
  [Microsoft.Win32.Registry]::SetValue($ok.Replace('HKCU:', 'HKEY_CURRENT_USER'), $env:CFZC_NAME, $bytes, [Microsoft.Win32.RegistryValueKind]::Binary)
}

$items = @(foreach ($n in $names) {
  $state = $null
  if (Test-Path $ok) { $state = (Get-Item $ok).GetValue($n) }
  @{ name = $n; command = [string](Get-Item $run).GetValue($n); on = -not ($state -and ($state[0] -band 1)) }
})
ConvertTo-Json -InputObject $items -Compress
