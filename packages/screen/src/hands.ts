/// Demesne's hands on the Mac (pass 283, sign from pass 284 A). A Swift
/// helper that stays running while a chat uses the computer: it looks at an
/// app's front window through Accessibility (a numbered outline of its
/// controls), and acts with its own pointer: clicks, scrolls and keys go
/// straight to the app's process (CGEvent postToPid) while a grey arrow shows
/// where, text goes in through Accessibility, so the person keeps their own
/// pointer and keyboard. It draws the soft grey edge around every screen plus
/// a small sign in the menu bar. Esc anywhere, or a click on the sign, stops
/// it. Pictures are of the window by number (screencapture -l), scaled to the
/// window's own points so a point in the picture is a point on the screen.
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
struct Dimmed: Error {}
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
  hideGhost()
  if let t = tap { CGEvent.tapEnable(tap: t, enable: false) }
}

// ── Apps and windows ────────────────────────────────────────────────────

func runningApp(_ name: String) -> NSRunningApplication? {
  let want = name.lowercased()
  let apps = NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }
  return apps.first { ($0.localizedName ?? "").lowercased() == want }
    ?? apps.first { ($0.bundleURL?.deletingPathExtension().lastPathComponent ?? "").lowercased() == want }
    // System parts with no Dock icon: a dialog's agent, the Dock, Control Center.
    ?? NSWorkspace.shared.runningApplications.first { ($0.localizedName ?? "").lowercased() == want }
}

func frontPid() -> pid_t { NSWorkspace.shared.frontmostApplication?.processIdentifier ?? 0 }

func bringForward(_ app: NSRunningApplication) {
  if frontPid() == app.processIdentifier || app.activationPolicy == .prohibited { return }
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

/// A button inside an element by its title (any of the given, ignoring case).
func buttonTitled(_ root: AXUIElement, _ titles: [String]) -> AXUIElement? {
  var found: AXUIElement?
  var seen = 0
  func walk(_ e: AXUIElement, _ depth: Int) {
    if found != nil || depth > 8 || seen > 800 { return }
    seen += 1
    if text(e, kAXRoleAttribute) == "AXButton" && titles.contains(text(e, kAXTitleAttribute).lowercased()) { found = e; return }
    for kid in (attribute(e, kAXChildrenAttribute) as? [AXUIElement]) ?? [] { walk(kid, depth + 1) }
  }
  walk(root, 0)
  return found
}

/// The window each app was last looked at in.
var lookedWindow: [pid_t: AXUIElement] = [:]

/// Every window of the app, front to back, as the app lists them.
func windowsOf(_ pid: pid_t) -> [AXUIElement] {
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 1.5)
  return (attribute(app, kAXWindowsAttribute) as? [AXUIElement]) ?? []
}

/// What a window is, in a word, for the list a look returns.
func windowKind(_ w: AXUIElement) -> String {
  switch text(w, kAXSubroleAttribute) {
  case "AXDialog", "AXSystemDialog": return "dialog"
  case "AXFloatingWindow", "AXSystemFloatingWindow": return "panel"
  default: return "window"
  }
}

/// A sheet (Save, Print, an alert) hangs off its window and holds it until
/// answered; the look goes to the sheet then.
func sheetOf(_ w: AXUIElement) -> AXUIElement? {
  for kid in (attribute(w, kAXChildrenAttribute) as? [AXUIElement]) ?? [] where text(kid, kAXRoleAttribute) == "AXSheet" {
    if let f = frameOf(kid), f.width > 0, f.height > 0 { return kid }
  }
  return nil
}

/// Something with a place on screen for an app with no windows at all,
/// like the Dock's row of icons or a menu bar extra.
func firstPart(_ pid: pid_t) -> AXUIElement? {
  let app = AXUIElementCreateApplication(pid)
  AXUIElementSetMessagingTimeout(app, 1.5)
  for kid in (attribute(app, kAXChildrenAttribute) as? [AXUIElement]) ?? [] where text(kid, kAXRoleAttribute) != "AXMenuBar" {
    if let f = frameOf(kid), f.width > 4, f.height > 4 { return kid }
  }
  return nil
}

// ── The outline: a window's controls, numbered ──────────────────────────

let KINDS: [String: String] = [
  "AXButton": "button", "AXCheckBox": "checkbox", "AXRadioButton": "option", "AXTextField": "text field",
  "AXTextArea": "text area", "AXPopUpButton": "pop-up", "AXComboBox": "combo box", "AXMenuButton": "menu button",
  "AXLink": "link", "AXSlider": "slider", "AXDisclosureTriangle": "disclosure", "AXIncrementor": "stepper",
  "AXMenuItem": "menu item", "AXRow": "row", "AXCell": "cell", "AXTab": "tab", "AXColorWell": "colour",
  "AXDateField": "date field", "AXSearchField": "search field", "AXSegmentedControl": "segments",
  "AXDockItem": "dock item",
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

// ── Where events go ─────────────────────────────────────────────────────

let source = CGEventSource(stateID: .hidSystemState)
// Fields 91 and 92 of a mouse event name the window under the pointer;
// set, the app takes the event as aimed at that window.
let WINDOW_UNDER = unsafeBitCast(UInt32(91), to: CGEventField.self)
let WINDOW_TAKES = unsafeBitCast(UInt32(92), to: CGEventField.self)

/// Demesne's own hand. Normally its events go straight to the app's process
/// and window, so the person keeps their pointer and keyboard and the app
/// can stay behind other windows. In front, they go through the system like
/// the person's own mouse and keyboard: the app comes forward and the real
/// pointer moves (for the few apps that ignore events they didn't get from
/// the system).
struct Hand {
  let pid: pid_t
  let window: CGWindowID
  let front: Bool
  func send(_ event: CGEvent?) {
    guard let e = event else { return }
    e.setIntegerValueField(.eventSourceUserData, value: MARK)
    if front { e.post(tap: .cghidEventTap); return }
    if window != 0 && e.type != .keyDown && e.type != .keyUp && e.type != .flagsChanged {
      e.setIntegerValueField(WINDOW_UNDER, value: Int64(window))
      e.setIntegerValueField(WINDOW_TAKES, value: Int64(window))
    }
    e.postToPid(pid)
  }
}

/// A mouse event with no modifier keys held, whatever the keyboard last said.
func mouse(_ type: CGEventType, _ at: CGPoint, _ button: CGMouseButton = .left) -> CGEvent? {
  let event = CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: at, mouseButton: button)
  event?.flags = CGEventFlags()
  return event
}

