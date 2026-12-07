/// Demesne's hands on the Mac (pass 283, sign from pass 284 A). A Swift
/// helper that stays running while a chat uses the computer: it looks at an
/// app's front window through Accessibility (a numbered outline of its
/// controls), clicks, types, presses keys and scrolls with CGEvent, and
/// draws the soft grey edge around every screen plus a small sign in the
/// menu bar. Esc anywhere, or a click on the sign, stops it. Pictures come
/// from screencapture, scaled to the window's own points so a point in the
/// picture is a point on the screen.
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runCommand, swiftHelper, type ScreenOptions } from "./index.ts";

export const MAC_HANDS = String.raw`import AppKit
import ApplicationServices
import CoreGraphics
import Foundation
import QuartzCore

// Demesne's hands on the Mac (pass 283). One long-lived process, one JSON
// command per line on stdin, one JSON reply per line on stdout. It sees an
// app's window through Accessibility, clicks, types, presses keys and
// scrolls with CGEvent, and while Demesne holds the computer it draws a soft
// grey light around every screen's edge and a small sign in the menu bar.
// Esc anywhere, or a click on the sign, stops it.

let MARK: Int64 = 0x44454D45 // events Demesne sends carry this, so its own Esc never stops it
let writeLock = NSLock()
func emit(_ value: [String: Any]) {
  guard let data = try? JSONSerialization.data(withJSONObject: value) else { return }
  writeLock.lock()
  FileHandle.standardOutput.write(data)
  FileHandle.standardOutput.write("\n".data(using: .utf8)!)
  writeLock.unlock()
}
struct Fail: Error { let message: String }
func pause(_ seconds: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: seconds)) }

// ── Stopping ────────────────────────────────────────────────────────────

var armed = false
var halted = false
var swallowUp = false
var tap: CFMachPort?

func stopNow(_ how: String) {
  if !armed { return }
  armed = false
  halted = true
  emit(["event": "stop", "by": how])
}

let tapCallback: CGEventTapCallBack = { _, type, event, _ in
  if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput {
    if let t = tap { CGEvent.tapEnable(tap: t, enable: true) }
    return Unmanaged.passUnretained(event)
  }
  if event.getIntegerValueField(.eventSourceUserData) == MARK { return Unmanaged.passUnretained(event) }
  if event.getIntegerValueField(.keyboardEventKeycode) == 53 {
    if type == .keyDown && armed { swallowUp = true; stopNow("esc"); return nil }
    if type == .keyUp && swallowUp { swallowUp = false; return nil }
  }
  return Unmanaged.passUnretained(event)
}

func armTap() -> Bool {
  if tap == nil {
    let mask = CGEventMask(1 << CGEventType.keyDown.rawValue) | CGEventMask(1 << CGEventType.keyUp.rawValue)
    guard let made = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: .defaultTap,
                                       eventsOfInterest: mask, callback: tapCallback, userInfo: nil) else { return false }
    tap = made
    let source = CFMachPortCreateRunLoopSource(kCFAllocatorDefault, made, 0)
    CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
  }
  CGEvent.tapEnable(tap: tap!, enable: true)
  return true
}

final class Stopper: NSObject {
  static let shared = Stopper()
  @objc func stop() { stopNow("sign") }
}

// ── The soft edge (pass 283 B) and the menu bar sign (pass 284 A) ───────

final class EdgeView: NSView {
  override init(frame: NSRect) {
    super.init(frame: frame)
    wantsLayer = true
    guard let root = layer else { return }
    let depth: CGFloat = 28
    let light = NSColor(calibratedRed: 0.86, green: 0.88, blue: 0.91, alpha: 0.42).cgColor
    let none = NSColor(calibratedRed: 0.86, green: 0.88, blue: 0.91, alpha: 0).cgColor
    let w = frame.width, h = frame.height
    let sides: [(CGRect, CGPoint, CGPoint)] = [
      (CGRect(x: 0, y: h - depth, width: w, height: depth), CGPoint(x: 0.5, y: 1), CGPoint(x: 0.5, y: 0)),
      (CGRect(x: 0, y: 0, width: w, height: depth), CGPoint(x: 0.5, y: 0), CGPoint(x: 0.5, y: 1)),
      (CGRect(x: 0, y: 0, width: depth, height: h), CGPoint(x: 0, y: 0.5), CGPoint(x: 1, y: 0.5)),
      (CGRect(x: w - depth, y: 0, width: depth, height: h), CGPoint(x: 1, y: 0.5), CGPoint(x: 0, y: 0.5)),
    ]
    for (rect, start, end) in sides {
      let glow = CAGradientLayer()
      glow.frame = rect
      glow.colors = [light, none]
      glow.startPoint = start
      glow.endPoint = end
      root.addSublayer(glow)
    }
    let line = CALayer()
    line.frame = CGRect(x: 0, y: 0, width: w, height: h)
    line.borderWidth = 1.5
    line.borderColor = NSColor(calibratedRed: 0.88, green: 0.9, blue: 0.93, alpha: 0.5).cgColor
    root.addSublayer(line)
    let breathe = CABasicAnimation(keyPath: "opacity")
    breathe.fromValue = 1.0
    breathe.toValue = 0.5
    breathe.duration = 1.6
    breathe.autoreverses = true
    breathe.repeatCount = .infinity
    breathe.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
    root.add(breathe, forKey: "breathe")
  }
  required init?(coder: NSCoder) { return nil }
}

var edges: [NSWindow] = []
var item: NSStatusItem?

func showSign(_ name: String) {
  if edges.isEmpty {
    for screen in NSScreen.screens {
      let window = NSPanel(contentRect: screen.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
      window.setFrame(screen.frame, display: false)
      window.isOpaque = false
      window.backgroundColor = .clear
      window.hasShadow = false
      window.ignoresMouseEvents = true
      window.level = .screenSaver
      window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
      // Never in a screenshot: the model sees the app, not the light.
      window.sharingType = .none
      window.isReleasedWhenClosed = false
      window.contentView = EdgeView(frame: NSRect(origin: .zero, size: screen.frame.size))
      window.orderFrontRegardless()
      edges.append(window)
    }
  }
  if item == nil {
    item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    item?.button?.target = Stopper.shared
    item?.button?.action = #selector(Stopper.stop)
  }
  let title = NSMutableAttributedString()
  title.append(NSAttributedString(string: "\u{25CF} ", attributes: [.font: NSFont.systemFont(ofSize: 8), .foregroundColor: NSColor.labelColor, .baselineOffset: 1]))
  title.append(NSAttributedString(string: name + "  ", attributes: [.font: NSFont.menuBarFont(ofSize: 0), .foregroundColor: NSColor.labelColor]))
  title.append(NSAttributedString(string: "esc", attributes: [.font: NSFont.systemFont(ofSize: 10, weight: .medium), .foregroundColor: NSColor.secondaryLabelColor]))
  item?.button?.attributedTitle = title
  item?.button?.toolTip = "Demesne is using \(name). Press esc anywhere, or click here, to stop."
  halted = false
  armed = true
}

func hideSign() {
  armed = false
  edges.forEach { $0.orderOut(nil) }
  edges = []
  if let shown = item { NSStatusBar.system.removeStatusItem(shown); item = nil }
  if let t = tap { CGEvent.tapEnable(tap: t, enable: false) }
}

// ── Apps and windows ────────────────────────────────────────────────────

func runningApp(_ name: String) -> NSRunningApplication? {
  let want = name.lowercased()
  let apps = NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }
  return apps.first { ($0.localizedName ?? "").lowercased() == want }
    ?? apps.first { ($0.bundleURL?.deletingPathExtension().lastPathComponent ?? "").lowercased() == want }
}

func frontPid() -> pid_t { NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0 }

func bringForward(_ app: NSRunningApplication) {
  if frontPid() == app.processIdentifier { return }
  app.unhide()
  app.activate(options: [.activateAllWindows])
  for _ in 0..<12 { if frontPid() == app.processIdentifier { return }; pause(0.05) }
  // A background process may be refused; open -a always brings it forward.
  if let url = app.bundleURL {
    let open = Process()
    open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    open.arguments = ["-a", url.path]
    try? open.run()
    open.waitUntilExit()
    for _ in 0..<12 { if frontPid() == app.processIdentifier { return }; pause(0.05) }
  }
}

func target(_ command: [String: Any]) throws -> NSRunningApplication {
  guard let name = command["app"] as? String, !name.isEmpty else { throw Fail(message: "no app named") }
  guard let app = runningApp(name) else { throw Fail(message: "\(name) isn't open. Open it first with open, then try again.") }
  return app
}

func attribute(_ element: AXUIElement, _ name: String) -> CFTypeRef? {
  var value: CFTypeRef?
  return AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success ? value : nil
}

func text(_ element: AXUIElement, _ name: String) -> String {
  if let s = attribute(element, name) as? String { return s.trimmingCharacters(in: .whitespacesAndNewlines) }
  return ""
}

func frameOf(_ element: AXUIElement) -> CGRect? {
  guard let p = attribute(element, kAXPositionAttribute), let s = attribute(element, kAXSizeAttribute) else { return nil }
  var point = CGPoint.zero, size = CGSize.zero
  guard CFGetTypeID(p) == AXValueGetTypeID(), CFGetTypeID(s) == AXValueGetTypeID() else { return nil }
  AXValueGetValue(p as! AXValue, .cgPoint, &point)
  AXValueGetValue(s as! AXValue, .cgSize, &size)
  return CGRect(origin: point, size: size)
}

func frontWindow(_ pid: pid_t) -> AXUIElement? {
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 1.5)
  // Electron and Chrome-based apps build their tree only when asked.
  _ = AXUIElementSetAttributeValue(app, "AXManualAccessibility" as CFString, kCFBooleanTrue)
  for name in [kAXFocusedWindowAttribute, kAXMainWindowAttribute] {
    if let w = attribute(app, name), CFGetTypeID(w) == AXUIElementGetTypeID() { return (w as! AXUIElement) }
  }
  if let all = attribute(app, kAXWindowsAttribute) as? [AXUIElement] { return all.first }
  return nil
}

// ── The outline: a window's controls, numbered ──────────────────────────

let KINDS: [String: String] = [
  "AXButton": "button", "AXCheckBox": "checkbox", "AXRadioButton": "option", "AXTextField": "text field",
  "AXTextArea": "text area", "AXPopUpButton": "pop-up", "AXComboBox": "combo box", "AXMenuButton": "menu button",
  "AXLink": "link", "AXSlider": "slider", "AXDisclosureTriangle": "disclosure", "AXIncrementor": "stepper",
  "AXMenuItem": "menu item", "AXRow": "row", "AXCell": "cell", "AXTab": "tab", "AXColorWell": "colour",
  "AXDateField": "date field", "AXSearchField": "search field", "AXSegmentedControl": "segments",
]
var outlines: [pid_t: [AXUIElement]] = [:]
var windowFrames: [pid_t: CGRect] = [:]

func outline(_ pid: pid_t, _ window: AXUIElement, _ bounds: CGRect) -> [String] {
  var lines: [String] = []
  var found: [AXUIElement] = []
  var seen = 0, size = 0
  let started = Date()
  func walk(_ e: AXUIElement, _ depth: Int) {
    if depth > 40 || seen > 5000 || size > 9000 || lines.count > 400 || Date().timeIntervalSince(started) > 3 { return }
    seen += 1
    let role = text(e, kAXRoleAttribute)
    let frame = frameOf(e)
    // Skip what is scrolled out of the window.
    if let f = frame, f.width > 0, f.height > 0, !f.intersects(bounds) { return }
    var name = text(e, kAXTitleAttribute)
    if name.isEmpty { name = text(e, kAXDescriptionAttribute) }
    if name.isEmpty { name = text(e, "AXPlaceholderValue") }
    if name.isEmpty { name = text(e, kAXHelpAttribute) }
    let subrole = text(e, kAXSubroleAttribute)
    if var kind = KINDS[role] {
      if subrole == "AXSwitch" { kind = "switch" }
      if subrole == "AXSearchField" { kind = "search field" }
      var line = "[\(found.count + 1)] \(kind)"
      if !name.isEmpty { line += " \"\(name.prefix(80))\"" }
      if let v = attribute(e, kAXValueAttribute) {
        if let s = v as? String, !s.isEmpty, s != name { line += " = \"\(s.prefix(120).replacingOccurrences(of: "\n", with: " "))\"" }
        else if let n = v as? NSNumber, role == "AXCheckBox" || role == "AXRadioButton" { line += n.intValue == 0 ? " (off)" : " (on)" }
        else if let n = v as? NSNumber, role == "AXSlider" { line += " = \(n)" }
      }
      if let enabled = attribute(e, kAXEnabledAttribute) as? Bool, !enabled { line += " (dimmed)" }
      if let focused = attribute(e, kAXFocusedAttribute) as? Bool, focused { line += " (focused)" }
      found.append(e)
      lines.append(line)
      size += line.count
    } else if role == "AXStaticText" || role == "AXHeading" {
      let words = text(e, kAXValueAttribute).isEmpty ? name : text(e, kAXValueAttribute)
      if !words.isEmpty && lines.last != "  \(words.prefix(160))" {
        let line = "  \(words.prefix(160).replacingOccurrences(of: "\n", with: " "))"
        lines.append(line)
        size += line.count
      }
    }
    if let kids = attribute(e, kAXChildrenAttribute) as? [AXUIElement] { for kid in kids { walk(kid, depth + 1) } }
  }
  walk(window, 0)
  outlines[pid] = found
  windowFrames[pid] = bounds
  return lines
}

/// Where to click an element: the middle of the part of it inside the window,
/// so a tall text area or a long list is clicked where it can be seen.
func visibleMiddle(_ pid: pid_t, _ e: AXUIElement) throws -> CGPoint {
  guard let f = frameOf(e), f.width > 0, f.height > 0 else { throw Fail(message: "that element has no place on screen; use a point in the picture") }
  let seen = windowFrames[pid].map { f.intersection($0) } ?? f
  if seen.isNull || seen.width < 1 || seen.height < 1 { throw Fail(message: "that element is scrolled out of view; scroll to it first") }
  return CGPoint(x: seen.midX, y: seen.midY)
}

func element(_ pid: pid_t, _ number: Int) throws -> AXUIElement {
  guard let list = outlines[pid], number >= 1, number <= list.count else { throw Fail(message: "there is no element \(number) in the last look; look again") }
  return list[number - 1]
}

// ── Mouse and keys ──────────────────────────────────────────────────────

let source = CGEventSource(stateID: .hidSystemState)
func post(_ event: CGEvent?) {
  guard let e = event else { return }
  e.setIntegerValueField(.eventSourceUserData, value: MARK)
  e.post(tap: .cghidEventTap)
}

/// A mouse event with no modifier keys held, whatever the keyboard last said.
func mouse(_ type: CGEventType, _ at: CGPoint, _ button: CGMouseButton = .left) -> CGEvent? {
  let event = CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: at, mouseButton: button)
  event?.flags = CGEventFlags()
  return event
}

let SYSTEM_OVERLAYS: Set<String> = ["Dock", "Window Server", "SystemUIServer", "Control Center", "Notification Center", "WindowManager", "Spotlight", "Wallpaper"]

/// Whose window is under a point, front to back, past Demesne's own light.
func ownerAt(_ point: CGPoint) -> (pid: pid_t, name: String)? {
  let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  let me = ProcessInfo.processInfo.processIdentifier
  for w in list {
    guard let pid = w[kCGWindowOwnerPID as String] as? Int32, pid != me else { continue }
    let layer = w[kCGWindowLayer as String] as? Int ?? 0
    if layer < 0 || layer >= 1000 { continue }
    if let alpha = w[kCGWindowAlpha as String] as? Double, alpha < 0.05 { continue }
    let b = w[kCGWindowBounds as String] as? [String: Any] ?? [:]
    let rect = CGRect(x: (b["X"] as? NSNumber)?.doubleValue ?? 0, y: (b["Y"] as? NSNumber)?.doubleValue ?? 0,
                      width: (b["Width"] as? NSNumber)?.doubleValue ?? 0, height: (b["Height"] as? NSNumber)?.doubleValue ?? 0)
    let owner = w[kCGWindowOwnerName as String] as? String ?? "another app"
    // The Dock and other system parts keep see-through windows the size of
    // the whole screen above every app; they don't take clicks there.
    if SYSTEM_OVERLAYS.contains(owner), NSScreen.screens.contains(where: { screen in rect.width * rect.height >= screen.frame.width * screen.frame.height * 0.9 }) { continue }
    if rect.contains(point) { return (pid, owner) }
  }
  return nil
}

func checkPoint(_ point: CGPoint, _ app: NSRunningApplication) throws {
  guard let owner = ownerAt(point) else { throw Fail(message: "nothing of \(app.localizedName ?? "that app") is at \(Int(point.x)),\(Int(point.y))") }
  if owner.pid != app.processIdentifier { throw Fail(message: "that point is over \(owner.name), not \(app.localizedName ?? "the app"); Demesne only acts in the app it was allowed") }
}

let MODIFIERS: [String: CGEventFlags] = [
  "cmd": .maskCommand, "command": .maskCommand, "shift": .maskShift, "option": .maskAlternate, "alt": .maskAlternate,
  "ctrl": .maskControl, "control": .maskControl, "fn": .maskSecondaryFn,
]
let KEYS: [String: CGKeyCode] = [
  "a": 0, "s": 1, "d": 2, "f": 3, "h": 4, "g": 5, "z": 6, "x": 7, "c": 8, "v": 9, "b": 11, "q": 12, "w": 13, "e": 14,
  "r": 15, "y": 16, "t": 17, "1": 18, "2": 19, "3": 20, "4": 21, "6": 22, "5": 23, "=": 24, "9": 25, "7": 26, "-": 27,
  "8": 28, "0": 29, "]": 30, "o": 31, "u": 32, "[": 33, "i": 34, "p": 35, "return": 36, "l": 37, "j": 38, "'": 39,
  "k": 40, ";": 41, "\\": 42, ",": 43, "/": 44, "n": 45, "m": 46, ".": 47, "tab": 48, "space": 49, "\u{60}": 50,
  "delete": 51, "backspace": 51, "escape": 53, "esc": 53, "enter": 76, "f1": 122, "f2": 120, "f3": 99, "f4": 118,
  "f5": 96, "f6": 97, "f7": 98, "f8": 100, "f9": 101, "f10": 109, "f11": 103, "f12": 111, "home": 115, "pageup": 116,
  "forwarddelete": 117, "end": 119, "pagedown": 121, "left": 123, "right": 124, "down": 125, "up": 126,
]

func tapKey(_ code: CGKeyCode, _ flags: CGEventFlags) {
  let down = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: true)
  down?.flags = flags
  post(down)
  let up = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: false)
  up?.flags = flags
  post(up)
  pause(0.02)
}

let MODIFIER_KEYS: [String: CGKeyCode] = ["cmd": 55, "command": 55, "shift": 56, "option": 58, "alt": 58, "ctrl": 59, "control": 59, "fn": 63]

/// A modifier key itself going down or up, so the system's own idea of which
/// modifiers are held stays true (a Cmd left "held" turns later clicks into Cmd-clicks).
func modifierKey(_ code: CGKeyCode, _ down: Bool, _ flags: CGEventFlags) {
  let event = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down)
  event?.type = .flagsChanged
  event?.flags = flags
  post(event)
}

func pressKeys(_ combo: String) throws {
  for chord in combo.lowercased().split(separator: " ") {
    var flags = CGEventFlags()
    var held: [(CGKeyCode, CGEventFlags)] = []
    var key: CGKeyCode?
    for part in chord.split(separator: "+", omittingEmptySubsequences: false).map(String.init) {
      let word = part.isEmpty ? "+" : part
      if let flag = MODIFIERS[word] { flags.insert(flag); held.append((MODIFIER_KEYS[word] ?? 55, flag)) }
      else if let code = KEYS[word] { key = code }
      else { throw Fail(message: "\(word) isn't a key Demesne knows; use names like cmd+s, return, tab, escape, up, f5") }
    }
    guard let code = key else { throw Fail(message: "\(chord) has no key besides modifiers") }
    if halted { throw Fail(message: "stopped") }
    var now = CGEventFlags()
    for (modifier, flag) in held { now.insert(flag); modifierKey(modifier, true, now) }
    tapKey(code, flags)
    for (modifier, flag) in held.reversed() { now.remove(flag); modifierKey(modifier, false, now) }
    pause(0.02)
  }
}

func typeText(_ words: String) throws {
  for character in words {
    if halted { throw Fail(message: "stopped") }
    if character == "\n" || character == "\r\n" { tapKey(36, CGEventFlags()); continue }
    if character == "\t" { tapKey(48, CGEventFlags()); continue }
    let units = Array(String(character).utf16)
    for down in [true, false] {
      let event = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: down)
      event?.flags = CGEventFlags()
      event?.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
      post(event)
    }
    pause(0.006)
  }
}

func click(_ point: CGPoint, _ button: String, _ count: Int) {
  let kinds: (CGEventType, CGEventType, CGMouseButton) = button == "right" ? (.rightMouseDown, .rightMouseUp, .right)
    : button == "middle" ? (.otherMouseDown, .otherMouseUp, .center) : (.leftMouseDown, .leftMouseUp, .left)
  post(mouse(.mouseMoved, point))
  pause(0.06)
  for n in 1...max(1, min(count, 3)) {
    let down = mouse(kinds.0, point, kinds.2)
    down?.setIntegerValueField(.mouseEventClickState, value: Int64(n))
    post(down)
    // A press, like a finger's: apps that track the button see it held.
    pause(0.05)
    let up = mouse(kinds.1, point, kinds.2)
    up?.setIntegerValueField(.mouseEventClickState, value: Int64(n))
    post(up)
    pause(0.04)
  }
}

func drag(_ from: CGPoint, _ to: CGPoint) {
  post(mouse(.mouseMoved, from))
  pause(0.05)
  post(mouse(.leftMouseDown, from))
  pause(0.05)
  for step in 1...16 {
    let t = CGFloat(step) / 16
    let p = CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t)
    post(mouse(.leftMouseDragged, p))
    pause(0.015)
  }
  post(mouse(.leftMouseUp, to))
}

func scroll(_ point: CGPoint, _ dx: Int, _ dy: Int) {
  post(mouse(.mouseMoved, point))
  pause(0.05)
  for _ in 0..<max(abs(dx), abs(dy)) {
    if halted { return }
    let event = CGEvent(scrollWheelEvent2Source: source, units: .line, wheelCount: 2,
                        wheel1: Int32(dy == 0 ? 0 : (dy > 0 ? -3 : 3)), wheel2: Int32(dx == 0 ? 0 : (dx > 0 ? -3 : 3)), wheel3: 0)
    post(event)
    pause(0.03)
  }
}

func point(_ command: [String: Any], _ x: String = "x", _ y: String = "y") throws -> CGPoint {
  guard let px = (command[x] as? NSNumber)?.doubleValue, let py = (command[y] as? NSNumber)?.doubleValue else { throw Fail(message: "a point needs \(x) and \(y)") }
  return CGPoint(x: px, y: py)
}

// ── Commands ────────────────────────────────────────────────────────────

func look(_ app: NSRunningApplication) throws -> [String: Any] {
  bringForward(app)
  pause(0.15)
  guard let window = frontWindow(app.processIdentifier), let bounds = frameOf(window) else {
    throw Fail(message: "\(app.localizedName ?? "That app") has no window open; open one (key cmd+n, or open with a file) and look again")
  }
  let lines = outline(app.processIdentifier, window, bounds)
  return ["app": app.localizedName ?? "", "pid": app.processIdentifier, "title": text(window, kAXTitleAttribute),
          "x": bounds.origin.x, "y": bounds.origin.y, "width": bounds.width, "height": bounds.height,
          "front": frontPid() == app.processIdentifier, "outline": lines]
}

func handle(_ command: [String: Any]) throws -> [String: Any] {
  let action = command["do"] as? String ?? ""
  switch action {
  case "access":
    let ask = command["ask"] as? Bool ?? false
    let screen = CGPreflightScreenCaptureAccess()
    let hands = ask ? AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) : AXIsProcessTrusted()
    if ask && !screen { _ = CGRequestScreenCaptureAccess() }
    return ["screen": screen, "accessibility": hands]
  case "sign":
    if command["on"] as? Bool ?? false {
      showSign(command["app"] as? String ?? "an app")
      return ["sign": true, "esc": armTap()]
    }
    hideSign()
    return ["sign": false]
  case "look":
    return try look(try target(command))
  case "press":
    let app = try target(command)
    bringForward(app)
    let e = try element(app.processIdentifier, (command["element"] as? NSNumber)?.intValue ?? 0)
    var names: CFArray?
    AXUIElementCopyActionNames(e, &names)
    let actions = (names as? [String]) ?? []
    let button = command["button"] as? String ?? "left"
    let count = (command["clicks"] as? NSNumber)?.intValue ?? 1
    if button == "left" && count == 1 && actions.contains(kAXPressAction) && AXUIElementPerformAction(e, kAXPressAction as CFString) == .success {
      return ["how": "pressed"]
    }
    if button == "right" && actions.contains(kAXShowMenuAction) && AXUIElementPerformAction(e, kAXShowMenuAction as CFString) == .success {
      return ["how": "menu"]
    }
    let p = try visibleMiddle(app.processIdentifier, e)
    try checkPoint(p, app)
    click(p, button, count)
    return ["how": "clicked", "x": p.x, "y": p.y]
  case "focus":
    let app = try target(command)
    bringForward(app)
    let e = try element(app.processIdentifier, (command["element"] as? NSNumber)?.intValue ?? 0)
    if AXUIElementSetAttributeValue(e, kAXFocusedAttribute as CFString, kCFBooleanTrue) != .success {
      let p = try visibleMiddle(app.processIdentifier, e)
      try checkPoint(p, app)
      click(p, "left", 1)
    }
    return ["focused": true]
  case "click":
    let app = try target(command)
    bringForward(app)
    let p = try point(command)
    try checkPoint(p, app)
    click(p, command["button"] as? String ?? "left", (command["clicks"] as? NSNumber)?.intValue ?? 1)
    return ["clicked": true]
  case "move":
    let app = try target(command)
    bringForward(app)
    let p = try point(command)
    try checkPoint(p, app)
    post(mouse(.mouseMoved, p))
    return ["moved": true]
  case "drag":
    let app = try target(command)
    bringForward(app)
    let from = try point(command), to = try point(command, "to_x", "to_y")
    try checkPoint(from, app)
    drag(from, to)
    return ["dragged": true]
  case "scroll":
    let app = try target(command)
    bringForward(app)
    let p = try point(command)
    try checkPoint(p, app)
    scroll(p, (command["dx"] as? NSNumber)?.intValue ?? 0, (command["dy"] as? NSNumber)?.intValue ?? 0)
    return ["scrolled": true]
  case "type":
    let app = try target(command)
    bringForward(app)
    if frontPid() != app.processIdentifier { throw Fail(message: "\(app.localizedName ?? "the app") didn't come to the front, so nothing was typed") }
    try typeText(command["text"] as? String ?? "")
    return ["typed": true]
  case "key":
    let app = try target(command)
    bringForward(app)
    if frontPid() != app.processIdentifier { throw Fail(message: "\(app.localizedName ?? "the app") didn't come to the front, so no keys were pressed") }
    try pressKeys(command["keys"] as? String ?? "")
    return ["pressed": true]
  default:
    throw Fail(message: "unknown command \(action)")
  }
}

let application = NSApplication.shared
application.setActivationPolicy(.accessory)
setvbuf(stdout, nil, _IOLBF, 0)
DispatchQueue.global().async {
  while let line = readLine() {
    guard let data = line.data(using: .utf8), let command = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
      if !line.trimmingCharacters(in: .whitespaces).isEmpty { emit(["error": "that line isn't a JSON command", "id": 0]) }
      continue
    }
    // One command at a time: the next waits until this one has answered,
    // even while this one pauses (a pause lets the main run loop turn).
    DispatchQueue.main.sync {
      var reply: [String: Any]
      do { reply = try handle(command) } catch let failure as Fail { reply = ["error": failure.message] } catch { reply = ["error": "\(error)"] }
      reply["id"] = command["id"] ?? 0
      emit(reply)
    }
  }
  DispatchQueue.main.async { hideSign(); exit(0) }
}
emit(["ready": true])
application.run()
`;

