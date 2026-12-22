# Fragt Windows nach Admin-Rechten und importiert dann genau eine .reg-Datei.
# Exit: 0 = importiert, 2 = du hast abgelehnt, 1 = Fehler
$reg = Join-Path $env:SystemRoot 'System32\reg.exe'
try {
  $p = Start-Process -FilePath $reg -ArgumentList ('import "{0}"' -f $env:CFZC_REG) -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ErrorAction Stop
  exit $p.ExitCode
} catch {
  $e = $_.Exception
  while ($e) { if ($e.NativeErrorCode -eq 1223 -or $e.HResult -eq -2147023673) { exit 2 }; $e = $e.InnerException }
  if (([string]$_) -match 'cancel|abgebrochen') { exit 2 }
  exit 1
}