// ── Demesne's own pointer: a grey arrow that goes where it acts ─────────

// Pass 285 B: a rounded arrow of frosted silver, like the pill, with a soft
// shadow. It leans a little into the way it moves, settles upright, and
// dips on each click.
let GHOST = CGSize(width: 26, height: 30)
let TIP = CGPoint(x: 6, y: 5) // the arrow's tip in the panel, from its top left

final class GhostView: NSView {
  let arrow = CALayer()
  override init(frame: NSRect) {
    super.init(frame: frame)
    wantsLayer = true
    // The arrow's own drawing is top-down; it turns and dips about its tip.
    arrow.isGeometryFlipped = true
    arrow.anchorPoint = CGPoint(x: TIP.x / frame.width, y: (frame.height - TIP.y) / frame.height)
    arrow.frame = CGRect(origin: .zero, size: frame.size)
    let path = CGMutablePath()
    let o = CGPoint(x: TIP.x - 3.6, y: TIP.y - 2.2)
    func at(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: x + o.x, y: y + o.y) }
    path.move(to: at(3.2, 2.6))
    path.addCurve(to: at(4.8, 1.9), control1: at(3.2, 1.7), control2: at(4.2, 1.3))
    path.addLine(to: at(15.8, 12.3))
    path.addCurve(to: at(15.1, 13.9), control1: at(16.4, 12.9), control2: at(16.0, 13.9))
    path.addLine(to: at(10.5, 13.9))
    path.addLine(to: at(7.2, 19.5))
    path.addCurve(to: at(5.3, 19.2), control1: at(6.7, 20.3), control2: at(5.5, 20.1))
    path.closeSubpath()
    let shadow = CAShapeLayer()
    shadow.path = path
    shadow.fillColor = NSColor(calibratedWhite: 0.6, alpha: 0.9).cgColor
    shadow.shadowColor = NSColor.black.cgColor
    shadow.shadowOpacity = 0.28
    shadow.shadowRadius = 2
    shadow.shadowOffset = CGSize(width: 0, height: 1.5)
    arrow.addSublayer(shadow)
    let glass = CAGradientLayer()
    glass.frame = CGRect(origin: .zero, size: frame.size)
    glass.colors = [NSColor(calibratedRed: 0.957, green: 0.961, blue: 0.973, alpha: 0.96).cgColor,
                    NSColor(calibratedRed: 0.663, green: 0.682, blue: 0.718, alpha: 0.92).cgColor]
    glass.startPoint = CGPoint(x: 0, y: 0)
    glass.endPoint = CGPoint(x: 1, y: 1)
    let mask = CAShapeLayer()
    mask.path = path
    glass.mask = mask
    arrow.addSublayer(glass)
    let rim = CAShapeLayer()
    rim.path = path
    rim.fillColor = nil
    rim.strokeColor = NSColor(calibratedWhite: 1, alpha: 0.95).cgColor
    rim.lineWidth = 1.2
    rim.lineJoin = .round
    arrow.addSublayer(rim)
    layer?.addSublayer(arrow)
  }
  required init?(coder: NSCoder) { return nil }
}

var ghost: NSPanel?
var ghostAt = CGPoint.zero

/// The arrow's tip sits at a point given in screen points from the top left.
func ghostFrame(_ p: CGPoint) -> NSRect {
  let top = NSScreen.screens.first?.frame.height ?? 0
  return NSRect(x: p.x - TIP.x, y: top - p.y - (GHOST.height - TIP.y), width: GHOST.width, height: GHOST.height)
}

func ghostTo(_ p: CGPoint) {
  if let shown = ghost {
    // Quick out, gentle in (pass 285): most of the way is covered at once,
    // and the click lands as it arrives rather than after a pause.
    let lean = max(-14, min(14, (p.x - ghostAt.x) / 18)) * .pi / 180
    if abs(lean) > 0.01, let view = shown.contentView as? GhostView {
      let turn = CAKeyframeAnimation(keyPath: "transform.rotation.z")
      turn.values = [0, -lean, 0]
      turn.keyTimes = [0, 0.25, 1]
      turn.duration = 0.2
      turn.timingFunction = CAMediaTimingFunction(name: .easeOut)
      view.arrow.add(turn, forKey: "lean")
    }
    NSAnimationContext.runAnimationGroup { context in
      context.duration = 0.12
      context.timingFunction = CAMediaTimingFunction(controlPoints: 0.2, 0.9, 0.3, 1)
      shown.animator().setFrame(ghostFrame(p), display: true)
    }
    ghostAt = p
    pause(0.1)
    return
  }
  let panel = NSPanel(contentRect: ghostFrame(p), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
  panel.isOpaque = false
  panel.backgroundColor = .clear
  panel.hasShadow = false
  panel.ignoresMouseEvents = true
  panel.level = .screenSaver
  panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary, .ignoresCycle]
  // Like the edge, never in a picture.
  panel.sharingType = .none
  panel.isReleasedWhenClosed = false
  panel.contentView = GhostView(frame: NSRect(origin: .zero, size: GHOST))
  panel.alphaValue = 0
  panel.orderFrontRegardless()
  NSAnimationContext.runAnimationGroup { context in context.duration = 0.1; panel.animator().alphaValue = 1 }
  ghost = panel
  ghostAt = p
}

/// The dip on a click.
func ghostTap() {
  guard let view = ghost?.contentView as? GhostView else { return }
  let dip = CAKeyframeAnimation(keyPath: "transform.scale")
  dip.values = [1, 0.86, 1]
  dip.keyTimes = [0, 0.4, 1]
  dip.duration = 0.16
  view.arrow.add(dip, forKey: "dip")
}

func hideGhost() { ghost?.orderOut(nil); ghost = nil }

// ── Checking where a point is ───────────────────────────────────────────

let SYSTEM_OVERLAYS: Set<String> = ["Dock", "Window Server", "SystemUIServer", "Control Center", "Notification Center", "WindowManager", "Spotlight", "Wallpaper"]

func boundsRect(_ w: [String: Any]) -> CGRect {
  let b = w[kCGWindowBounds as String] as? [String: Any] ?? [:]
  return CGRect(x: (b["X"] as? NSNumber)?.doubleValue ?? 0, y: (b["Y"] as? NSNumber)?.doubleValue ?? 0,
                width: (b["Width"] as? NSNumber)?.doubleValue ?? 0, height: (b["Height"] as? NSNumber)?.doubleValue ?? 0)
}

