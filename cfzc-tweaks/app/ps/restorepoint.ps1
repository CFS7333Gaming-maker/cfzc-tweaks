# Macht einen Wiederherstellungspunkt. Startet sich dafuer einmal selbst mit Admin-Rechten.
# Exit: 0 = fertig, 2 = du hast abgelehnt, 1 = Fehler
param([switch]$Admin)
if (-not $Admin) {
  try {
    $p = Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ErrorAction Stop `
      -ArgumentList ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "{0}" -Admin' -f $PSCommandPath)
    exit $p.ExitCode
  } catch { exit 2 }
}
$ErrorActionPreference = 'Stop'
$key = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore'
$old = (Get-ItemProperty $key -ErrorAction SilentlyContinue).SystemRestorePointCreationFrequency
try {
  Enable-ComputerRestore -Drive "$env:SystemDrive\"
  # Windows erlaubt sonst nur einen Punkt pro Tag
  Set-ItemProperty $key SystemRestorePointCreationFrequency 0 -Type DWord
  $before = @(Get-ComputerRestorePoint).Count
  Checkpoint-Computer -Description 'CFZC Tweaks' -RestorePointType MODIFY_SETTINGS
  $last = @(Get-ComputerRestorePoint | Sort-Object SequenceNumber)[-1]
  if ($last.Description -ne 'CFZC Tweaks') { exit 1 }
  exit 0
} catch { exit 1 } finally {
  if ($null -eq $old) { Remove-ItemProperty $key SystemRestorePointCreationFrequency -ErrorAction SilentlyContinue }
  else { Set-ItemProperty $key SystemRestorePointCreationFrequency $old -Type DWord }
}
