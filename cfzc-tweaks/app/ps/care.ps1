# Startet eine der festen Wartungs-Aufgaben. Andere Befehle nimmt das Skript nicht an.
$drive = $env:SystemDrive
$tasks = @{
  repair  = 'title CFZC Tweaks & DISM /Online /Cleanup-Image /RestoreHealth & sfc /scannow & echo. & pause'
  cleanup = 'title CFZC Tweaks & DISM /Online /Cleanup-Image /StartComponentCleanup & echo. & pause'
  drive   = "title CFZC Tweaks & defrag $drive /O /U & echo. & pause"
  check   = "title CFZC Tweaks & chkdsk $drive /scan & echo. & pause"
}
if ($env:CFZC_TASK -eq 'dns') { Clear-DnsClientCache; exit 0 }
if (-not $tasks.ContainsKey($env:CFZC_TASK)) { exit 1 }
try { Start-Process -FilePath "$env:SystemRoot\System32\cmd.exe" -ArgumentList "/c $($tasks[$env:CFZC_TASK])" -Verb RunAs -ErrorAction Stop; exit 0 } catch { exit 2 }