/// Whose window is under a point, front to back, past Demesne's own light.
func ownerAt(_ point: CGPoint) -> (pid: pid_t, name: String)? {
  let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  let me = ProcessInfo.processInfo.processIdentifier
  for w in list {
    guard let pid = w[kCGWindowOwnerPID as String] as? Int32, pid != me else { continue }
    let layer = w[kCGWindowLayer as String] as? Int ?? 0
    if layer < 0 || layer >= 1000 { continue }
    if let alpha = w[kCGWindowAlpha as String] as? Double, alpha < 0.05 { continue }
    let rect = boundsRect(w)
    let owner = w[kCGWindowOwnerName as String] as? String ?? "another app"
    // The Dock and other system parts keep see-through windows the size of
    // the whole screen above every app; they don't take clicks there.
    if SYSTEM_OVERLAYS.contains(owner), NSScreen.screens.contains(where: { screen in rect.width * rect.height >= screen.frame.width * screen.frame.height * 0.9 }) { continue }
    if rect.contains(point) { return (pid, owner) }
  }
  return nil
}

/// In front, the point must be over the app (the click goes to whatever is
/// there). Otherwise it goes to the app's window only, so it must be inside it.
func checkPoint(_ point: CGPoint, _ app: NSRunningApplication, _ hand: Hand) throws {
  let name = app.localizedName ?? "the app"
  if !hand.front {
    guard let frame = windowFrames[app.processIdentifier] else { throw Fail(message: "look at \(name) first") }
    if !frame.insetBy(dx: -1, dy: -1).contains(point) { throw Fail(message: "that point is outside \(name)'s window; pick one inside it") }
    return
  }
  guard let owner = ownerAt(point) else { throw Fail(message: "nothing of \(name) is at \(Int(point.x)),\(Int(point.y))") }
  if owner.pid != app.processIdentifier { throw Fail(message: "that point is over \(owner.name), not \(name); Demesne only acts in the app it was allowed") }
}

// ── Keys ────────────────────────────────────────────────────────────────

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
let MODIFIER_KEYS: [String: CGKeyCode] = ["cmd": 55, "command": 55, "shift": 56, "option": 58, "alt": 58, "ctrl": 59, "control": 59, "fn": 63]

func tapKey(_ hand: Hand, _ code: CGKeyCode, _ flags: CGEventFlags) {
  let down = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: true)
  down?.flags = flags
  hand.send(down)
  let up = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: false)
  up?.flags = flags
  hand.send(up)
  pause(0.02)
}

/// A modifier key itself going down or up, so the system's own idea of which
/// modifiers are held stays true (a Cmd left "held" turns later clicks into Cmd-clicks).
func modifierKey(_ hand: Hand, _ code: CGKeyCode, _ down: Bool, _ flags: CGEventFlags) {
  let event = CGEvent(keyboardEventSource: source, virtualKey: code, keyDown: down)
  event?.type = .flagsChanged
  event?.flags = flags
  hand.send(event)
}

func focusedElement(_ pid: pid_t) -> AXUIElement? {
  let app = AXUIElementCreateApplication(pid)
  guard let f = attribute(app, kAXFocusedUIElementAttribute), CFGetTypeID(f) == AXUIElementGetTypeID() else { return nil }
  return (f as! AXUIElement)
}

/// Asks the focused control to do something itself (AXConfirm is Return in a field).
func focusedPerform(_ pid: pid_t, _ action: String) -> Bool {
  guard let e = focusedElement(pid) else { return false }
  var names: CFArray?
  AXUIElementCopyActionNames(e, &names)
  guard ((names as? [String]) ?? []).contains(action) else { return false }
  return AXUIElementPerformAction(e, action as CFString) == .success
}

/// The menu item a shortcut belongs to, so cmd+s can be pressed in the app's
/// own menus while the app stays in the background.
func menuItem(_ pid: pid_t, _ key: String, _ flags: CGEventFlags) -> AXUIElement? {
  guard flags.contains(.maskCommand), key.count == 1 else { return nil }
  let app = AXUIElementCreateApplication(pid)
  guard let bar = attribute(app, kAXMenuBarAttribute), CFGetTypeID(bar) == AXUIElementGetTypeID() else { return nil }
  var want = 0
  if flags.contains(.maskShift) { want |= 1 }
  if flags.contains(.maskAlternate) { want |= 2 }
  if flags.contains(.maskControl) { want |= 4 }
  var found: AXUIElement?
  var seen = 0
  func walk(_ e: AXUIElement, _ depth: Int) {
    if found != nil || depth > 6 || seen > 4000 { return }
    seen += 1
    if text(e, kAXRoleAttribute) == "AXMenuItem" {
      let char = (attribute(e, "AXMenuItemCmdChar") as? String ?? "").lowercased()
      if char == key, let mods = attribute(e, "AXMenuItemCmdModifiers") as? NSNumber, mods.intValue == want { found = e; return }
    }
    if let kids = attribute(e, kAXChildrenAttribute) as? [AXUIElement] { for kid in kids { walk(kid, depth + 1) } }
  }
  walk(bar as! AXUIElement, 0)
  return found
}

func selectAll(_ field: AXUIElement) -> Bool {
  guard let count = attribute(field, kAXNumberOfCharactersAttribute) as? NSNumber else { return false }
  var settable: DarwinBoolean = false
  guard AXUIElementIsAttributeSettable(field, kAXSelectedTextRangeAttribute as CFString, &settable) == .success, settable.boolValue else { return false }
  var range = CFRange(location: 0, length: count.intValue)
  guard let value = AXValueCreate(.cfRange, &range) else { return false }
  return AXUIElementSetAttributeValue(field, kAXSelectedTextRangeAttribute as CFString, value) == .success
}

