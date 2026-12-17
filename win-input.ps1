Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public class WinInput {
    [DllImport("user32.dll")]
    public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

    [DllImport("user32.dll")]
    public static extern bool GetCursorPos(out POINT lpPoint);

    [DllImport("user32.dll")]
    public static extern bool SetCursorPos(int X, int Y);

    [DllImport("user32.dll")]
    public static extern void mouse_event(uint dwFlags, int dx, int dy, int dwData, UIntPtr dwExtraInfo);

    [StructLayout(LayoutKind.Sequential)]
    public struct POINT { public int X; public int Y; }

    public const uint KEYEVENTF_KEYUP = 0x0002;
    public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    public const uint MOUSEEVENTF_LEFTUP = 0x0004;
    public const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
    public const uint MOUSEEVENTF_RIGHTUP = 0x0010;
    public const uint MOUSEEVENTF_WHEEL = 0x0800;

    public static void TapKey(byte vk) {
        keybd_event(vk, 0, 0, UIntPtr.Zero);
        keybd_event(vk, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    }

    public static void MoveMouseRel(int dx, int dy) {
        POINT p;
        if (GetCursorPos(out p)) {
            SetCursorPos(p.X + dx, p.Y + dy);
        }
    }

    public static void LeftClick() {
        mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, UIntPtr.Zero);
        mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, UIntPtr.Zero);
    }

    public static void RightClick() {
        mouse_event(MOUSEEVENTF_RIGHTDOWN, 0, 0, 0, UIntPtr.Zero);
        mouse_event(MOUSEEVENTF_RIGHTUP, 0, 0, 0, UIntPtr.Zero);
    }

    public static void Scroll(int delta) {
        mouse_event(MOUSEEVENTF_WHEEL, 0, 0, delta, UIntPtr.Zero);
    }
}
"@

[Console]::Out.WriteLine("READY")
[Console]::Out.Flush()

while (($line = [Console]::In.ReadLine()) -ne $null) {
    $parts = $line.Trim().Split(" ")
    $cmd = $parts[0]
    try {
        switch ($cmd) {
            "VOL_UP"    { [WinInput]::TapKey(0xAF) }
            "VOL_DOWN"  { [WinInput]::TapKey(0xAE) }
            "VOL_MUTE"  { [WinInput]::TapKey(0xAD) }
            "PLAY_PAUSE"{ [WinInput]::TapKey(0xB3) }
            "MOUSE_MOVE" {
                if ($parts.Length -ge 3) {
                    [WinInput]::MoveMouseRel([int]$parts[1], [int]$parts[2])
                }
            }
            "MOUSE_CLICK" { [WinInput]::LeftClick() }
            "MOUSE_RCLICK" { [WinInput]::RightClick() }
            "MOUSE_SCROLL" {
                if ($parts.Length -ge 2) {
                    [WinInput]::Scroll([int]$parts[1])
                }
            }
            "QUIT" { break }
        }
    } catch {}
}