export interface HandsBounds { x: number; y: number; width: number; height: number }
export type HandsReply = Record<string, unknown> & { error?: string };

/// The running helper: one command at a time, in order.
export class MacHands {
  private child: ChildProcessWithoutNullStreams | null = null;
  private starting: Promise<ChildProcessWithoutNullStreams> | null = null;
  private waiting = new Map<number, (reply: HandsReply) => void>();
  private next = 1;
  private queue: Promise<unknown> = Promise.resolve();
  private stopped = new Set<(by: string) => void>();

  constructor(private readonly options: ScreenOptions = {}) {}

  /// Esc or a click on the menu bar sign.
  onStop(listener: (by: string) => void) { this.stopped.add(listener); return () => { this.stopped.delete(listener); }; }

  private async start(): Promise<ChildProcessWithoutNullStreams> {
    if (this.child) return this.child;
    this.starting ??= (async () => {
      const helper = await swiftHelper(MAC_HANDS, "demesne-hands", this.options);
      const child = spawn(helper.command, helper.prefix, { stdio: ["pipe", "pipe", "pipe"] });
      let buffer = "";
      let ready!: () => void;
      const up = new Promise<void>((done) => { ready = done; });
      child.stdout.on("data", (chunk: Buffer) => {
        buffer += chunk.toString("utf8");
        for (let at = buffer.indexOf("\n"); at >= 0; at = buffer.indexOf("\n")) {
          const line = buffer.slice(0, at).trim();
          buffer = buffer.slice(at + 1);
          if (!line) continue;
          let reply: HandsReply;
          try { reply = JSON.parse(line) as HandsReply; } catch { continue; }
          if (reply.ready) { ready(); continue; }
          if (reply.event === "stop") { for (const listener of this.stopped) listener(String(reply.by ?? "esc")); continue; }
          const id = Number(reply.id);
          const done = this.waiting.get(id);
          if (done) { this.waiting.delete(id); done(reply); }
        }
      });
      child.stderr.on("data", () => {});
      const gone = () => {
        if (this.child === child) this.child = null;
        this.starting = null;
        for (const done of this.waiting.values()) done({ error: "Demesne's hands stopped unexpectedly; try again" });
        this.waiting.clear();
        ready();
      };
      child.on("exit", gone);
      child.on("error", gone);
      await Promise.race([up, new Promise((done) => setTimeout(done, 20_000))]);
      if (child.exitCode !== null || child.killed) throw new Error("Demesne's hands couldn't start. Computer use needs the Swift command-line tools (xcode-select --install).");
      this.child = child;
      return child;
    })();
    try { return await this.starting; } finally { this.starting = null; }
  }