/// Presses keys; says how each chord went (a menu item, the control itself, or key events).
func pressKeys(_ hand: Hand, _ combo: String) throws -> [String] {
  var hows: [String] = []
  for chord in combo.lowercased().split(separator: " ").map(String.init) {
    var flags = CGEventFlags()
    var held: [(CGKeyCode, CGEventFlags)] = []
    var key: CGKeyCode?
    var word = ""
    for part in chord.split(separator: "+", omittingEmptySubsequences: false).map(String.init) {
      let name = part.isEmpty ? "+" : part
      if let flag = MODIFIERS[name] { flags.insert(flag); held.append((MODIFIER_KEYS[name] ?? 55, flag)) }
      else if let code = KEYS[name] { key = code; word = name }
      else { throw Fail(message: "\(name) isn't a key Demesne knows; use names like cmd+s, return, tab, escape, up, f5") }
    }
    guard let code = key else { throw Fail(message: "\(chord) has no key besides modifiers") }
    if halted { throw Fail(message: "stopped") }
    if !hand.front {
      // Select all in a text control: set its selection to the whole text.
      if word == "a" && flags == .maskCommand, let field = focusedElement(hand.pid), selectAll(field) { hows.append("select all"); continue }
      // Apps dim many menu items while they are behind, so a dimmed item
      // falls through to key events sent to the app.
      if let item = menuItem(hand.pid, word, flags) {
        // Apps dim many menu items while they are behind; the shortcut is
        // then pressed with the app briefly in front.
        if (attribute(item, kAXEnabledAttribute) as? Bool) == false { throw Dimmed() }
        if AXUIElementPerformAction(item, kAXPressAction as CFString) == .success { hows.append("menu \"\(text(item, kAXTitleAttribute))\""); pause(0.05); continue }
      }
      // A sheet answers Escape with its Cancel button and Return with its
      // default button; from behind, press those buttons themselves.
      if held.isEmpty, let window = lookedWindow[hand.pid] ?? frontWindow(hand.pid), let sheet = sheetOf(window) {
        let which = ["escape": kAXCancelButtonAttribute, "esc": kAXCancelButtonAttribute, "return": kAXDefaultButtonAttribute, "enter": kAXDefaultButtonAttribute][word]
        var button: AXUIElement?
        if let name = which, let b = attribute(sheet, name), CFGetTypeID(b) == AXUIElementGetTypeID() { button = (b as! AXUIElement) }
        // Many sheets (TextEdit's Save) don't name their Cancel button; find it by its title.
        if button == nil && which == kAXCancelButtonAttribute { button = buttonTitled(sheet, ["cancel", "abbrechen", "annuleren", "annuler", "cancelar", "annulla"]) }
        if let b = button, AXUIElementPerformAction(b, kAXPressAction as CFString) == .success {
          hows.append("sheet button \"\(text(b, kAXTitleAttribute))\""); pause(0.05); continue
        }
      }
      let own = ["return": "AXConfirm", "enter": "AXConfirm", "escape": "AXCancel", "esc": "AXCancel"]
      if held.isEmpty, let action = own[word], focusedPerform(hand.pid, action) { hows.append(word); continue }
    }
    var now = CGEventFlags()
    for (modifier, flag) in held { now.insert(flag); modifierKey(hand, modifier, true, now) }
    tapKey(hand, code, flags)
    for (modifier, flag) in held.reversed() { now.remove(flag); modifierKey(hand, modifier, false, now) }
    hows.append("keys")
    pause(0.02)
  }
  return hows
}

/// Types into the focused control by setting its selected text, as an input
/// method does: no key events, the app can stay behind. Checked: the
/// control's value must change. False when the control doesn't allow it.
func axInsert(_ hand: Hand, _ words: String) throws -> Bool {
  guard let field = focusedElement(hand.pid) else { return false }
  var settable: DarwinBoolean = false
  guard AXUIElementIsAttributeSettable(field, kAXSelectedTextAttribute as CFString, &settable) == .success, settable.boolValue else { return false }
  // A text area takes newlines; in a one-line field a newline is Return.
  let parts = text(field, kAXRoleAttribute) == "AXTextArea" ? [words] : words.components(separatedBy: "\n")
  var checked = false
  for (n, part) in parts.enumerated() {
    if halted { throw Fail(message: "stopped") }
    if n > 0 && !focusedPerform(hand.pid, "AXConfirm") { tapKey(hand, 36, CGEventFlags()) }
    if part.isEmpty { continue }
    let before = attribute(field, kAXValueAttribute) as? String
    if AXUIElementSetAttributeValue(field, kAXSelectedTextAttribute as CFString, part as CFString) != .success { return checked }
    if !checked {
      if (attribute(field, kAXValueAttribute) as? String) == before { return false }
      checked = true
    }
  }
  return true
}

func typeText(_ hand: Hand, _ words: String) throws {
  for character in words {
    if halted { throw Fail(message: "stopped") }
    if character == "\n" || character == "\r\n" { tapKey(hand, 36, CGEventFlags()); continue }
    if character == "\t" { tapKey(hand, 48, CGEventFlags()); continue }
    let units = Array(String(character).utf16)
    for down in [true, false] {
      let event = CGEvent(keyboardEventSource: source, virtualKey: 0, keyDown: down)
      event?.flags = CGEventFlags()
      event?.keyboardSetUnicodeString(stringLength: units.count, unicodeString: units)
      hand.send(event)
    }
    pause(0.006)
  }
}

// ── Mouse ───────────────────────────────────────────────────────────────

func click(_ hand: Hand, _ point: CGPoint, _ button: String, _ count: Int) {
  let kinds: (CGEventType, CGEventType, CGMouseButton) = button == "right" ? (.rightMouseDown, .rightMouseUp, .right)
    : button == "middle" ? (.otherMouseDown, .otherMouseUp, .center) : (.leftMouseDown, .leftMouseUp, .left)
  if !hand.front { ghostTo(point); ghostTap() }
  hand.send(mouse(.mouseMoved, point))
  pause(0.06)
  for n in 1...max(1, min(count, 3)) {
    let down = mouse(kinds.0, point, kinds.2)
    down?.setIntegerValueField(.mouseEventClickState, value: Int64(n))
    hand.send(down)
    // A press, like a finger's: apps that track the button see it held.
    pause(0.05)
    let up = mouse(kinds.1, point, kinds.2)
    up?.setIntegerValueField(.mouseEventClickState, value: Int64(n))
    hand.send(up)
    pause(0.04)
  }
}

