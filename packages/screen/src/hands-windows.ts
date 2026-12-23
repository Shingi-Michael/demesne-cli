/// Demesne's hands on Windows: the Windows half of computer use (pass 283).
/// The same JSON-lines commands as the Mac helper in hands.ts, answered by a
/// small C# program compiled once with the csc.exe that ships with the .NET
/// Framework in every Windows 10 and 11, so nothing has to be installed. It
/// reads an app's window through UI Automation, pictures it with PrintWindow
/// (even behind other windows), acts from behind through UI Automation
/// patterns and messages posted to the app's own windows, and uses SendInput
/// only when an action is taken in front. While a chat holds the computer it
/// draws the soft grey edge, a grey dot in the notification area and its own
/// pointer, all left out of screenshots; Esc anywhere stops it.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, win32 } from "node:path";
import { Hands, type HandsBounds, type HandsLauncher } from "./hands.ts";
import { runCommand, type ScreenOptions } from "./index.ts";

export const WIN_HANDS = String.raw`// Demesne's hands on Windows (the Windows half of pass 283). One long-lived
// process, one JSON command per line on stdin, one JSON reply per line on
// stdout, the same commands as the Mac helper. It sees an app's window
// through UI Automation (a numbered outline of its controls) and PrintWindow
// (a picture of the window even behind others), acts from behind where the
// app allows it (UI Automation patterns, messages posted to the app's own
// window) and otherwise with SendInput, borrowing the real pointer and
// keyboard for that one action. While Demesne holds the computer it draws a
// soft grey light around every screen's edge, a small sign in the
// notification area and its own grey pointer, all kept out of screenshots.
// Esc anywhere, or a click on the sign, stops it.
//
// Written for the C# 5 compiler that ships with the .NET Framework
// (csc.exe in %WINDIR%\Microsoft.NET), so nothing has to be installed.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Automation.Text;
using System.Windows.Forms;

namespace DemesneHands {

class Fail : Exception { public Fail(string message) : base(message) {} }
class Dimmed : Exception {}

static class Native {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  public delegate IntPtr HookProc(int code, IntPtr w, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int W, H; }
  [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct BLEND { public byte Op, Flags, Alpha, Format; }
  [StructLayout(LayoutKind.Sequential)] public struct GUITHREADINFO { public int cbSize, flags; public IntPtr active, focus, capture, menuOwner, moveSize, caret; public RECT caretRect; }
  [StructLayout(LayoutKind.Sequential)] public struct KBDLL { public uint vk, scan, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct INPUTUNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public INPUTUNION u; }

  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr parent, EnumProc p, IntPtr l);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
  [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr h, int i, int v);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern IntPtr ChildWindowFromPointEx(IntPtr h, POINT p, uint flags);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO info);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint code, uint type);
  [DllImport("user32.dll")] public static extern short VkKeyScan(char c);
  [DllImport("user32.dll")] public static extern IntPtr SetWindowsHookEx(int id, HookProc p, IntPtr mod, uint thread);
  [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool UnhookWindowsHookEx(IntPtr hook);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr GetModuleHandle(string name);
  [DllImport("user32.dll")] public static extern bool UpdateLayeredWindow(IntPtr h, IntPtr dst, ref POINT at, ref SIZE size, IntPtr src, ref POINT from, int key, ref BLEND blend, int flags);
  [DllImport("user32.dll", EntryPoint = "UpdateLayeredWindow")] public static extern bool UpdateLayeredAlpha(IntPtr h, IntPtr dst, IntPtr at, IntPtr size, IntPtr src, IntPtr from, int key, ref BLEND blend, int flags);
  [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] public static extern bool DeleteDC(IntPtr dc);
  [DllImport("gdi32.dll")] public static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
  [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr obj);
  [DllImport("user32.dll")] public static extern bool SetWindowDisplayAffinity(IntPtr h, uint affinity);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  [DllImport("user32.dll")] public static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
  [DllImport("user32.dll")] public static extern bool CloseDesktop(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern bool GetUserObjectInformation(IntPtr h, int index, StringBuilder info, int length, out int needed);
  [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr h, int flags, StringBuilder name, ref int size);
  [DllImport("advapi32.dll")] public static extern bool OpenProcessToken(IntPtr process, uint access, out IntPtr token);
  [DllImport("advapi32.dll")] public static extern bool GetTokenInformation(IntPtr token, int kind, out int value, int length, out int needed);
  [DllImport("kernel32.dll")] public static extern IntPtr GetCurrentProcess();

  public const int GWL_EXSTYLE = -20;
  public const int WS_EX_TOPMOST = 0x8, WS_EX_TRANSPARENT = 0x20, WS_EX_TOOLWINDOW = 0x80, WS_EX_LAYERED = 0x80000, WS_EX_NOACTIVATE = 0x8000000;
  public const uint GW_OWNER = 4, GW_ENABLEDPOPUP = 6, GA_ROOT = 2;
  public const uint WM_KEYDOWN = 0x100, WM_KEYUP = 0x101, WM_CHAR = 0x102, WM_MOUSEMOVE = 0x200, WM_LBUTTONDOWN = 0x201, WM_LBUTTONUP = 0x202, WM_LBUTTONDBLCLK = 0x203,
    WM_RBUTTONDOWN = 0x204, WM_RBUTTONUP = 0x205, WM_MBUTTONDOWN = 0x207, WM_MBUTTONUP = 0x208, WM_MOUSEWHEEL = 0x20A, WM_MOUSEHWHEEL = 0x20E;
  public static readonly IntPtr MARK = new IntPtr(0x44454D45); // input Demesne sends carries this, so its own Esc never stops it

  public static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowText(h, s, 512); return s.ToString(); }
  public static string Class(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  public static uint Pid(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return pid; }
  public static uint Thread(IntPtr h) { uint pid; return GetWindowThreadProcessId(h, out pid); }
  public static int ExStyle(IntPtr h) { return GetWindowLong(h, GWL_EXSTYLE); }
  public static bool Cloaked(IntPtr h) { int v; return DwmGetWindowAttribute(h, 14, out v, 4) == 0 && v != 0; }
  /// The window's visible frame, without the invisible resize border.
  public static Rectangle Frame(IntPtr h) {
    RECT r;
    if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(h, out r);
    return Rectangle.FromLTRB(r.L, r.T, r.R, r.B);
  }
  public static Rectangle WindowRect(IntPtr h) { RECT r; GetWindowRect(h, out r); return Rectangle.FromLTRB(r.L, r.T, r.R, r.B); }
  public static IntPtr Pack(int lo, int hi) { return new IntPtr((hi << 16) | (lo & 0xFFFF)); }
}

static class Program {
  static readonly object writeLock = new object();
  static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 64 };
  public static Host host;
  public static Action giveBack;
  public static volatile bool halted;

  public static void Emit(Dictionary<string, object> value) {
    var line = json.Serialize(value);
    lock (writeLock) { Console.Out.Write(line); Console.Out.Write("\n"); Console.Out.Flush(); }
  }

  [STAThread]
  static void Main() {
    try { if (!Native.SetProcessDpiAwarenessContext(new IntPtr(-4))) Native.SetProcessDPIAware(); } catch { try { Native.SetProcessDPIAware(); } catch {} }
    Console.InputEncoding = new UTF8Encoding(false);
    var stdout = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); stdout.AutoFlush = false;
    Console.SetOut(stdout);
    Application.EnableVisualStyles();
    host = new Host();
    var created = host.Handle; // the window that owns the sign, the edge and the pointer
    var reader = new Thread(Read);
    reader.IsBackground = true;
    reader.SetApartmentState(ApartmentState.MTA);
    reader.Start();
    Emit(new Dictionary<string, object> { { "ready", true } });
    Application.Run();
  }

  static void Read() {
    var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    string line;
    while ((line = input.ReadLine()) != null) {
      if (line.Trim().Length == 0) continue;
      Dictionary<string, object> command;
      try { command = json.Deserialize<Dictionary<string, object>>(line); } catch { Emit(new Dictionary<string, object> { { "error", "that line isn't a JSON command" }, { "id", 0 } }); continue; }
      if (command == null) continue;
      Dictionary<string, object> reply;
      try { reply = Commands.Handle(command); }
      catch (Fail failure) { reply = new Dictionary<string, object> { { "error", failure.Message } }; }
      catch (Exception error) { reply = new Dictionary<string, object> { { "error", error.Message } }; }
      // A borrowed app goes back behind, and the pointer home.
      if (giveBack != null) { var back = giveBack; giveBack = null; try { back(); } catch {} }
      reply["id"] = command.ContainsKey("id") ? command["id"] : 0;
      Emit(reply);
    }
    try { host.Invoke((Action)(() => { Sign.Hide(); Ghost.Hide(); Application.ExitThread(); })); } catch {}
    Environment.Exit(0);
  }

  /// Runs on the window thread, where the sign, edge, pointer and Esc hook live.
  public static void OnUi(Action action) { if (host.InvokeRequired) host.Invoke(action); else action(); }
}

/// An invisible window that owns the window thread.
class Host : Form {
  public Host() { ShowInTaskbar = false; FormBorderStyle = FormBorderStyle.None; Opacity = 0; Size = new Size(1, 1); StartPosition = FormStartPosition.Manual; Location = new Point(-32000, -32000); }
  protected override void SetVisibleCore(bool value) { base.SetVisibleCore(false); }
}

// ── Layered windows: the edge and the pointer ──────────────────────────

/// A window that shows a picture with its own transparency, takes no clicks,
/// never takes the focus and is left out of screenshots.
class Overlay : Form {
  public Overlay() { FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; TopMost = true; }
  protected override CreateParams CreateParams {
    get { var p = base.CreateParams; p.ExStyle |= Native.WS_EX_LAYERED | Native.WS_EX_TRANSPARENT | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE | Native.WS_EX_TOPMOST; return p; }
  }
  protected override bool ShowWithoutActivation { get { return true; } }
  bool hidden;
  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    // WDA_EXCLUDEFROMCAPTURE (Windows 10 2004 and later): not in any picture.
    hidden = Native.SetWindowDisplayAffinity(Handle, 0x11);
  }
  public bool KeptOutOfPictures { get { return hidden; } }
  public void Draw(Bitmap picture, Point at, byte alpha) {
    var screen = Native.GetDC(IntPtr.Zero);
    var dc = Native.CreateCompatibleDC(screen);
    var bits = picture.GetHbitmap(Color.FromArgb(0));
    var old = Native.SelectObject(dc, bits);
    try {
      var size = new Native.SIZE { W = picture.Width, H = picture.Height };
      var from = new Native.POINT();
      var to = new Native.POINT { X = at.X, Y = at.Y };
      var blend = new Native.BLEND { Op = 0, Flags = 0, Alpha = alpha, Format = 1 };
      Native.UpdateLayeredWindow(Handle, screen, ref to, ref size, dc, ref from, 0, ref blend, 2);
    } finally {
      Native.SelectObject(dc, old); Native.DeleteObject(bits); Native.DeleteDC(dc); Native.ReleaseDC(IntPtr.Zero, screen);
    }
  }
  public void Fade(byte alpha) {
    var blend = new Native.BLEND { Op = 0, Flags = 0, Alpha = alpha, Format = 1 };
    Native.UpdateLayeredAlpha(Handle, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, 0, ref blend, 2);
  }
}

/// The sign (pass 283 B edge + pass 284 A sign): a soft grey light that
/// breathes around every screen's edge, and a grey dot in the notification
/// area naming the app, with Esc to stop. A click on the dot stops too.
static class Sign {
  static List<Overlay> edges = new List<Overlay>();
  static NotifyIcon dot;
  static System.Windows.Forms.Timer breath;
  static IntPtr hook = IntPtr.Zero;
  static Native.HookProc hookProc; // kept, so the collector leaves it alone
  public static volatile bool armed;
  static bool swallowUp;
  static int tick;

  public static bool Show(string app) {
    var escaped = false;
    Program.OnUi(() => {
      if (edges.Count == 0) {
        foreach (var screen in Screen.AllScreens) {
          var edge = new Overlay();
          var b = screen.Bounds;
          edge.Bounds = b;
          edge.Show();
          edge.Draw(EdgePicture(b.Width, b.Height), b.Location, 140);
          edges.Add(edge);
        }
        breath = new System.Windows.Forms.Timer { Interval = 50 };
        breath.Tick += (s, e) => {
          tick++;
          var alpha = (byte)(120 + 70 * (0.5 + 0.5 * Math.Sin(tick * 50 / 2600.0 * 2 * Math.PI)));
          foreach (var edge in edges) edge.Fade(alpha);
        };
        breath.Start();
      }
      if (dot == null) {
        dot = new NotifyIcon { Icon = DotIcon(), Visible = true };
        dot.MouseClick += (s, e) => StopNow("sign");
      }
      var words = "Demesne is using " + app + " · Esc to stop";
      dot.Text = words.Length > 63 ? words.Substring(0, 62) + "…" : words;
      if (hook == IntPtr.Zero) {
        hookProc = KeyHook;
        hook = Native.SetWindowsHookEx(13, hookProc, Native.GetModuleHandle(null), 0);
      }
      escaped = hook != IntPtr.Zero;
      armed = true;
      Program.halted = false;
    });
    return escaped;
  }

  public static void Hide() {
    Program.OnUi(() => {
      armed = false;
      if (breath != null) { breath.Stop(); breath.Dispose(); breath = null; }
      foreach (var edge in edges) { edge.Close(); edge.Dispose(); }
      edges.Clear();
      if (dot != null) { dot.Visible = false; dot.Dispose(); dot = null; }
      if (hook != IntPtr.Zero) { Native.UnhookWindowsHookEx(hook); hook = IntPtr.Zero; }
      Ghost.Hide();
    });
  }

  static void StopNow(string how) {
    if (!armed) return;
    armed = false;
    Program.halted = true;
    Program.Emit(new Dictionary<string, object> { { "event", "stop" }, { "by", how } });
  }

  /// Esc anywhere stops the turn, and is swallowed so nothing on screen gets it.
  static IntPtr KeyHook(int code, IntPtr w, IntPtr l) {
    if (code >= 0) {
      var key = (Native.KBDLL)Marshal.PtrToStructure(l, typeof(Native.KBDLL));
      if (key.vk == 0x1B && key.extra != Native.MARK) {
        var down = w.ToInt32() == 0x100 || w.ToInt32() == 0x104;
        if (down && armed) { swallowUp = true; StopNow("esc"); return new IntPtr(1); }
        if (!down && swallowUp) { swallowUp = false; return new IntPtr(1); }
      }
    }
    return Native.CallNextHookEx(hook, code, w, l);
  }

  /// A grey light, strongest at the very edge, gone 28 pixels in; the middle is clear.
  static Bitmap EdgePicture(int width, int height) {
    var band = Math.Max(16, (int)(28 * Ghost.Dpi()));
    var picture = new Bitmap(width, height, PixelFormat.Format32bppPArgb);
    var data = picture.LockBits(new Rectangle(0, 0, width, height), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
    var row = new int[width];
    for (var y = 0; y < height; y++) {
      var dy = Math.Min(y, height - 1 - y);
      for (var x = 0; x < width; x++) {
        var d = Math.Min(dy, Math.Min(x, width - 1 - x));
        if (d >= band) { row[x] = 0; continue; }
        var t = 1.0 - (double)d / band;
        var a = (int)(150 * t * t);
        row[x] = (a << 24) | ((a * 176 / 255) << 16) | ((a * 180 / 255) << 8) | (a * 190 / 255);
      }
      Marshal.Copy(row, 0, data.Scan0 + y * data.Stride, width);
    }
    picture.UnlockBits(data);
    return picture;
  }

  static Icon DotIcon() {
    var picture = new Bitmap(16, 16, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(picture)) {
      g.SmoothingMode = SmoothingMode.AntiAlias;
      using (var brush = new SolidBrush(Color.FromArgb(255, 150, 152, 160))) g.FillEllipse(brush, 3, 3, 10, 10);
      using (var rim = new Pen(Color.FromArgb(200, 230, 232, 238), 1)) g.DrawEllipse(rim, 3, 3, 10, 10);
    }
    return Icon.FromHandle(picture.GetHicon());
  }
}

/// Demesne's own pointer (pass 285 B): a frosted silver arrow that glides to
/// each spot in 120 ms, leans into the move and dips on each click, so the
/// person sees where it acts while their own pointer stays put.
static class Ghost {
  static Overlay window;
  static Point at;
  const int SIZE = 40;
  public static double Dpi() { using (var g = Graphics.FromHwnd(IntPtr.Zero)) return g.DpiX / 96.0; }

  static Bitmap Arrow(double lean, double squash) {
    var scale = Dpi();
    var size = (int)(SIZE * scale);
    var picture = new Bitmap(size, size, PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(picture)) {
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.TranslateTransform((float)(6 * scale), (float)(4 * scale));
      g.RotateTransform((float)lean);
      g.ScaleTransform((float)(scale * squash), (float)(scale * squash));
      var path = new GraphicsPath();
      path.AddLines(new[] { new PointF(0, 0), new PointF(0, 22), new PointF(6, 17), new PointF(10, 26), new PointF(14, 24), new PointF(10, 16), new PointF(17, 16) });
      path.CloseFigure();
      using (var shadow = (GraphicsPath)path.Clone()) {
        var m = new Matrix(); m.Translate(1.2f, 2f); shadow.Transform(m);
        using (var brush = new SolidBrush(Color.FromArgb(70, 0, 0, 0))) g.FillPath(brush, shadow);
      }
      using (var brush = new LinearGradientBrush(new RectangleF(0, 0, 18, 27), Color.FromArgb(240, 246, 247, 250), Color.FromArgb(235, 170, 174, 184), 70f)) g.FillPath(brush, path);
      using (var rim = new Pen(Color.FromArgb(220, 110, 114, 124), 1.1f)) { rim.LineJoin = LineJoin.Round; g.DrawPath(rim, path); }
    }
    return picture;
  }

  static void Place(Point p, double lean, double squash) {
    var scale = Dpi();
    var tip = new Point(p.X - (int)(6 * scale), p.Y - (int)(4 * scale));
    using (var picture = Arrow(lean, squash)) window.Draw(picture, tip, 255);
  }

  public static void To(Point p) {
    if (window == null) {
      Program.OnUi(() => { window = new Overlay(); window.Bounds = new Rectangle(p.X, p.Y, 1, 1); window.Show(); Place(p, 0, 1); });
      at = p;
      return;
    }
    var from = at;
    var lean = Math.Max(-14, Math.Min(14, (p.X - from.X) / 18.0));
    var started = Stopwatch.StartNew();
    while (true) {
      var t = Math.Min(1.0, started.ElapsedMilliseconds / 120.0);
      var e = 1 - Math.Pow(1 - t, 3); // quick out
      var now = new Point((int)(from.X + (p.X - from.X) * e), (int)(from.Y + (p.Y - from.Y) * e));
      var leaning = lean * Math.Sin(Math.PI * t);
      Program.OnUi(() => Place(now, leaning, 1));
      if (t >= 1) break;
      Thread.Sleep(12);
    }
    at = p;
  }

  public static void Tap() {
    if (window == null) return;
    var p = at;
    Program.OnUi(() => Place(p, 0, 0.86));
    Thread.Sleep(70);
    Program.OnUi(() => Place(p, 0, 1));
  }

  public static void Hide() {
    Program.OnUi(() => { if (window != null) { window.Close(); window.Dispose(); window = null; } });
  }
}

// ── Finding apps and their windows ─────────────────────────────────────

static class Apps {
  static readonly Dictionary<uint, string[]> names = new Dictionary<uint, string[]>();
  static readonly Dictionary<string, string> ALIASES = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
    { "file explorer", "explorer" }, { "windows explorer", "explorer" }, { "explorer", "explorer" }, { "command prompt", "cmd" },
    { "paint", "mspaint" }, { "word", "winword" }, { "microsoft word", "winword" }, { "excel", "excel" }, { "microsoft excel", "excel" },
    { "powerpoint", "powerpnt" }, { "microsoft powerpoint", "powerpnt" }, { "outlook", "outlook" }, { "task manager", "taskmgr" },
  };

  /// What an app is called: its process name, its description and product
  /// name (Microsoft Word for WINWORD), so the model can use either.
  public static string[] Names(uint pid) {
    string[] found;
    if (names.TryGetValue(pid, out found)) return found;
    var list = new List<string>();
    try {
      var process = Process.GetProcessById((int)pid);
      list.Add(process.ProcessName);
      try {
        var info = process.MainModule.FileVersionInfo;
        if (!string.IsNullOrEmpty(info.FileDescription)) list.Add(info.FileDescription.Trim());
        if (!string.IsNullOrEmpty(info.ProductName)) list.Add(info.ProductName.Trim());
      } catch {
        var path = ImagePath(pid);
        if (path != null) {
          try { var info = FileVersionInfo.GetVersionInfo(path); if (!string.IsNullOrEmpty(info.FileDescription)) list.Add(info.FileDescription.Trim()); if (!string.IsNullOrEmpty(info.ProductName)) list.Add(info.ProductName.Trim()); } catch {}
        }
      }
    } catch {}
    found = list.ToArray();
    names[pid] = found;
    return found;
  }

  static string ImagePath(uint pid) {
    var h = Native.OpenProcess(0x1000, false, pid);
    if (h == IntPtr.Zero) return null;
    try { var s = new StringBuilder(1024); var n = s.Capacity; return Native.QueryFullProcessImageName(h, 0, s, ref n) ? s.ToString() : null; } finally { Native.CloseHandle(h); }
  }

  /// The name people know a window's app by: a Store app's own window sits
  /// in ApplicationFrameHost, so it goes by the app inside or its title.
  public static string Display(IntPtr h) {
    var pid = Native.Pid(h);
    var inner = Inner(h);
    if (inner != 0) { var n = Names(inner); return n.Length > 1 ? n[1] : n.Length > 0 ? n[0] : Native.Title(h); }
    var all = Names(pid);
    if (all.Length == 0) return "";
    if (all[0].Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase)) return Native.Title(h);
    var name = all.Length > 1 ? all[1] : all[0];
    // Some apps describe themselves by their file name (Notepad.exe).
    return name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ? name.Substring(0, name.Length - 4) : name;
  }

  /// The process of a Store app hosted in an ApplicationFrameHost window.
  public static uint Inner(IntPtr h) {
    var pid = Native.Pid(h);
    var own = Names(pid);
    if (own.Length == 0 || !own[0].Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase)) return 0;
    uint found = 0;
    Native.EnumChildWindows(h, (c, l) => { var p = Native.Pid(c); if (p != pid) { found = p; return false; } return true; }, IntPtr.Zero);
    return found;
  }

  static string Norm(string s) { return s.Trim().ToLowerInvariant().Replace(".exe", ""); }

  public static bool Matches(IntPtr h, string app) {
    var want = Norm(app);
    string alias;
    if (ALIASES.TryGetValue(want, out alias)) want = alias;
    foreach (var pid in new[] { Native.Pid(h), Inner(h) }) {
      if (pid == 0) continue;
      foreach (var n in Names(pid)) if (Norm(n) == want) return true;
    }
    var host = Names(Native.Pid(h));
    if (host.Length > 0 && host[0].Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase) && Norm(Native.Title(h)).EndsWith(want)) return true;
    return false;
  }

  /// A window someone would call a window: shown, not a tool palette, not
  /// on another desktop, not tiny.
  public static bool Usable(IntPtr h, bool minimisedToo) {
    if (!Native.IsWindowVisible(h) || Native.Cloaked(h)) return false;
    // Tool windows are palettes and the popup hosts newer apps use for
    // tooltips and menus (Notepad's PopupHost); a dialog in front of its
    // owner is found through the owner instead.
    if ((Native.ExStyle(h) & Native.WS_EX_TOOLWINDOW) != 0) return false;
    if (Native.Title(h) == "PopupHost") return false;
    if (Native.IsIconic(h)) return minimisedToo;
    var f = Native.Frame(h);
    return f.Width >= 40 && f.Height >= 40;
  }

  /// The app's windows, front to back.
  public static List<IntPtr> Windows(string app) {
    var list = new List<IntPtr>();
    var me = (uint)Process.GetCurrentProcess().Id;
    Native.EnumWindows((h, l) => { if (Native.Pid(h) != me && Usable(h, true) && Matches(h, app)) list.Add(h); return true; }, IntPtr.Zero);
    return list;
  }

  /// The app's main window in front: an owned dialog is reached through its owner.
  public static IntPtr Front(string app) {
    foreach (var h in Windows(app)) if (!Native.IsIconic(h) && Native.GetWindow(h, Native.GW_OWNER) == IntPtr.Zero) return h;
    foreach (var h in Windows(app)) if (!Native.IsIconic(h)) return h;
    var all = Windows(app);
    return all.Count > 0 ? all[0] : IntPtr.Zero;
  }

  /// Does this window's process run as administrator while Demesne doesn't?
  /// Windows then keeps Demesne out of it (UIPI), and it's an admin's window anyway.
  public static bool Elevated(IntPtr h) {
    return ElevatedPid(Native.Pid(h)) && !ElevatedPid((uint)Process.GetCurrentProcess().Id);
  }
  static bool ElevatedPid(uint pid) {
    var p = Native.OpenProcess(0x1000, false, pid);
    if (p == IntPtr.Zero) return false;
    try {
      IntPtr token;
      if (!Native.OpenProcessToken(p, 0x8, out token)) return false;
      try { int value, needed; return Native.GetTokenInformation(token, 20, out value, 4, out needed) && value != 0; } finally { Native.CloseHandle(token); }
    } finally { Native.CloseHandle(p); }
  }

  /// Bring a window to the front. Windows lets only the app in front hand
  /// the front over, so Demesne first joins the front app's input thread.
  public static void Activate(IntPtr h) {
    if (h == IntPtr.Zero || !Native.IsWindow(h)) return;
    if (Native.IsIconic(h)) Native.ShowWindow(h, 9);
    if (Native.GetForegroundWindow() == h) return;
    var front = Native.GetForegroundWindow();
    var mine = Native.GetCurrentThreadId();
    var theirs = front != IntPtr.Zero ? Native.Thread(front) : 0;
    var attached = theirs != 0 && theirs != mine && Native.AttachThreadInput(mine, theirs, true);
    try {
      // Windows lets the process that sent the last input take the front.
      // A press of an unassigned key (0xE8), marked as Demesne's, counts
      // without doing anything; a lone Alt would show apps' key tips.
      Input.Keys(new[] { Input.Key(0xE8, false), Input.Key(0xE8, true) });
      Native.BringWindowToTop(h);
      Native.SetForegroundWindow(h);
    } finally { if (attached) Native.AttachThreadInput(mine, theirs, false); }
    Thread.Sleep(60);
  }
}

// ── Input ──────────────────────────────────────────────────────────────

static class Input {
  public static Native.INPUT Key(ushort vk, bool up) {
    var i = new Native.INPUT { type = 1 };
    i.u.ki = new Native.KEYBDINPUT { vk = vk, scan = (ushort)Native.MapVirtualKey(vk, 0), flags = (uint)((up ? 2 : 0) | (Extended(vk) ? 1 : 0)), extra = Native.MARK };
    return i;
  }
  static bool Extended(ushort vk) { return (vk >= 0x21 && vk <= 0x2E) || vk == 0x5B || vk == 0x5C; }
  public static Native.INPUT Unicode(char c, bool up) {
    var i = new Native.INPUT { type = 1 };
    i.u.ki = new Native.KEYBDINPUT { vk = 0, scan = c, flags = (uint)(4 | (up ? 2 : 0)), extra = Native.MARK };
    return i;
  }
  public static void Keys(Native.INPUT[] inputs) { Native.SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(Native.INPUT))); }

  static Native.INPUT Mouse(uint flags, Point p, uint data) {
    var screen = SystemInformation.VirtualScreen;
    var i = new Native.INPUT { type = 0 };
    i.u.mi = new Native.MOUSEINPUT {
      dx = (int)Math.Round((p.X - screen.Left) * 65535.0 / Math.Max(1, screen.Width - 1)),
      dy = (int)Math.Round((p.Y - screen.Top) * 65535.0 / Math.Max(1, screen.Height - 1)),
      data = data, flags = flags | 0x8000 | 0x4000, extra = Native.MARK };
    return i;
  }
  public static void Move(Point p) { Keys(new[] { Mouse(0x1, p, 0) }); }
  public static void Click(Point p, string button, int count) {
    uint down = button == "right" ? 0x8u : button == "middle" ? 0x20u : 0x2u, up = down * 2;
    Move(p);
    Thread.Sleep(20);
    for (var n = 0; n < count; n++) { Keys(new[] { Mouse(down, p, 0), Mouse(up, p, 0) }); Thread.Sleep(30); }
  }
  public static void Drag(Point from, Point to) {
    Move(from); Thread.Sleep(30);
    Keys(new[] { Mouse(0x2, from, 0) });
    for (var s = 1; s <= 12; s++) { Move(new Point(from.X + (to.X - from.X) * s / 12, from.Y + (to.Y - from.Y) * s / 12)); Thread.Sleep(16); }
    Keys(new[] { Mouse(0x4, to, 0) });
  }
  public static void Wheel(Point p, int dx, int dy) {
    Move(p);
    if (dy != 0) Keys(new[] { Mouse(0x800, p, unchecked((uint)(-dy * 120))) });
    if (dx != 0) Keys(new[] { Mouse(0x1000, p, unchecked((uint)(dx * 120))) });
  }
  public static void Type(string text) {
    var list = new List<Native.INPUT>();
    foreach (var c in text.Replace("\r\n", "\n")) {
      if (c == '\n') { list.Add(Key(0x0D, false)); list.Add(Key(0x0D, true)); }
      else if (c == '\t') { list.Add(Key(0x09, false)); list.Add(Key(0x09, true)); }
      else { list.Add(Unicode(c, false)); list.Add(Unicode(c, true)); }
      if (list.Count >= 64) { Keys(list.ToArray()); list.Clear(); Thread.Sleep(8); if (Program.halted) throw new Fail("stopped"); }
    }
    if (list.Count > 0) Keys(list.ToArray());
  }

  /// Messages posted straight to one of the app's windows: the app sees a
  /// click at that spot without the person's pointer moving.
  public static IntPtr Deepest(IntPtr top, Point p) {
    var h = top;
    for (var i = 0; i < 30; i++) {
      var local = new Native.POINT { X = p.X, Y = p.Y };
      Native.ScreenToClient(h, ref local);
      var child = Native.ChildWindowFromPointEx(h, local, 0x1 | 0x4);
      if (child == IntPtr.Zero || child == h) break;
      h = child;
    }
    return h;
  }
  public static void PostClick(IntPtr top, Point p, string button, int count) {
    var h = Deepest(top, p);
    var local = new Native.POINT { X = p.X, Y = p.Y };
    Native.ScreenToClient(h, ref local);
    var at = Native.Pack(local.X, local.Y);
    uint down = button == "right" ? Native.WM_RBUTTONDOWN : button == "middle" ? Native.WM_MBUTTONDOWN : Native.WM_LBUTTONDOWN;
    var flag = new IntPtr(button == "right" ? 2 : button == "middle" ? 0x10 : 1);
    Native.PostMessage(h, Native.WM_MOUSEMOVE, IntPtr.Zero, at);
    for (var n = 0; n < count; n++) {
      Native.PostMessage(h, n == 1 && down == Native.WM_LBUTTONDOWN ? Native.WM_LBUTTONDBLCLK : down, flag, at);
      Native.PostMessage(h, down + 1, IntPtr.Zero, at);
    }
  }
  public static void PostDrag(IntPtr top, Point from, Point to) {
    var h = Deepest(top, from);
    Func<Point, IntPtr> local = p => { var q = new Native.POINT { X = p.X, Y = p.Y }; Native.ScreenToClient(h, ref q); return Native.Pack(q.X, q.Y); };
    Native.PostMessage(h, Native.WM_LBUTTONDOWN, new IntPtr(1), local(from));
    for (var s = 1; s <= 12; s++) Native.PostMessage(h, Native.WM_MOUSEMOVE, new IntPtr(1), local(new Point(from.X + (to.X - from.X) * s / 12, from.Y + (to.Y - from.Y) * s / 12)));
    Native.PostMessage(h, Native.WM_LBUTTONUP, IntPtr.Zero, local(to));
  }
  public static void PostWheel(IntPtr top, Point p, int dx, int dy) {
    var h = Deepest(top, p);
    var at = Native.Pack(p.X, p.Y); // wheel messages carry screen points
    if (dy != 0) Native.PostMessage(h, Native.WM_MOUSEWHEEL, new IntPtr((-dy * 120) << 16), at);
    if (dx != 0) Native.PostMessage(h, Native.WM_MOUSEHWHEEL, new IntPtr((dx * 120) << 16), at);
  }
  /// The control that has the keyboard focus inside an app that may be behind.
  public static IntPtr FocusOf(IntPtr top) {
    var info = new Native.GUITHREADINFO { cbSize = Marshal.SizeOf(typeof(Native.GUITHREADINFO)) };
    if (Native.GetGUIThreadInfo(Native.Thread(top), ref info) && info.focus != IntPtr.Zero) return info.focus;
    return top;
  }
  public static void PostText(IntPtr target, string text) {
    foreach (var c in text.Replace("\r\n", "\n")) {
      if (c == '\n') { PostKey(target, 0x0D); continue; }
      Native.PostMessage(target, Native.WM_CHAR, new IntPtr(c), new IntPtr(1));
    }
  }
  public static void PostKey(IntPtr target, ushort vk) {
    var scan = (int)Native.MapVirtualKey(vk, 0);
    Native.PostMessage(target, Native.WM_KEYDOWN, new IntPtr(vk), new IntPtr(1 | (scan << 16)));
    var c = vk == 0x0D ? '\r' : vk == 0x09 ? '\t' : vk == 0x08 ? '\b' : vk == 0x1B ? (char)27 : '\0';
    if (c != '\0') Native.PostMessage(target, Native.WM_CHAR, new IntPtr(c), new IntPtr(1 | (scan << 16)));
    Native.PostMessage(target, Native.WM_KEYUP, new IntPtr(vk), new IntPtr(1 | (scan << 16) | (1 << 30) | (1 << 31)));
  }
}

// ── The outline: a window's controls, numbered ─────────────────────────

class Part { public AutomationElement Element; public Rectangle Bounds; public bool Numbered; }

static class Outline {
  static readonly Dictionary<ControlType, string> KINDS = new Dictionary<ControlType, string> {
    { ControlType.Button, "button" }, { ControlType.CheckBox, "checkbox" }, { ControlType.RadioButton, "option" }, { ControlType.Edit, "text field" },
    { ControlType.Document, "text area" }, { ControlType.ComboBox, "combo box" }, { ControlType.SplitButton, "menu button" }, { ControlType.Hyperlink, "link" },
    { ControlType.Slider, "slider" }, { ControlType.Spinner, "stepper" }, { ControlType.MenuItem, "menu item" }, { ControlType.ListItem, "row" },
    { ControlType.TreeItem, "row" }, { ControlType.DataItem, "row" }, { ControlType.TabItem, "tab" }, { ControlType.HeaderItem, "column" },
  };
  public static readonly Dictionary<string, List<AutomationElement>> numbered = new Dictionary<string, List<AutomationElement>>();
  public static readonly Dictionary<string, List<Part>> parts = new Dictionary<string, List<Part>>();

  static CacheRequest Request() {
    var r = new CacheRequest { TreeScope = TreeScope.Subtree, TreeFilter = Automation.ControlViewCondition };
    foreach (var p in new AutomationProperty[] { AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.BoundingRectangleProperty,
      AutomationElement.IsEnabledProperty, AutomationElement.HasKeyboardFocusProperty, AutomationElement.HelpTextProperty, AutomationElement.IsOffscreenProperty,
      ValuePattern.ValueProperty, TogglePattern.ToggleStateProperty, SelectionItemPattern.IsSelectedProperty, RangeValuePattern.ValueProperty,
      AutomationElement.IsInvokePatternAvailableProperty, AutomationElement.IsScrollPatternAvailableProperty, AutomationElement.IsTextPatternAvailableProperty }) r.Add(p);
    return r;
  }

  static object Cached(AutomationElement e, AutomationProperty p) {
    try { var v = e.GetCachedPropertyValue(p, true); return v == AutomationElement.NotSupported ? null : v; } catch { return null; }
  }

  public static List<string> Read(string key, IntPtr window, Rectangle bounds) {
    var lines = new List<string>();
    var found = new List<AutomationElement>();
    var all = new List<Part>();
    var clock = Stopwatch.StartNew();
    int seen = 0, size = 0;
    AutomationElement root;
    try { root = AutomationElement.FromHandle(window).GetUpdatedCache(Request()); } catch { numbered[key] = found; parts[key] = all; return lines; }
    Action<AutomationElement, int> walk = null;
    walk = (e, depth) => {
      if (depth > 40 || seen > 5000 || size > 9000 || lines.Count > 400 || clock.ElapsedMilliseconds > 3000) return;
      seen++;
      var rect = Cached(e, AutomationElement.BoundingRectangleProperty);
      var frame = Rectangle.Empty;
      if (rect is System.Windows.Rect) { var r = (System.Windows.Rect)rect; if (!r.IsEmpty) frame = new Rectangle((int)r.X, (int)r.Y, (int)r.Width, (int)r.Height); }
      // Skip what is scrolled out of the window.
      if (frame.Width > 0 && frame.Height > 0 && !frame.IntersectsWith(bounds)) return;
      var type = Cached(e, AutomationElement.ControlTypeProperty) as ControlType;
      var name = (Cached(e, AutomationElement.NameProperty) as string ?? "").Trim();
      if (name.Length == 0) name = (Cached(e, AutomationElement.HelpTextProperty) as string ?? "").Trim();
      string kind;
      if (type != null && KINDS.TryGetValue(type, out kind)) {
        var line = "[" + (found.Count + 1) + "] " + kind;
        if (name.Length > 0) line += " \"" + Cut(name, 80) + "\"";
        var value = Cached(e, ValuePattern.ValueProperty) as string;
        var toggle = Cached(e, TogglePattern.ToggleStateProperty);
        var selected = Cached(e, SelectionItemPattern.IsSelectedProperty);
        var range = Cached(e, RangeValuePattern.ValueProperty);
        if (!string.IsNullOrEmpty(value) && value != name) line += " = \"" + Cut(value.Replace("\r", " ").Replace("\n", " "), 120) + "\"";
        else if (toggle is ToggleState) line += (ToggleState)toggle == ToggleState.On ? " (on)" : " (off)";
        else if (selected is bool && (type == ControlType.RadioButton || type == ControlType.TabItem)) line += (bool)selected ? " (on)" : " (off)";
        else if (range is double && type == ControlType.Slider) line += " = " + range;
        if (Cached(e, AutomationElement.IsEnabledProperty) is bool && !(bool)Cached(e, AutomationElement.IsEnabledProperty)) line += " (dimmed)";
        if (Cached(e, AutomationElement.HasKeyboardFocusProperty) is bool && (bool)Cached(e, AutomationElement.HasKeyboardFocusProperty)) line += " (focused)";
        found.Add(e);
        all.Add(new Part { Element = e, Bounds = frame, Numbered = true });
        lines.Add(line);
        size += line.Length;
      } else {
        if (frame.Width > 0) all.Add(new Part { Element = e, Bounds = frame });
        if ((type == ControlType.Text || type == ControlType.Header) && name.Length > 0) {
          var line = "  " + Cut(name.Replace("\r", " ").Replace("\n", " "), 160);
          if (lines.Count == 0 || lines[lines.Count - 1] != line) { lines.Add(line); size += line.Length; }
        }
      }
      try { foreach (AutomationElement kid in e.CachedChildren) walk(kid, depth + 1); } catch {}
    };
    walk(root, 0);
    numbered[key] = found;
    parts[key] = all;
    return lines;
  }

  static string Cut(string s, int n) { return s.Length > n ? s.Substring(0, n) : s; }

  public static AutomationElement Element(string key, int number) {
    List<AutomationElement> list;
    if (!numbered.TryGetValue(key, out list) || number < 1 || number > list.Count) throw new Fail("there is no element " + number + " in the last look; look again");
    return list[number - 1];
  }

  /// The smallest part of the last look under a point that can do what's asked.
  public static AutomationElement At(string key, Point p, Func<AutomationElement, bool> can) {
    List<Part> list;
    if (!parts.TryGetValue(key, out list)) return null;
    Part best = null;
    foreach (var part in list) {
      if (part.Bounds.Width <= 0 || !part.Bounds.Contains(p)) continue;
      if (best != null && part.Bounds.Width * part.Bounds.Height > best.Bounds.Width * best.Bounds.Height) continue;
      if (can(part.Element)) best = part;
    }
    return best == null ? null : best.Element;
  }
}

// ── Commands ───────────────────────────────────────────────────────────

class Hand { public IntPtr Window; public bool Front; public string Key; }

static class Commands {
  /// For each app (by its name, lower case): the window looked at last, and
  /// the window that was pictured (a dialog standing in for its owner).
  static readonly Dictionary<string, IntPtr> looked = new Dictionary<string, IntPtr>();
  static readonly Dictionary<string, IntPtr> pictured = new Dictionary<string, IntPtr>();
  static readonly Dictionary<string, Rectangle> frames = new Dictionary<string, Rectangle>();

  static string Str(Dictionary<string, object> c, string k) { object v; return c.TryGetValue(k, out v) && v != null ? Convert.ToString(v) : null; }
  static bool Bool(Dictionary<string, object> c, string k) { object v; return c.TryGetValue(k, out v) && v is bool && (bool)v; }
  static double? Num(Dictionary<string, object> c, string k) { object v; if (!c.TryGetValue(k, out v) || v == null) return null; try { return Convert.ToDouble(v); } catch { return null; } }
  static Dictionary<string, object> Reply(params object[] pairs) { var d = new Dictionary<string, object>(); for (var i = 0; i + 1 < pairs.Length; i += 2) d[(string)pairs[i]] = pairs[i + 1]; return d; }
  static Point PointOf(Dictionary<string, object> c, string xk, string yk) {
    var x = Num(c, xk); var y = Num(c, yk);
    if (x == null || y == null) throw new Fail("that needs a point");
    return new Point((int)Math.Round(x.Value), (int)Math.Round(y.Value));
  }

  static bool Locked() {
    var desk = Native.OpenInputDesktop(0, false, 0x1);
    if (desk == IntPtr.Zero) return true;
    try {
      var name = new StringBuilder(256); int needed;
      return Native.GetUserObjectInformation(desk, 2, name, 512, out needed) && !name.ToString().Equals("Default", StringComparison.OrdinalIgnoreCase);
    } finally { Native.CloseDesktop(desk); }
  }

  static readonly HashSet<string> BEHIND = new HashSet<string> { "look", "press", "focus", "click", "move", "drag", "scroll", "type", "select", "key" };

  public static Dictionary<string, object> Handle(Dictionary<string, object> c) {
    var action = Str(c, "do") ?? "";
    if (action != "access" && action != "sign" && Locked()) throw new Fail("LOCKED: the PC is locked, so nothing on it can be seen or used; ask the person to unlock it");
    if (!BEHIND.Contains(action) || Bool(c, "front")) return Run(action, c);
    // Some apps come forward when one of their controls is used (Calculator
    // does on Invoke). Work meant to happen behind gives the front back.
    var before = Native.GetForegroundWindow();
    var reply = Run(action, c);
    object borrowed;
    if (reply.TryGetValue("borrowed", out borrowed) || before == IntPtr.Zero) return reply;
    var app = Str(c, "app") ?? "";
    for (var i = 0; i < 4; i++) {
      var now = Native.GetForegroundWindow();
      if (now != before && now != IntPtr.Zero && Apps.Matches(now, app)) { Apps.Activate(before); reply["front"] = false; }
      if (i < 3) Thread.Sleep(60);
    }
    return reply;
  }

  static Dictionary<string, object> Run(string action, Dictionary<string, object> c) {
    switch (action) {
      case "access": return Reply("screen", true, "accessibility", true);
      case "sign":
        if (Bool(c, "on")) { var esc = Sign.Show(Str(c, "app") ?? "an app"); return Reply("sign", true, "esc", esc); }
        Sign.Hide();
        return Reply("sign", false);
      case "look": return Look(c);
      case "open": return Open(c);
      case "screen": return ScreenMap(c);
      case "picture": return Picture(c);
      case "press": return Press(c);
      case "focus": return Focus(c);
      case "click": return Click(c);
      case "move": {
        var hand = HandFor(c); var p = PointOf(c, "x", "y");
        Check(p, hand);
        if (hand.Front) Input.Move(p); else Ghost.To(p);
        return Reply("moved", true, "front", hand.Front);
      }
      case "drag": {
        var hand = HandFor(c); var from = PointOf(c, "x", "y"); var to = PointOf(c, "to_x", "to_y");
        Check(from, hand);
        if (!hand.Front) { Check(to, hand); Ghost.To(from); Ghost.To(to); Input.PostDrag(hand.Window, from, to); return Reply("dragged", true, "how", "sent", "front", false); }
        Input.Drag(from, to);
        return Reply("dragged", true, "front", true);
      }
      case "scroll": return Scroll(c);
      case "type": return TypeText(c);
      case "select": return Select(c);
      case "key": return Key(c);
      default: throw new Fail("unknown command " + action);
    }
  }

  static string KeyOf(Dictionary<string, object> c) {
    var app = (Str(c, "app") ?? "").Trim();
    if (app.Length == 0) throw new Fail("no app named");
    return app.ToLowerInvariant();
  }

  /// The hand for a command. In the background it needs the window from the last look.
  static Hand HandFor(Dictionary<string, object> c) {
    var key = KeyOf(c);
    IntPtr window;
    if (!pictured.TryGetValue(key, out window) || !Native.IsWindow(window)) throw new Fail("look at " + Str(c, "app") + " first");
    if (Apps.Elevated(window)) throw new Fail(Str(c, "app") + " runs as administrator, so Windows keeps Demesne out of it; ask the person to do this part");
    var hand = new Hand { Window = window, Front = Bool(c, "front"), Key = key };
    if (hand.Front) Borrow(window);
    return hand;
  }

  /// Bring the app forward for one action; afterwards the app the person
  /// was in comes back, and their pointer goes back where it was.
  static void Borrow(IntPtr window) {
    var before = Native.GetForegroundWindow();
    Native.POINT pointer; Native.GetCursorPos(out pointer);
    Apps.Activate(window);
    if (Program.giveBack == null) Program.giveBack = () => {
      Thread.Sleep(80);
      Native.SetCursorPos(pointer.X, pointer.Y);
      if (before != IntPtr.Zero && before != window && Native.IsWindow(before)) Apps.Activate(before);
    };
  }

  /// From behind, a point must be inside the window; in front, it must land on the app.
  static void Check(Point p, Hand hand) {
    var f = Native.Frame(hand.Window);
    if (!hand.Front) { if (!f.Contains(p)) throw new Fail("that point is outside the app's window"); return; }
    var under = Native.GetAncestor(Native.WindowFromPoint(new Native.POINT { X = p.X, Y = p.Y }), Native.GA_ROOT);
    if (under != IntPtr.Zero && Native.Pid(under) != Native.Pid(hand.Window) && Apps.Inner(under) != Native.Pid(hand.Window) && Native.Pid(under) != Apps.Inner(hand.Window)) {
      throw new Fail("that point is over " + Apps.Display(under) + ", not " + Apps.Display(hand.Window));
    }
  }

  /// The window to look at: one picked from the list by number, the one
  /// looked at last (same), else the app's front window.
  static IntPtr PickWindow(string app, string key, Dictionary<string, object> c) {
    var n = Num(c, "window");
    if (n != null) {
      var all = Apps.Windows(app);
      if (n < 1 || n > all.Count) throw new Fail("there is no window " + n + "; the app has " + all.Count + " open, look again for the list");
      return all[(int)n.Value - 1];
    }
    IntPtr last;
    if (Bool(c, "same") && looked.TryGetValue(key, out last) && Native.IsWindow(last) && Native.IsWindowVisible(last)) return last;
    return Apps.Front(app);
  }

  static Dictionary<string, object> Look(Dictionary<string, object> c) {
    var app = Str(c, "app"); var key = KeyOf(c);
    var window = PickWindow(app, key, c);
    if (window == IntPtr.Zero) throw new Fail(app + " has no window open; open it with open (or a file in it) and look again");
    if (Apps.Elevated(window)) throw new Fail(app + " runs as administrator, so Windows keeps Demesne out of it; ask the person to do this part");
    if (Bool(c, "front")) Apps.Activate(window);
    // A minimised window has nothing to picture: bring it back without taking the front.
    else if (Native.IsIconic(window)) { Native.ShowWindow(window, 4); Thread.Sleep(250); }
    looked[key] = window;
    var title = Native.Title(window);
    var surface = window;
    var sheet = false;
    // A dialog blocks the window that owns it until it is answered: look at the dialog.
    if (!Native.IsWindowEnabled(window)) {
      var popup = Native.GetWindow(window, Native.GW_ENABLEDPOPUP);
      if (popup != IntPtr.Zero && popup != window && Native.IsWindowVisible(popup)) { surface = popup; sheet = true; }
    }
    var bounds = Native.Frame(surface);
    pictured[key] = surface;
    frames[key] = bounds;
    var lines = Outline.Read(key, surface, bounds);
    var list = new List<string>();
    var i = 0;
    foreach (var w in Apps.Windows(app)) {
      if (++i > 20) break;
      var owned = Native.GetWindow(w, Native.GW_OWNER) != IntPtr.Zero;
      var line = i + " " + (owned ? "dialog" : "window");
      var name = Native.Title(w);
      if (name.Length > 0) line += " \"" + (name.Length > 80 ? name.Substring(0, 80) : name) + "\"";
      if (w == window) line += " (this one)";
      if (Native.IsIconic(w)) line += " (minimised)";
      if (!Native.IsWindowEnabled(w)) line += " (has a dialog open)";
      list.Add(line);
    }
    var front = Native.GetForegroundWindow();
    var inFront = front == surface || front == window || (front != IntPtr.Zero && Native.Pid(front) == Native.Pid(window));
    return Reply("app", Apps.Display(window), "pid", (int)Native.Pid(window), "title", title, "window", surface.ToInt64(),
      "x", bounds.X, "y", bounds.Y, "width", bounds.Width, "height", bounds.Height, "front", inFront,
      "outline", lines, "windows", list, "sheet", sheet, "part", false);
  }

  // ── Opening apps ──

  static readonly string[] START_MENUS = {
    Environment.GetFolderPath(Environment.SpecialFolder.CommonStartMenu), Environment.GetFolderPath(Environment.SpecialFolder.StartMenu) };

  /// Where an app is started from: its Start menu shortcut, then the apps
  /// folder (Store apps like Calculator), then what Windows knows by name.
  static bool Launch(string name) {
    foreach (var root in START_MENUS) {
      try {
        foreach (var file in Directory.GetFiles(root, "*.lnk", SearchOption.AllDirectories)) {
          if (Path.GetFileNameWithoutExtension(file).Equals(name, StringComparison.OrdinalIgnoreCase)) { Start(file); return true; }
        }
      } catch {}
    }
    try {
      var shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
      var folder = shell.GetType().InvokeMember("NameSpace", System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { "shell:AppsFolder" });
      var items = folder.GetType().InvokeMember("Items", System.Reflection.BindingFlags.InvokeMethod, null, folder, null);
      var count = (int)items.GetType().InvokeMember("Count", System.Reflection.BindingFlags.GetProperty, null, items, null);
      for (var i = 0; i < count; i++) {
        var item = items.GetType().InvokeMember("Item", System.Reflection.BindingFlags.InvokeMethod, null, items, new object[] { i });
        var title = (string)item.GetType().InvokeMember("Name", System.Reflection.BindingFlags.GetProperty, null, item, null);
        if (title != null && title.Equals(name, StringComparison.OrdinalIgnoreCase)) {
          var path = (string)item.GetType().InvokeMember("Path", System.Reflection.BindingFlags.GetProperty, null, item, null);
          Start("shell:AppsFolder\\" + path);
          return true;
        }
      }
    } catch {}
    try { Start(name); return true; } catch {}
    return false;
  }

  static void Start(string what) {
    var info = new ProcessStartInfo(what) { UseShellExecute = true };
    Process.Start(info);
  }

  static Dictionary<string, object> Open(Dictionary<string, object> c) {
    var name = (Str(c, "app") ?? "").Trim();
    if (name.Length == 0) throw new Fail("no app named");
    var front = Bool(c, "front");
    var had = Apps.Front(name);
    var before = Native.GetForegroundWindow();
    var started = false;
    if (had == IntPtr.Zero) {
      if (!Launch(name)) throw new Fail("there's no app called " + name + " on this PC; use its name as it shows in the Start menu");
      started = true;
    }
    var window = had;
    var until = DateTime.Now.AddSeconds(15);
    while (window == IntPtr.Zero && DateTime.Now < until) { Thread.Sleep(250); window = Apps.Front(name); }
    if (window == IntPtr.Zero && started) {
      var running = Process.GetProcessesByName(name).Length > 0;
      if (!running) return Reply("started", true, "window", false, "app", name, "front", false);
    }
    if (window != IntPtr.Zero) {
      if (front) Apps.Activate(window);
      // A newly started app takes the front; Demesne works behind, so give it back.
      // Some apps (Calculator) activate themselves again a moment later, so watch for a second and a half.
      else if (started && before != IntPtr.Zero) {
        var settled = DateTime.Now.AddMilliseconds(1500);
        while (DateTime.Now < settled) {
          var taken = Native.GetForegroundWindow();
          if (taken == window || (taken != before && taken != IntPtr.Zero && Native.Pid(taken) == Native.Pid(window))) Apps.Activate(before);
          Thread.Sleep(150);
        }
      }
    }
    var now = Native.GetForegroundWindow();
    return Reply("started", started, "window", window != IntPtr.Zero, "app", window != IntPtr.Zero ? Apps.Display(window) : name,
      "front", window != IntPtr.Zero && now != IntPtr.Zero && Native.Pid(now) == Native.Pid(window));
  }

  // ── The whole screen ──

  static Screen[] Displays() {
    var all = new List<Screen>(Screen.AllScreens);
    all.Sort((a, b) => a.Primary == b.Primary ? 0 : a.Primary ? -1 : 1);
    return all.ToArray();
  }

  static Dictionary<string, object> ScreenMap(Dictionary<string, object> c) {
    var displays = Displays();
    var n = (int)(Num(c, "display") ?? 1);
    if (n < 1 || n > displays.Length) throw new Fail("there is no display " + n + "; this PC has " + displays.Length);
    var shown = displays[n - 1].Bounds;
    var me = (uint)Process.GetCurrentProcess().Id;
    var windows = new List<object>();
    Native.EnumWindows((h, l) => {
      if (windows.Count >= 60) return false;
      if (Native.Pid(h) == me || !Native.IsWindowVisible(h) || Native.IsIconic(h) || Native.Cloaked(h)) return true;
      var f = Native.Frame(h);
      if (f.Width < 8 || f.Height < 8 || !f.IntersectsWith(shown)) return true;
      var cls = Native.Class(h);
      var title = Native.Title(h);
      var layer = cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" ? 24 : (Native.ExStyle(h) & Native.WS_EX_TOPMOST) != 0 ? 8 : 0;
      if (title.Length == 0 && layer == 0 && (Native.ExStyle(h) & Native.WS_EX_TOOLWINDOW) != 0) return true;
      if (cls == "Progman" || cls == "WorkerW") return true;
      var app = layer == 24 ? "Taskbar" : Apps.Display(h);
      windows.Add(Reply("app", app, "title", title, "layer", layer, "x", f.X, "y", f.Y, "width", f.Width, "height", f.Height));
      return true;
    }, IntPtr.Zero);
    var list = new List<object>();
    foreach (var d in displays) list.Add(Reply("x", d.Bounds.X, "y", d.Bounds.Y, "width", d.Bounds.Width, "height", d.Bounds.Height, "main", d.Primary));
    var front = Native.GetForegroundWindow();
    return Reply("display", n, "displays", list, "x", shown.X, "y", shown.Y, "width", shown.Width, "height", shown.Height,
      "windows", windows, "in_front", front == IntPtr.Zero ? "" : Apps.Display(front));
  }

  // ── Pictures ──

  /// A window by its handle (PrintWindow draws it even behind others), part
  /// of the screen, or a whole display; scaled down to "longest" at most.
  static Dictionary<string, object> Picture(Dictionary<string, object> c) {
    var longest = (int)(Num(c, "longest") ?? 1568);
    Bitmap shot = null;
    var handle = Num(c, "window");
    var display = Num(c, "display");
    if (handle != null && handle.Value != 0) {
      var h = new IntPtr((long)handle.Value);
      if (!Native.IsWindow(h)) throw new Fail("that window is gone; look again");
      var frame = Native.Frame(h); var whole = Native.WindowRect(h);
      if (frame.Width < 1 || frame.Height < 1) throw new Fail("that window has no size; look again");
      using (var full = new Bitmap(Math.Max(1, whole.Width), Math.Max(1, whole.Height), PixelFormat.Format32bppArgb)) {
        bool ok;
        using (var g = Graphics.FromImage(full)) { var dc = g.GetHdc(); ok = Native.PrintWindow(h, dc, 2); g.ReleaseHdc(dc); }
        if (!ok) {
          if (!Bool(c, "front")) throw new Fail("Windows couldn't picture that window from behind; look again with in_front");
          using (var g = Graphics.FromImage(full)) g.CopyFromScreen(whole.X, whole.Y, 0, 0, whole.Size);
        }
        shot = full.Clone(new Rectangle(frame.X - whole.X, frame.Y - whole.Y, Math.Min(frame.Width, whole.Width - (frame.X - whole.X)), Math.Min(frame.Height, whole.Height - (frame.Y - whole.Y))), PixelFormat.Format32bppArgb);
      }
    } else {
      Rectangle area;
      if (display != null) {
        var displays = Displays();
        var n = (int)display.Value;
        if (n < 1 || n > displays.Length) throw new Fail("there is no display " + n);
        area = displays[n - 1].Bounds;
      } else {
        area = new Rectangle((int)(Num(c, "x") ?? 0), (int)(Num(c, "y") ?? 0), (int)(Num(c, "width") ?? 1), (int)(Num(c, "height") ?? 1));
      }
      shot = new Bitmap(Math.Max(1, area.Width), Math.Max(1, area.Height), PixelFormat.Format32bppArgb);
      using (var g = Graphics.FromImage(shot)) g.CopyFromScreen(area.X, area.Y, 0, 0, shot.Size);
    }
    using (shot) {
      var scale = Math.Min(1.0, (double)longest / Math.Max(shot.Width, shot.Height));
      var w = Math.Max(1, (int)Math.Round(shot.Width * scale)); var ht = Math.Max(1, (int)Math.Round(shot.Height * scale));
      using (var small = new Bitmap(w, ht, PixelFormat.Format24bppRgb)) {
        using (var g = Graphics.FromImage(small)) { g.InterpolationMode = InterpolationMode.HighQualityBicubic; g.PixelOffsetMode = PixelOffsetMode.HighQuality; g.DrawImage(shot, 0, 0, w, ht); }
        using (var stream = new MemoryStream()) {
          small.Save(stream, ImageFormat.Png);
          return Reply("png", Convert.ToBase64String(stream.ToArray()), "width", w, "height", ht, "scale", (double)w / shot.Width);
        }
      }
    }
  }

  // ── Acting ──

  static Point Middle(string key, AutomationElement e) {
    System.Windows.Rect r;
    try { r = e.Current.BoundingRectangle; } catch { throw new Fail("that element is gone; look again"); }
    if (r.IsEmpty || r.Width < 1 || r.Height < 1) throw new Fail("that element has no place on screen; use a point in the picture");
    var f = new Rectangle((int)r.X, (int)r.Y, (int)r.Width, (int)r.Height);
    Rectangle window;
    if (frames.TryGetValue(key, out window)) f.Intersect(window);
    if (f.Width < 1 || f.Height < 1) throw new Fail("that element is scrolled out of view; scroll to it first");
    return new Point(f.X + f.Width / 2, f.Y + f.Height / 2);
  }

  static T Pattern<T>(AutomationElement e, AutomationPattern p) where T : class {
    object found;
    try { return e.TryGetCurrentPattern(p, out found) ? found as T : null; } catch { return null; }
  }

  /// Invoke can wait until a dialog the button opens is closed; don't wait for that.
  static bool Within(Action act, int ms) {
    Exception failed = null;
    var t = new Thread(() => { try { act(); } catch (Exception e) { failed = e; } });
    t.IsBackground = true;
    t.Start();
    if (!t.Join(ms)) return true;
    return failed == null;
  }

  /// Have the control itself act, through UI Automation, the way a click would.
  static string Act(AutomationElement e, string button, int count) {
    if (button == "left" && count == 1) {
      var invoke = Pattern<InvokePattern>(e, InvokePattern.Pattern);
      if (invoke != null && Within(() => invoke.Invoke(), 1500)) return "pressed";
      var toggle = Pattern<TogglePattern>(e, TogglePattern.Pattern);
      if (toggle != null && Within(() => toggle.Toggle(), 1500)) return "pressed";
      var item = Pattern<SelectionItemPattern>(e, SelectionItemPattern.Pattern);
      if (item != null && Within(() => item.Select(), 1500)) return "pressed";
      var expand = Pattern<ExpandCollapsePattern>(e, ExpandCollapsePattern.Pattern);
      if (expand != null && Within(() => expand.Expand(), 1500)) return "menu";
    }
    return null;
  }

  static Dictionary<string, object> Press(Dictionary<string, object> c) {
    var hand = HandFor(c);
    var e = Outline.Element(hand.Key, (int)(Num(c, "element") ?? 0));
    var button = Str(c, "button") ?? "left";
    var count = (int)(Num(c, "clicks") ?? 1);
    Point? middle = null;
    try { middle = Middle(hand.Key, e); } catch {}
    if (!hand.Front && middle != null) { Ghost.To(middle.Value); Ghost.Tap(); }
    var how = Act(e, button, count);
    if (how != null) return Reply("how", how);
    var p = Middle(hand.Key, e);
    Check(p, hand);
    if (hand.Front) { Input.Click(p, button, count); return Reply("how", "clicked", "x", p.X, "y", p.Y, "front", true); }
    Input.PostClick(hand.Window, p, button, count);
    return Reply("how", "sent", "x", p.X, "y", p.Y, "front", false);
  }

  static Dictionary<string, object> Focus(Dictionary<string, object> c) {
    var hand = HandFor(c);
    var e = Outline.Element(hand.Key, (int)(Num(c, "element") ?? 0));
    Point? middle = null;
    try { middle = Middle(hand.Key, e); } catch {}
    if (!hand.Front && middle != null) Ghost.To(middle.Value);
    if (hand.Front) { try { e.SetFocus(); return Reply("focused", true); } catch {} }
    // From behind, a click posted to the control's own window gives it the
    // focus inside its app without bringing the app forward.
    if (middle != null) { Input.PostClick(hand.Window, middle.Value, "left", 1); Thread.Sleep(60); return Reply("focused", true); }
    var before = Native.GetForegroundWindow();
    try { e.SetFocus(); } catch { throw new Fail("that control can't take the focus; click it instead"); }
    if (!hand.Front && before != IntPtr.Zero && Native.GetForegroundWindow() != before) Apps.Activate(before);
    return Reply("focused", true);
  }

  static Dictionary<string, object> Click(Dictionary<string, object> c) {
    var hand = HandFor(c);
    var p = PointOf(c, "x", "y");
    Check(p, hand);
    var button = Str(c, "button") ?? "left";
    var count = (int)(Num(c, "clicks") ?? 1);
    if (!hand.Front) {
      Ghost.To(p);
      Ghost.Tap();
      // A button under the point presses itself; text gets its cursor there.
      var actor = Outline.At(hand.Key, p, e => {
        try { return (bool)e.GetCurrentPropertyValue(AutomationElement.IsInvokePatternAvailableProperty) || (bool)e.GetCurrentPropertyValue(AutomationElement.IsTogglePatternAvailableProperty) || (bool)e.GetCurrentPropertyValue(AutomationElement.IsSelectionItemPatternAvailableProperty) || (bool)e.GetCurrentPropertyValue(AutomationElement.IsTextPatternAvailableProperty); } catch { return false; }
      });
      if (actor != null) {
        var text = Pattern<TextPattern>(actor, TextPattern.Pattern);
        if (text != null && button == "left" && count == 1) {
          try { text.RangeFromPoint(new System.Windows.Point(p.X, p.Y)).Select(); return Reply("clicked", true, "how", "caret", "front", false); } catch {}
        } else {
          var how = Act(actor, button, count);
          if (how != null) return Reply("clicked", true, "how", how, "front", false);
        }
      }
      Input.PostClick(hand.Window, p, button, count);
      return Reply("clicked", true, "how", "sent", "front", false);
    }
    Input.Click(p, button, count);
    return Reply("clicked", true, "how", "clicked", "front", true);
  }

  static Dictionary<string, object> Scroll(Dictionary<string, object> c) {
    var hand = HandFor(c);
    var p = PointOf(c, "x", "y");
    Check(p, hand);
    var dx = (int)(Num(c, "dx") ?? 0); var dy = (int)(Num(c, "dy") ?? 0);
    if (hand.Front) { Input.Wheel(p, dx, dy); return Reply("scrolled", true, "front", true); }
    Ghost.To(p);
    var area = Outline.At(hand.Key, p, e => { try { return (bool)e.GetCurrentPropertyValue(AutomationElement.IsScrollPatternAvailableProperty); } catch { return false; } });
    var scroll = area == null ? null : Pattern<ScrollPattern>(area, ScrollPattern.Pattern);
    if (scroll != null) {
      try {
        for (var i = 0; i < Math.Abs(dy) * 3; i++) scroll.ScrollVertical(dy > 0 ? ScrollAmount.SmallIncrement : ScrollAmount.SmallDecrement);
        for (var i = 0; i < Math.Abs(dx) * 3; i++) scroll.ScrollHorizontal(dx > 0 ? ScrollAmount.SmallIncrement : ScrollAmount.SmallDecrement);
        return Reply("scrolled", true, "how", "scrolled", "front", false);
      } catch {}
    }
    Input.PostWheel(hand.Window, p, dx, dy);
    return Reply("scrolled", true, "how", "sent", "front", false);
  }

  /// The text control with the focus in this app, read without bringing it forward.
  static AutomationElement Focused(IntPtr window) {
    try {
      var focus = Input.FocusOf(window);
      var e = AutomationElement.FromHandle(focus);
      if ((bool)e.GetCurrentPropertyValue(AutomationElement.IsTextPatternAvailableProperty) || (bool)e.GetCurrentPropertyValue(AutomationElement.IsValuePatternAvailableProperty)) {
        var inner = e.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.HasKeyboardFocusProperty, true), new PropertyCondition(AutomationElement.IsTextPatternAvailableProperty, true)));
        return inner ?? e;
      }
      var found = e.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.HasKeyboardFocusProperty, true), new PropertyCondition(AutomationElement.IsTextPatternAvailableProperty, true)));
      if (found != null) return found;
      return e.FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.IsTextPatternAvailableProperty, true));
    } catch { return null; }
  }

  static string TextOf(AutomationElement e) {
    if (e == null) return null;
    var text = Pattern<TextPattern>(e, TextPattern.Pattern);
    if (text != null) { try { return text.DocumentRange.GetText(200000); } catch {} }
    var value = Pattern<ValuePattern>(e, ValuePattern.Pattern);
    if (value != null) { try { return value.Current.Value; } catch {} }
    return null;
  }

  static Dictionary<string, object> TypeText(Dictionary<string, object> c) {
    var hand = HandFor(c);
    var words = Str(c, "text") ?? "";
    if (hand.Front) {
      if (Native.Pid(Native.GetForegroundWindow()) != Native.Pid(hand.Window)) throw new Fail(Str(c, "app") + " didn't come to the front, so nothing was typed");
      Input.Type(words);
      return Reply("typed", true, "how", "keys", "front", true);
    }
    // Typed straight into the focused control by messages; checked by reading it back.
    var field = Focused(hand.Window);
    var before = TextOf(field);
    Input.PostText(Input.FocusOf(hand.Window), words);
    Thread.Sleep(150);
    var after = TextOf(field);
    if (before != null && after != null && after != before) return Reply("typed", true, "how", "inserted", "front", false);
    // A plain text field can take its new text whole.
    var value = field == null ? null : Pattern<ValuePattern>(field, ValuePattern.Pattern);
    if (before != null && after == before && value != null && words.IndexOf('\n') < 0) {
      try { if (!value.Current.IsReadOnly) { value.SetValue(before + words); return Reply("typed", true, "how", "inserted", "front", false); } } catch {}
    }
    return Reply("typed", true, "how", "sent", "front", false);
  }

  static Dictionary<string, object> Select(Dictionary<string, object> c) {
    var hand = HandFor(c);
    var field = Focused(hand.Window);
    if (field == null) throw new Fail("nothing has the focus in " + Str(c, "app") + "; click the text first");
    var text = Pattern<TextPattern>(field, TextPattern.Pattern);
    if (text == null) throw new Fail("the focused control has no text to select");
    var words = Str(c, "text") ?? "";
    // The last time it appears: usually what was just typed.
    TextPatternRange found;
    try { found = text.DocumentRange.FindText(words, true, false); } catch { found = null; }
    if (found == null) throw new Fail("\"" + (words.Length > 60 ? words.Substring(0, 60) : words) + "\" isn't in the focused text");
    try { found.Select(); } catch { throw new Fail("the app didn't let its text be selected that way; select it with a drag or shift+arrow keys in front"); }
    return Reply("selected", true, "length", words.Length, "front", hand.Front);
  }

  // ── Keys ──

  static readonly Dictionary<string, ushort> MODIFIERS = new Dictionary<string, ushort> {
    { "ctrl", 0x11 }, { "control", 0x11 }, { "cmd", 0x11 }, { "command", 0x11 }, { "alt", 0x12 }, { "option", 0x12 }, { "opt", 0x12 },
    { "shift", 0x10 }, { "win", 0x5B }, { "windows", 0x5B }, { "super", 0x5B }, { "meta", 0x5B },
  };
  static readonly Dictionary<string, ushort> KEYS = new Dictionary<string, ushort> {
    { "return", 0x0D }, { "enter", 0x0D }, { "tab", 0x09 }, { "space", 0x20 }, { "backspace", 0x08 }, { "delete", 0x2E }, { "del", 0x2E },
    { "escape", 0x1B }, { "esc", 0x1B }, { "up", 0x26 }, { "down", 0x28 }, { "left", 0x25 }, { "right", 0x27 }, { "home", 0x24 }, { "end", 0x23 },
    { "pageup", 0x21 }, { "pagedown", 0x22 }, { "insert", 0x2D }, { "menu", 0x5D },
  };

  static ushort KeyCode(string name) {
    ushort code;
    if (KEYS.TryGetValue(name, out code)) return code;
    if (name.Length > 1 && name[0] == 'f') { int n; if (int.TryParse(name.Substring(1), out n) && n >= 1 && n <= 24) return (ushort)(0x70 + n - 1); }
    if (name.Length == 1) {
      var ch = name[0];
      if (ch >= 'a' && ch <= 'z') return (ushort)char.ToUpperInvariant(ch);
      if (ch >= '0' && ch <= '9') return ch;
      var scan = Native.VkKeyScan(ch);
      if (scan != -1) return (ushort)(scan & 0xFF);
    }
    throw new Fail(name + " isn't a key Demesne knows; use names like ctrl+s, return, tab, escape, up, f5");
  }

  /// Escape and Return answer a dialog by its own buttons, from behind.
  static AutomationElement DialogButton(IntPtr dialog, bool cancel) {
    try {
      var root = AutomationElement.FromHandle(dialog);
      var id = root.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button), new PropertyCondition(AutomationElement.AutomationIdProperty, cancel ? "2" : "1")));
      if (id != null) return id;
      var names = cancel ? new[] { "Cancel", "Close", "Abbrechen", "Annuler", "Cancelar", "Annulla" } : new[] { "OK", "Save", "Yes", "Open" };
      foreach (var n in names) {
        var b = root.FindFirst(TreeScope.Descendants, new AndCondition(new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button), new PropertyCondition(AutomationElement.NameProperty, n, PropertyConditionFlags.IgnoreCase)));
        if (b != null) return b;
      }
    } catch {}
    return null;
  }

  static List<string> PressKeys(Hand hand, string combo) {
    var hows = new List<string>();
    foreach (var chord in combo.ToLowerInvariant().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries)) {
      var held = new List<ushort>();
      ushort key = 0;
      var word = "";
      foreach (var part in chord.Split('+')) {
        var name = part.Length == 0 ? "+" : part;
        ushort m;
        if (MODIFIERS.TryGetValue(name, out m)) held.Add(m); else { key = KeyCode(name); word = name; }
      }
      if (key == 0) throw new Fail(chord + " has no key besides modifiers");
      if (Program.halted) throw new Fail("stopped");
      if (!hand.Front) {
        // Select all in a text control: select its whole text.
        if (word == "a" && held.Count == 1 && held[0] == 0x11) {
          var field = Focused(hand.Window);
          var text = field == null ? null : Pattern<TextPattern>(field, TextPattern.Pattern);
          if (text != null) { try { text.DocumentRange.Select(); hows.Add("select all"); continue; } catch {} }
        }
        // Keys with Ctrl, Alt or Win can't be sent to an app behind (it reads
        // their state from the real keyboard): press them with the app briefly in front.
        if (held.Count > 0) throw new Dimmed();
        if (word == "escape" || word == "esc" || word == "return" || word == "enter") {
          if (!Native.IsWindowEnabled(Native.GetAncestor(hand.Window, Native.GA_ROOT)) || Native.GetWindow(hand.Window, Native.GW_OWNER) != IntPtr.Zero) {
            var b = DialogButton(hand.Window, word.StartsWith("esc"));
            if (b != null) {
              var name = "";
              try { name = b.Current.Name; } catch {}
              var invoke = Pattern<InvokePattern>(b, InvokePattern.Pattern);
              if (invoke != null && Within(() => invoke.Invoke(), 1500)) { hows.Add("sheet button \"" + name + "\""); Thread.Sleep(50); continue; }
            }
          }
        }
        Input.PostKey(Input.FocusOf(hand.Window), key);
        hows.Add(word);
        Thread.Sleep(30);
        continue;
      }
      var inputs = new List<Native.INPUT>();
      foreach (var m in held) inputs.Add(Input.Key(m, false));
      inputs.Add(Input.Key(key, false));
      inputs.Add(Input.Key(key, true));
      for (var i = held.Count - 1; i >= 0; i--) inputs.Add(Input.Key(held[i], true));
      Input.Keys(inputs.ToArray());
      hows.Add("keys");
      Thread.Sleep(40);
    }
    return hows;
  }

  static Dictionary<string, object> Key(Dictionary<string, object> c) {
    var hand = HandFor(c);
    if (hand.Front && Native.Pid(Native.GetForegroundWindow()) != Native.Pid(hand.Window)) throw new Fail(Str(c, "app") + " didn't come to the front, so no keys were pressed");
    var keys = Str(c, "keys") ?? "";
    try { return Reply("pressed", true, "how", PressKeys(hand, keys), "front", hand.Front); }
    catch (Dimmed) {
      Borrow(hand.Window);
      if (Native.Pid(Native.GetForegroundWindow()) != Native.Pid(hand.Window)) throw new Fail(Str(c, "app") + " needs to be in front for that shortcut, and it didn't come to the front");
      return Reply("pressed", true, "how", PressKeys(new Hand { Window = hand.Window, Front = true, Key = hand.Key }, keys), "front", true, "borrowed", true);
    }
  }
}

}
`;