  /// One command; the reply, or an error the helper gave in words.
  call(command: Record<string, unknown>, signal?: AbortSignal, timeoutMs = 30_000): Promise<HandsReply> {
    const run = async () => {
      signal?.throwIfAborted();
      const child = await this.start();
      const id = this.next++;
      return await new Promise<HandsReply>((resolve, reject) => {
        const timer = setTimeout(() => { this.waiting.delete(id); reject(new Error("The computer didn't answer in time")); }, timeoutMs);
        const abort = () => { clearTimeout(timer); this.waiting.delete(id); reject(signal!.reason ?? new Error("Stopped")); };
        signal?.addEventListener("abort", abort, { once: true });
        this.waiting.set(id, (reply) => { clearTimeout(timer); signal?.removeEventListener("abort", abort); resolve(reply); });
        child.stdin.write(`${JSON.stringify({ ...command, id })}\n`);
      });
    };
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => {});
    return result;
  }

  close() { this.child?.stdin.end(); this.child?.kill(); this.child = null; }
}

/// A picture of part of the screen in points: screencapture takes it at the
/// screen's own pixels, sips scales it to the window's size in points (and
/// further, down to `longest`, for a very large window). `scale` is the
/// picture's pixels per point.
export async function regionPicture(bounds: HandsBounds, options: ScreenOptions & { longest?: number } = {}): Promise<{ png: Uint8Array; width: number; height: number; scale: number }> {
  const run = options.run ?? runCommand;
  const root = await mkdtemp(join(tmpdir(), "demesne-hands-"));
  try {
    const file = join(root, "region.png");
    const x = Math.round(bounds.x), y = Math.round(bounds.y), width = Math.max(1, Math.round(bounds.width)), height = Math.max(1, Math.round(bounds.height));
    const shot = await run("/usr/sbin/screencapture", ["-x", `-R${x},${y},${width},${height}`, "-t", "png", file], { signal: options.signal, timeoutMs: 30_000 });
    if (shot.code !== 0 || !existsSync(file)) throw new Error(`Couldn't picture the screen. Allow Demesne under System Settings › Privacy & Security › Screen & System Audio Recording, then try again.`);
    const longest = options.longest ?? 1568;
    const scale = Math.min(1, longest / Math.max(width, height));
    const outWidth = Math.max(1, Math.round(width * scale)), outHeight = Math.max(1, Math.round(height * scale));
    await run("/usr/bin/sips", ["-z", String(outHeight), String(outWidth), file], { signal: options.signal, timeoutMs: 30_000 });
    return { png: await readFile(file), width: outWidth, height: outHeight, scale: outWidth / width };
  } finally { await rm(root, { recursive: true, force: true }); }
}