/// A click from behind, done through Accessibility: AppKit apps ignore
/// mouse events sent straight to them while they are in the background (seen
/// with TextEdit on the Air), so the control under the point is asked to act
/// itself: a button is pressed, a text field gets the cursor at that spot.
/// Nil when there is nothing there that can act this way.
func axClick(_ pid: pid_t, _ p: CGPoint, _ button: String, _ count: Int) -> String? {
  var hit: AXUIElement?
  guard AXUIElementCopyElementAtPosition(AXUIElementCreateApplication(pid), Float(p.x), Float(p.y), &hit) == .success, let start = hit else { return nil }
  func actions(_ e: AXUIElement) -> [String] { var names: CFArray?; AXUIElementCopyActionNames(e, &names); return (names as? [String]) ?? [] }
  if button == "right" {
    var e: AXUIElement? = start
    for _ in 0..<4 { guard let now = e else { break }; if actions(now).contains(kAXShowMenuAction), AXUIElementPerformAction(now, kAXShowMenuAction as CFString) == .success { return "menu" }; e = parent(now) }
    return nil
  }
  if button != "left" { return nil }
  if let field = textAt(start, p) {
    let start = field
    _ = AXUIElementSetAttributeValue(start, kAXFocusedAttribute as CFString, kCFBooleanTrue)
    var where_ = p
    guard count == 1, let at = AXValueCreate(.cgPoint, &where_) else { return nil }
    var found: CFTypeRef?
    guard AXUIElementCopyParameterizedAttributeValue(start, kAXRangeForPositionParameterizedAttribute as CFString, at, &found) == .success,
          let value = found, CFGetTypeID(value) == AXValueGetTypeID() else { return "focused" }
    var range = CFRange(location: 0, length: 0)
    AXValueGetValue(value as! AXValue, .cfRange, &range)
    var caret = CFRange(location: range.location, length: 0)
    guard let set = AXValueCreate(.cfRange, &caret), AXUIElementSetAttributeValue(start, kAXSelectedTextRangeAttribute as CFString, set) == .success else { return "focused" }
    return "caret"
  }
  if count != 1 { return nil }
  var e: AXUIElement? = start
  for _ in 0..<4 {
    guard let now = e else { break }
    if actions(now).contains(kAXPressAction), AXUIElementPerformAction(now, kAXPressAction as CFString) == .success { return "pressed" }
    e = parent(now)
  }
  return nil
}

/// The text control a point is in: the element hit, one of its parents, or
/// the text inside a scroll area there (TextEdit answers the hit test with
/// something other than its text view, seen on the Air).
func textAt(_ hit: AXUIElement, _ p: CGPoint) -> AXUIElement? {
  func takesCaret(_ e: AXUIElement) -> Bool {
    var settable: DarwinBoolean = false
    guard AXUIElementIsAttributeSettable(e, kAXSelectedTextRangeAttribute as CFString, &settable) == .success, settable.boolValue else { return false }
    return frameOf(e)?.insetBy(dx: -2, dy: -2).contains(p) ?? true
  }
  var line: [AXUIElement] = []
  var e: AXUIElement? = hit
  for _ in 0..<4 { guard let now = e else { break }; line.append(now); e = parent(now) }
  for now in line where takesCaret(now) { return now }
  for now in line {
    let role = text(now, kAXRoleAttribute)
    guard role == "AXScrollArea" || role == "AXGroup" || role == "AXSplitGroup" else { continue }
    for kid in (attribute(now, kAXChildrenAttribute) as? [AXUIElement]) ?? [] where takesCaret(kid) { return kid }
  }
  return nil
}

func parent(_ e: AXUIElement) -> AXUIElement? {
  guard let up = attribute(e, kAXParentAttribute), CFGetTypeID(up) == AXUIElementGetTypeID() else { return nil }
  return (up as! AXUIElement)
}

func drag(_ hand: Hand, _ from: CGPoint, _ to: CGPoint) {
  if !hand.front { ghostTo(from) }
  hand.send(mouse(.mouseMoved, from))
  pause(0.05)
  hand.send(mouse(.leftMouseDown, from))
  pause(0.05)
  for step in 1...16 {
    let t = CGFloat(step) / 16
    let p = CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t)
    hand.send(mouse(.leftMouseDragged, p))
    if !hand.front { ghost?.setFrame(ghostFrame(p), display: true) }
    pause(0.015)
  }
  hand.send(mouse(.leftMouseUp, to))
}

func scroll(_ hand: Hand, _ point: CGPoint, _ dx: Int, _ dy: Int) {
  if !hand.front { ghostTo(point) }
  hand.send(mouse(.mouseMoved, point))
  pause(0.05)
  for _ in 0..<max(abs(dx), abs(dy)) {
    if halted { return }
    let event = CGEvent(scrollWheelEvent2Source: source, units: .line, wheelCount: 2,
                        wheel1: Int32(dy == 0 ? 0 : (dy > 0 ? -3 : 3)), wheel2: Int32(dx == 0 ? 0 : (dx > 0 ? -3 : 3)), wheel3: 0)
    event?.location = point
    hand.send(event)
    pause(0.03)
  }
}

func point(_ command: [String: Any], _ x: String = "x", _ y: String = "y") throws -> CGPoint {
  guard let px = (command[x] as? NSNumber)?.doubleValue, let py = (command[y] as? NSNumber)?.doubleValue else { throw Fail(message: "a point needs \(x) and \(y)") }
  return CGPoint(x: px, y: py)
}

// ── Windows by number, for pictures and for aiming events ───────────────

@_silgen_name("_AXUIElementGetWindow")
func axWindowNumber(_ element: AXUIElement, _ id: UnsafeMutablePointer<CGWindowID>) -> AXError

var windowIds: [pid_t: CGWindowID] = [:]

func windowNumber(_ pid: pid_t, _ window: AXUIElement, _ bounds: CGRect) -> CGWindowID {
  var id: CGWindowID = 0
  if axWindowNumber(window, &id) == .success && id != 0 { return id }
  let list = CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID) as? [[String: Any]] ?? []
  for w in list where (w[kCGWindowOwnerPID as String] as? Int32) == pid && (w[kCGWindowLayer as String] as? Int ?? 0) == 0 {
    let r = boundsRect(w)
    if abs(r.minX - bounds.minX) < 4 && abs(r.minY - bounds.minY) < 4 && abs(r.width - bounds.width) < 4 && abs(r.height - bounds.height) < 4 {
      return CGWindowID((w[kCGWindowNumber as String] as? NSNumber)?.uint32Value ?? 0)
    }
  }
  return 0
}

func onScreen(_ id: CGWindowID) -> Bool {
  let info = CGWindowListCopyWindowInfo([.optionIncludingWindow], id) as? [[String: Any]] ?? []
  return (info.first?[kCGWindowIsOnscreen as String] as? Bool) ?? false
}

/// In front, borrowed: the app comes forward for one command, then the app
/// the person was in comes back and their pointer returns to where it was.
var giveBack: (() -> Void)?

func borrow(_ app: NSRunningApplication) {
  if giveBack != nil { bringForward(app); return }
  let before = NSWorkspace.shared.frontmostApplication
  let pointer = CGEvent(source: nil)?.location
  bringForward(app)
  giveBack = {
    pause(0.05)
    if let p = pointer { CGWarpMouseCursorPosition(p); CGAssociateMouseAndMouseCursorPosition(1) }
    if let b = before, b.processIdentifier != app.processIdentifier, b.processIdentifier != ProcessInfo.processInfo.processIdentifier { bringForward(b) }
  }
}