/// Where the .NET Framework's own C# compiler lives (64-bit first).
export function cscPaths(env: Record<string, string | undefined> = process.env): string[] {
  const windows = env.WINDIR ?? env.SystemRoot ?? "C:\\Windows";
  return ["Framework64", "Framework"].map((bits) => win32.join(windows, "Microsoft.NET", bits, "v4.0.30319", "csc.exe"));
}

/// The compiler's arguments: a console program that references Windows
/// Forms, GDI+, the JSON reader and UI Automation (which sits in WPF's folder).
export function cscArguments(csc: string, source: string, binary: string): string[] {
  const framework = csc.slice(0, csc.length - "csc.exe".length);
  return ["/nologo", "/optimize+", "/target:exe", `/out:${binary}`, `/lib:${win32.join(framework, "WPF")}`,
    "/r:System.Windows.Forms.dll", "/r:System.Drawing.dll", "/r:System.Web.Extensions.dll",
    "/r:UIAutomationClient.dll", "/r:UIAutomationTypes.dll", "/r:WindowsBase.dll", source];
}

/// Compiled once per version of the code (a second or two), then reused.
export async function windowsHelper(code: string, stem: string, options: ScreenOptions & { compilers?: string[] }): Promise<{ command: string; prefix: string[] }> {
  const run = options.run ?? runCommand;
  const dir = options.cacheDir ?? join(tmpdir(), "demesne-screen");
  const hash = createHash("sha256").update(code).digest("hex").slice(0, 12);
  const binary = join(dir, `${stem}-${hash}.exe`), source = join(dir, `${stem}-${hash}.cs`);
  if (existsSync(binary)) return { command: binary, prefix: [] };
  await mkdir(dir, { recursive: true });
  await writeFile(source, code);
  let said = "";
  for (const csc of options.compilers ?? cscPaths(options.env ?? process.env)) {
    if (!existsSync(csc)) continue;
    try {
      const result = await run(csc, cscArguments(csc, source, binary), { timeoutMs: 180_000, maxBytes: 4 * 1024 * 1024 });
      if (result.code === 0 && existsSync(binary)) return { command: binary, prefix: [] };
      said = (result.stdout.toString("utf8") + result.stderr).split("\n").find((line) => /error/i.test(line))?.trim() ?? said;
    } catch (error) { said = (error as Error).message; }
  }
  throw new Error(`Demesne's hands couldn't be built on this PC${said ? ` (${said.slice(0, 200)})` : ""}. Computer use needs the .NET Framework 4, which comes with Windows 10 and 11.`);
}

const WINDOWS_LAUNCHER: HandsLauncher = {
  start: (options) => windowsHelper(WIN_HANDS, "demesne-hands", options),
  cannot: "Demesne's hands couldn't start on this PC.",
};

/// Windows' helper.
export class WindowsHands extends Hands {
  constructor(options: ScreenOptions = {}) { super(options, WINDOWS_LAUNCHER); }

  /// A picture from the helper itself: a window by its handle (even behind
  /// others), part of the screen, or a whole display. Windows works in real
  /// pixels, so a picture's scale is 1 unless it was made smaller.
  async picture(what: { window?: number; display?: number; bounds?: HandsBounds; front?: boolean }, signal?: AbortSignal, longest = 1568) {
    const reply = await this.call({ do: "picture", longest, ...(what.window ? { window: what.window, front: what.front === true } : {}),
      ...(what.display ? { display: what.display } : {}), ...(what.bounds ?? {}) }, signal, 60_000);
    if (typeof reply.error === "string") throw new Error(reply.error);
    return { png: new Uint8Array(Buffer.from(String(reply.png), "base64")), width: Number(reply.width), height: Number(reply.height), scale: Number(reply.scale) };
  }
}
