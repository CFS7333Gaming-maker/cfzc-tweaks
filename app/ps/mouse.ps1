# Laedt die Maus-Einstellung aus der Registry sofort, ohne neu anzumelden.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System.Runtime.InteropServices;
public static class CfzcMouse {
  [DllImport("user32.dll", SetLastError = true)]
  static extern bool SystemParametersInfo(uint action, uint param, int[] data, uint flags);
  public static bool Apply(int t1, int t2, int speed) {
    return SystemParametersInfo(0x0004, 0, new int[] { t1, t2, speed }, 2);
  }
}
'@
$m = Get-ItemProperty 'HKCU:\Control Panel\Mouse'
if (-not [CfzcMouse]::Apply([int]$m.MouseThreshold1, [int]$m.MouseThreshold2, [int]$m.MouseSpeed)) { exit 1 }