/// Keys and typed text go to the app's focused window, so make the window
/// Demesne last looked at the focused one (raised within the app only; the
/// app itself stays where it is).
func aimAt(_ pid: pid_t) {
  guard let w = lookedWindow[pid], frameOf(w) != nil, text(w, kAXRoleAttribute) == "AXWindow" else { return }
  if let now = frontWindow(pid), CFEqual(now, w) { return }
  _ = AXUIElementSetAttributeValue(w, kAXMainAttribute as CFString, kCFBooleanTrue)
  _ = AXUIElementSetAttributeValue(w, kAXFocusedAttribute as CFString, kCFBooleanTrue)
  _ = AXUIElementPerformAction(w, kAXRaiseAction as CFString)
  pause(0.08)
}

/// The hand for a command. In the background it needs the window from the
/// last look; an app whose window couldn't be found by number is used in front.
func handFor(_ app: NSRunningApplication, _ command: [String: Any]) throws -> Hand {
  let pid = app.processIdentifier
  var front = command["front"] as? Bool ?? false
  guard let id = windowIds[pid] else { throw Fail(message: "look at \(app.localizedName ?? "the app") first") }
  if id == 0 { front = true }
  if front { borrow(app) }
  aimAt(pid)
  return Hand(pid: pid, window: id, front: front)
}

// ── Commands ────────────────────────────────────────────────────────────


/// The window to look at: one picked from the list by number, the one
/// looked at last (same), else the app's focused window.
func pickWindow(_ pid: pid_t, _ command: [String: Any]) throws -> AXUIElement? {
  if let n = (command["window"] as? NSNumber)?.intValue {
    let all = windowsOf(pid)
    guard n >= 1, n <= all.count else { throw Fail(message: "there is no window \(n); the app has \(all.count) open, look again for the list") }
    return all[n - 1]
  }
  if command["same"] as? Bool ?? false, let w = lookedWindow[pid], frameOf(w) != nil { return w }
  return frontWindow(pid)
}

func look(_ app: NSRunningApplication, _ front: Bool, _ command: [String: Any] = [:]) throws -> [String: Any] {
  let pid = app.processIdentifier
  if front { bringForward(app); pause(0.15) } else if app.isHidden { app.unhide(); pause(0.2) }
  var found = try pickWindow(pid, command).flatMap { w in frameOf(w).map { (w, $0) } }
  var id = found.map { windowNumber(pid, $0.0, $0.1) } ?? 0
  // A window on another Space, or minimised, can't be pictured from behind.
  if !front && app.activationPolicy == .regular && (found == nil || id == 0 || !onScreen(id)) {
    bringForward(app)
    pause(0.2)
    found = try pickWindow(pid, command).flatMap { w in frameOf(w).map { (w, $0) } }
    id = found.map { windowNumber(pid, $0.0, $0.1) } ?? 0
  }
  var part = false
  if found == nil, let p = firstPart(pid), let f = frameOf(p) { found = (p, f); id = 0; part = true }
  guard let pair = found else {
    throw Fail(message: "\(app.localizedName ?? "That app") has no window open; open one (key cmd+n, or open with a file) and look again")
  }
  var (window, bounds) = pair
  lookedWindow[pid] = window
  let title = text(window, kAXTitleAttribute)
  var sheet = false
  if let s = sheetOf(window), let f = frameOf(s) {
    // The sheet is a window of its own on screen: picture and outline it.
    var sid: CGWindowID = 0
    if axWindowNumber(s, &sid) != .success { sid = 0 }
    if sid == 0 { sid = windowNumber(pid, s, f) }
    window = s; bounds = f; sheet = true
    if sid != 0 { id = sid }
  }
  windowIds[pid] = id
  let lines = outline(pid, window, bounds)
  let looked = lookedWindow[pid]
  var list: [String] = []
  for (i, w) in windowsOf(pid).prefix(20).enumerated() {
    var line = "\(i + 1) \(windowKind(w))"
    let name = text(w, kAXTitleAttribute)
    if !name.isEmpty { line += " \"\(name.prefix(80))\"" }
    if let l = looked, CFEqual(l, w) { line += " (this one)" }
    if (attribute(w, kAXMinimizedAttribute) as? Bool) ?? false { line += " (minimised)" }
    if sheetOf(w) != nil { line += " (has a sheet open)" }
    list.append(line)
  }
  return ["app": app.localizedName ?? "", "pid": pid, "title": title, "window": Int(id),
          "x": bounds.origin.x, "y": bounds.origin.y, "width": bounds.width, "height": bounds.height,
          "front": frontPid() == pid, "outline": lines, "windows": list, "sheet": sheet, "part": part]
}

/// Opens the app if it isn't running (behind, unless asked to the front),
/// asks it for a window if it has none, and waits for one.
func openApp(_ command: [String: Any]) throws -> [String: Any] {
  guard let name = command["app"] as? String, !name.isEmpty else { throw Fail(message: "no app named") }
  let front = command["front"] as? Bool ?? false
  let was = runningApp(name)
  let hadWindow = was.map { frontWindow($0.processIdentifier) != nil } ?? false
  if was == nil || !hadWindow {
    let open = Process()
    open.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    open.arguments = (front ? [] : ["-g"]) + ["-a", was?.bundleURL?.path ?? name]
    open.standardOutput = FileHandle.nullDevice
    open.standardError = FileHandle.nullDevice
    try open.run()
    open.waitUntilExit()
    if open.terminationStatus != 0 { throw Fail(message: "there's no app called \(name) on this Mac; use its name as it shows in Applications") }
  }
  var app = was
  var window = hadWindow
  let until = Date(timeIntervalSinceNow: 15)
  while !window && Date() < until {
    if app == nil { app = runningApp(name) }
    if let a = app, frontWindow(a.processIdentifier) != nil { window = true; break }
    pause(0.25)
  }
  guard let a = app else { throw Fail(message: "\(name) didn't start within 15 seconds; try again") }
  if front { bringForward(a) }
  return ["started": was == nil, "window": window, "app": a.localizedName ?? name, "front": frontPid() == a.processIdentifier]
}

