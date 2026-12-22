# Liest Prozessor, Grafikkarte, RAM, Festplatte und Monitore. Aendert nichts.
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public class CfzcScreen { public int width; public int height; public int hz; public int maxHz; }
public static class CfzcDisplays {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Device {
    public int cb;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Name;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Text;
    public int Flags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Id;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Key;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Mode {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    public short SpecVersion, DriverVersion, Size, DriverExtra;
    public int Fields, X, Y, Orientation, FixedOutput;
    public short Color, Duplex, YResolution, TTOption, Collate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string FormName;
    public short LogPixels;
    public int BitsPerPel, Width, Height, Flags, Frequency;
    public int I1, I2, I3, I4, I5, I6, I7, I8;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "EnumDisplayDevicesW")]
  static extern bool EnumDisplayDevices(string dev, uint i, ref Device d, uint flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode, EntryPoint = "EnumDisplaySettingsW")]
  static extern bool EnumDisplaySettings(string dev, int mode, ref Mode m);
  public static int ModeSize() { return Marshal.SizeOf(typeof(Mode)); }
  public static CfzcScreen[] List() {
    List<CfzcScreen> all = new List<CfzcScreen>();
    Device d = new Device(); d.cb = Marshal.SizeOf(typeof(Device));
    for (uint i = 0; EnumDisplayDevices(null, i, ref d, 0); i++) {
      if ((d.Flags & 1) != 0) {
        Mode m = new Mode(); m.Size = (short)Marshal.SizeOf(typeof(Mode));
        if (EnumDisplaySettings(d.Name, -1, ref m)) {
          CfzcScreen s = new CfzcScreen();
          s.width = m.Width; s.height = m.Height; s.hz = m.Frequency; s.maxHz = m.Frequency;
          for (int k = 0; EnumDisplaySettings(d.Name, k, ref m); k++)
            if (m.Width == s.width && m.Height == s.height && m.Frequency > s.maxHz) s.maxHz = m.Frequency;
          all.Add(s);
        }
      }
      d.cb = Marshal.SizeOf(typeof(Device));
    }
    return all.ToArray();
  }
}
'@
function Try-Get($block) { try { & $block } catch { $null } }
$sys = $env:SystemDrive.TrimEnd(':')
$cpu = Try-Get { (Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object -First 1).Name.Trim() }
$gpu = @(Try-Get { Get-CimInstance Win32_VideoController -ErrorAction Stop | Where-Object { $_.PNPDeviceID -like 'PCI*' } | ForEach-Object {
  @{ name = $_.Name; driver = $(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') }) } } })
$sticks = @(Try-Get { Get-CimInstance Win32_PhysicalMemory -ErrorAction Stop | ForEach-Object {
  @{ rated = [int]$_.Speed; now = [int]$_.ConfiguredClockSpeed; form = [int]$_.FormFactor } } })
$disk = Try-Get { $d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($sys):'" -ErrorAction Stop; @{ free = [long]$d.FreeSpace; size = [long]$d.Size } }
$media = Try-Get { $n = (Get-Partition -DriveLetter $sys -ErrorAction Stop).DiskNumber
  [string](Get-PhysicalDisk -ErrorAction Stop | Where-Object { $_.DeviceId -eq "$n" } | Select-Object -First 1).MediaType }
$battery = Try-Get { Get-CimInstance Win32_Battery -ErrorAction Stop | Select-Object -First 1 }
$hags = Try-Get { (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers' -ErrorAction Stop).HwSchMode }
$screens = @(Try-Get { [CfzcDisplays]::List() })
@{ cpu = $cpu; gpu = $gpu; sticks = $sticks; disk = $disk; media = $media; hags = $hags; screens = $screens
   laptop = [bool]$battery; onBattery = [bool]($battery -and $battery.BatteryStatus -eq 1) } | ConvertTo-Json -Depth 4 -Compress