/// The whole screen: each display, and every window on the one asked for,
/// front to back, with the app it belongs to. Dialogs from the system,
/// the Dock and menu bar extras are in it too.
func screenMap(_ command: [String: Any]) throws -> [String: Any] {
  var count: UInt32 = 0
  CGGetActiveDisplayList(0, nil, &count)
  var ids = [CGDirectDisplayID](repeating: 0, count: Int(count))
  CGGetActiveDisplayList(count, &ids, &count)
  let n = (command["display"] as? NSNumber)?.intValue ?? 1
  guard n >= 1, n <= ids.count else { throw Fail(message: "there is no display \(n); this Mac has \(ids.count)") }
  let shown = CGDisplayBounds(ids[n - 1])
  let me = ProcessInfo.processInfo.processIdentifier
  var windows: [[String: Any]] = []
  let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  for w in list {
    guard let pid = w[kCGWindowOwnerPID as String] as? Int32, pid != me else { continue }
    let layer = w[kCGWindowLayer as String] as? Int ?? 0
    if layer < 0 || layer >= 1000 { continue }
    if let alpha = w[kCGWindowAlpha as String] as? Double, alpha < 0.05 { continue }
    let rect = boundsRect(w)
    if rect.width < 8 || rect.height < 8 || !rect.intersects(shown) { continue }
    let owner = w[kCGWindowOwnerName as String] as? String ?? "?"
    if SYSTEM_OVERLAYS.contains(owner) && rect.width * rect.height >= shown.width * shown.height * 0.9 { continue }
    windows.append(["app": owner, "title": w[kCGWindowName as String] as? String ?? "", "layer": layer,
                    "x": rect.minX, "y": rect.minY, "width": rect.width, "height": rect.height])
    if windows.count >= 60 { break }
  }
  let displays = ids.map { d -> [String: Any] in let b = CGDisplayBounds(d); return ["x": b.minX, "y": b.minY, "width": b.width, "height": b.height, "main": CGDisplayIsMain(d) != 0] }
  return ["display": n, "displays": displays, "x": shown.minX, "y": shown.minY, "width": shown.width, "height": shown.height,
          "windows": windows, "in_front": NSWorkspace.shared.frontmostApplication?.localizedName ?? ""]
}

/// A locked Mac shows the login window over everything and reports no
/// displays, so say that instead of "no window" or "no display".
func screenLocked() -> Bool {
  guard let session = CGSessionCopyCurrentDictionary() as? [String: Any] else { return false }
  return (session["CGSSessionScreenIsLocked"] as? Bool) ?? ((session["CGSSessionScreenIsLocked"] as? NSNumber)?.boolValue ?? false)
}

func handle(_ command: [String: Any]) throws -> [String: Any] {
  let action = command["do"] as? String ?? ""
  if action != "access" && action != "sign" && screenLocked() {
    throw Fail(message: "LOCKED: the Mac is locked, so nothing on it can be seen or used; ask the person to unlock it")
  }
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
    return try look(try target(command), command["front"] as? Bool ?? false, command)
  case "open":
    return try openApp(command)
  case "screen":
    return try screenMap(command)
  case "press":
    let app = try target(command)
    let hand = try handFor(app, command)
    let e = try element(app.processIdentifier, (command["element"] as? NSNumber)?.intValue ?? 0)
    var names: CFArray?
    AXUIElementCopyActionNames(e, &names)
    let actions = (names as? [String]) ?? []
    let button = command["button"] as? String ?? "left"
    let count = (command["clicks"] as? NSNumber)?.intValue ?? 1
    let middle = try? visibleMiddle(app.processIdentifier, e)
    if button == "left" && count == 1 && actions.contains(kAXPressAction) {
      if !hand.front, let p = middle { ghostTo(p); ghostTap() }
      if AXUIElementPerformAction(e, kAXPressAction as CFString) == .success { return ["how": "pressed"] }
    }
    if button == "right" && actions.contains(kAXShowMenuAction) {
      if !hand.front, let p = middle { ghostTo(p); ghostTap() }
      if AXUIElementPerformAction(e, kAXShowMenuAction as CFString) == .success { return ["how": "menu"] }
    }
    let p = try visibleMiddle(app.processIdentifier, e)
    try checkPoint(p, app, hand)
    click(hand, p, button, count)
    return ["how": "clicked", "x": p.x, "y": p.y, "front": hand.front]
  case "focus":
    let app = try target(command)
    let hand = try handFor(app, command)
    let e = try element(app.processIdentifier, (command["element"] as? NSNumber)?.intValue ?? 0)
    if !hand.front, let p = try? visibleMiddle(app.processIdentifier, e) { ghostTo(p) }
    if AXUIElementSetAttributeValue(e, kAXFocusedAttribute as CFString, kCFBooleanTrue) != .success {
      let p = try visibleMiddle(app.processIdentifier, e)
      try checkPoint(p, app, hand)
      click(hand, p, "left", 1)
    }
    return ["focused": true]
  case "click":
    let app = try target(command)
    let hand = try handFor(app, command)
    let p = try point(command)
    try checkPoint(p, app, hand)
    let button = command["button"] as? String ?? "left", count = (command["clicks"] as? NSNumber)?.intValue ?? 1
    if !hand.front {
      ghostTo(p)
      ghostTap()
      if let how = axClick(app.processIdentifier, p, button, count) { return ["clicked": true, "how": how, "front": false] }
    }
    click(hand, p, button, count)
    return ["clicked": true, "how": hand.front ? "clicked" : "sent", "front": hand.front]
  case "move":
    let app = try target(command)
    let hand = try handFor(app, command)
    let p = try point(command)
    try checkPoint(p, app, hand)
    if !hand.front { ghostTo(p) }
    hand.send(mouse(.mouseMoved, p))
    return ["moved": true, "front": hand.front]
  case "drag":
    let app = try target(command)
    let hand = try handFor(app, command)
    let from = try point(command), to = try point(command, "to_x", "to_y")
    try checkPoint(from, app, hand)
    if !hand.front { try checkPoint(to, app, hand) }
    drag(hand, from, to)
    return ["dragged": true, "front": hand.front]
  case "scroll":
    let app = try target(command)
    let hand = try handFor(app, command)
    let p = try point(command)
    try checkPoint(p, app, hand)
    scroll(hand, p, (command["dx"] as? NSNumber)?.intValue ?? 0, (command["dy"] as? NSNumber)?.intValue ?? 0)
    return ["scrolled": true, "front": hand.front]
  case "type":
    let app = try target(command)
    let hand = try handFor(app, command)
    let words = command["text"] as? String ?? ""
    if hand.front {
      if frontPid() != app.processIdentifier { throw Fail(message: "\(app.localizedName ?? "the app") didn't come to the front, so nothing was typed") }
      try typeText(hand, words)
      return ["typed": true, "how": "keys", "front": true]
    }
    if try axInsert(hand, words) { return ["typed": true, "how": "inserted", "front": false] }
    try typeText(hand, words)
    return ["typed": true, "how": "sent", "front": false]
  case "select":
    let app = try target(command)
    let hand = try handFor(app, command)
    if hand.front { bringForward(app) }
    guard let field = focusedElement(app.processIdentifier) else { throw Fail(message: "nothing has the focus in \(app.localizedName ?? "the app"); click the text first") }
    guard let value = attribute(field, kAXValueAttribute) as? String else { throw Fail(message: "the focused control has no text to select") }
    let words = command["text"] as? String ?? ""
    // The last time it appears: usually what was just typed.
    let found = (value as NSString).range(of: words, options: .backwards)
    if found.location == NSNotFound { throw Fail(message: "\"\(words.prefix(60))\" isn't in the focused text") }
    var range = CFRange(location: found.location, length: found.length)
    guard let set = AXValueCreate(.cfRange, &range), AXUIElementSetAttributeValue(field, kAXSelectedTextRangeAttribute as CFString, set) == .success else {
      throw Fail(message: "the app didn't let its text be selected that way; select it with a drag or shift+arrow keys in front")
    }
    return ["selected": true, "at": found.location, "length": found.length, "front": hand.front]
  case "key":
    let app = try target(command)
    let hand = try handFor(app, command)
    if hand.front && frontPid() != app.processIdentifier { throw Fail(message: "\(app.localizedName ?? "the app") didn't come to the front, so no keys were pressed") }
    let keys = command["keys"] as? String ?? ""
    do { return ["pressed": true, "how": try pressKeys(hand, keys), "front": hand.front] } catch is Dimmed {
      borrow(app)
      if frontPid() != app.processIdentifier { throw Fail(message: "\(app.localizedName ?? "the app") dims that shortcut while it is behind, and it didn't come to the front") }
      return ["pressed": true, "how": try pressKeys(Hand(pid: hand.pid, window: hand.window, front: true), keys), "front": true, "borrowed": true]
    }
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
      // A borrowed app goes back behind, and the pointer home.
      if let back = giveBack { giveBack = nil; back() }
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

/// How a helper is started, and what to say when it can't be.
export interface HandsLauncher { start(options: ScreenOptions): Promise<{ command: string; prefix: string[] }>; cannot: string }
const MAC_LAUNCHER: HandsLauncher = {
  start: (options) => swiftHelper(MAC_HANDS, "demesne-hands", options),
  cannot: "Demesne's hands couldn't start. Computer use needs the Swift command-line tools (xcode-select --install).",
};

/// The running helper: one command at a time, in order. The Mac's and
/// Windows' helpers speak the same JSON lines.
export class Hands {
  private child: ChildProcessWithoutNullStreams | null = null;
  private starting: Promise<ChildProcessWithoutNullStreams> | null = null;
  private waiting = new Map<number, (reply: HandsReply) => void>();
  private next = 1;
  private queue: Promise<unknown> = Promise.resolve();
  private stopped = new Set<(by: string) => void>();

  constructor(protected readonly options: ScreenOptions = {}, private readonly launcher: HandsLauncher = MAC_LAUNCHER) {}

  /// Esc or a click on the menu bar sign.
  onStop(listener: (by: string) => void) { this.stopped.add(listener); return () => { this.stopped.delete(listener); }; }

  private async start(): Promise<ChildProcessWithoutNullStreams> {
    if (this.child) return this.child;
    this.starting ??= (async () => {
      const helper = await this.launcher.start(this.options);
      const child = spawn(helper.command, helper.prefix, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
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
      if (child.exitCode !== null || child.killed) throw new Error(this.launcher.cannot);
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

/// The Mac's helper (Swift, compiled once).
export class MacHands extends Hands {
  constructor(options: ScreenOptions = {}) { super(options, MAC_LAUNCHER); }
}

type Picture = { png: Uint8Array; width: number; height: number; scale: number };

/// screencapture with the given arguments, then sips scales the picture to
/// the window's size in points (and further, down to `longest`, for a very
/// large window). `scale` is the picture's pixels per point.
async function capture(args: string[], bounds: HandsBounds, options: ScreenOptions & { longest?: number }): Promise<Picture> {
  const run = options.run ?? runCommand;
  const root = await mkdtemp(join(tmpdir(), "demesne-hands-"));
  try {
    const file = join(root, "picture.png");
    const shot = await run("/usr/sbin/screencapture", ["-x", ...args, "-t", "png", file], { signal: options.signal, timeoutMs: 30_000 });
    if (shot.code !== 0 || !existsSync(file)) throw new Error(`Couldn't picture the screen. Allow Demesne under System Settings › Privacy & Security › Screen & System Audio Recording, then try again.`);
    const width = Math.max(1, Math.round(bounds.width)), height = Math.max(1, Math.round(bounds.height));
    const longest = options.longest ?? 1568;
    const scale = Math.min(1, longest / Math.max(width, height));
    const outWidth = Math.max(1, Math.round(width * scale)), outHeight = Math.max(1, Math.round(height * scale));
    await run("/usr/bin/sips", ["-z", String(outHeight), String(outWidth), file], { signal: options.signal, timeoutMs: 30_000 });
    return { png: await readFile(file), width: outWidth, height: outHeight, scale: outWidth / width };
  } finally { await rm(root, { recursive: true, force: true }); }
}

/// A picture of part of the screen, whatever is on top there.
export function regionPicture(bounds: HandsBounds, options: ScreenOptions & { longest?: number } = {}): Promise<Picture> {
  const x = Math.round(bounds.x), y = Math.round(bounds.y), width = Math.max(1, Math.round(bounds.width)), height = Math.max(1, Math.round(bounds.height));
  return capture([`-R${x},${y},${width},${height}`], bounds, options);
}

/// A picture of one window by its number, even behind other windows, with
/// no shadow: what Demesne sees while it works in the background.
export function windowPicture(window: number, bounds: HandsBounds, options: ScreenOptions & { longest?: number } = {}): Promise<Picture> {
  return capture(["-o", `-l${Math.round(window)}`], bounds, options);
}

/// The whole of one display (1 is the main one), as the person sees it,
/// minus Demesne's own edge light and pointer.
export function displayPicture(display: number, bounds: HandsBounds, options: ScreenOptions & { longest?: number } = {}): Promise<Picture> {
  return capture([`-D${Math.max(1, Math.round(display))}`], bounds, options);
}
