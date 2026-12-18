import AppKit
import Foundation

// Na Terenu icon set.
//
// PLACEHOLDER (task 03; the app's icons from task 05): the letters "NT" on a pitch-green
// tile -- "Na Terenu" spelt out on the splash, the one slot wide enough for it. For the
// owner's real mark, change BRAND and textMark() below and run this again (or replace the
// PNGs in src/naTerenuApp/assets/), then `npx expo prebuild`. The house drawing ported from
// weAndMe (houseLockup / houseWide) is kept for reference and no longer used.
//
// Every mark is positioned by its INK, never by NSAttributedString.size(). The
// typographic box carries left side bearing, the descender of "y" and the trailing
// kern, so centring on it puts the logotype visibly right of centre and low --
// which is exactly what the first cut of this file did. Each mark is therefore
// drawn to a scratch canvas, its non-transparent bounds are measured, and that
// crop is what gets centred and scaled.

let BRAND     = NSColor(srgbRed: 0x1F/255.0, green: 0x8A/255.0, blue: 0x4C/255.0, alpha: 1)
let BRAND_TOP = NSColor(srgbRed: 0x2A/255.0, green: 0x9D/255.0, blue: 0x5A/255.0, alpha: 1)
let BRAND_BOT = NSColor(srgbRed: 0x17/255.0, green: 0x70/255.0, blue: 0x3D/255.0, alpha: 1)
let PALE      = NSColor(srgbRed: 0xD6/255.0, green: 0xF0/255.0, blue: 0xDF/255.0, alpha: 1)

let SCRATCH: CGFloat = 2048     // all marks are drawn big, then scaled down once

let IN_HOUSE    = "NT"          // (the old house's slots, kept so its code still compiles)
let UNDER_HOUSE = ""
let BESIDE_HOUSE = "Na Terenu"

/// The placeholder mark: `text` in the brand type, drawn big on the scratch canvas;
/// centredMark() measures its ink and scales it into each slot.
func textMark(_ text: String, _ color: NSColor) -> () -> Void {
    return {
        draw(text, attrs(SCRATCH * 0.42, color), at: NSPoint(x: SCRATCH * 0.05, y: SCRATCH * 0.3))
    }
}

func brandFont(_ size: CGFloat) -> NSFont {
    // SF Rounded: friendly, and readable at 16 px.
    let base = NSFont.systemFont(ofSize: size, weight: .bold)
    if let d = base.fontDescriptor.withDesign(.rounded), let f = NSFont(descriptor: d, size: size) {
        return f
    }
    return base
}

func attrs(_ size: CGFloat, _ color: NSColor) -> [NSAttributedString.Key: Any] {
    // Negative tracking pulls a word together into one mark rather than two words.
    [.font: brandFont(size), .foregroundColor: color, .kern: -size * 0.035]
}

func draw(_ s: String, _ a: [NSAttributedString.Key: Any], at p: NSPoint) {
    NSAttributedString(string: s, attributes: a).draw(at: p)
}

func newRep(_ w: Int, _ h: Int) -> NSBitmapImageRep {
    let r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h,
                             bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                             isPlanar: false, colorSpaceName: .deviceRGB,
                             bytesPerRow: 0, bitsPerPixel: 0)!
    r.size = NSSize(width: w, height: h)
    return r
}

func into(_ rep: NSBitmapImageRep, _ body: () -> Void) {
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = ctx
    ctx.imageInterpolation = .high
    body()
    NSGraphicsContext.current?.flushGraphics()
    NSGraphicsContext.restoreGraphicsState()
}

// Bounds of everything that is not fully transparent, in the rep's own (bottom-left
// origin) coordinates.
func inkBounds(_ rep: NSBitmapImageRep) -> NSRect {
    let w = rep.pixelsWide, h = rep.pixelsHigh
    let data = rep.bitmapData!, row = rep.bytesPerRow
    var minX = w, minY = h, maxX = -1, maxY = -1
    for y in 0..<h {
        for x in 0..<w where data[y * row + x * 4 + 3] > 8 {
            if x < minX { minX = x }
            if x > maxX { maxX = x }
            if y < minY { minY = y }
            if y > maxY { maxY = y }
        }
    }
    guard maxX >= 0 else { return .zero }
    // Rows run top-down in the buffer; flip to the drawing coordinate space.
    return NSRect(x: CGFloat(minX), y: CGFloat(h - 1 - maxY),
                  width: CGFloat(maxX - minX + 1), height: CGFloat(maxY - minY + 1))
}

/// Draw `body` on a scratch canvas, then centre its ink on a `size` canvas, scaled
/// so the ink fills `fraction` of the canvas on its tightest axis.
func centredMark(_ size: CGFloat, fraction: CGFloat, _ body: @escaping () -> Void) -> NSBitmapImageRep {
    let scratch = newRep(Int(SCRATCH), Int(SCRATCH))
    into(scratch) { body() }
    let ink = inkBounds(scratch)
    let out = newRep(Int(size), Int(size))
    let scale = min(size * fraction / ink.width, size * fraction / ink.height)
    let dest = NSRect(x: (size - ink.width * scale) / 2, y: (size - ink.height * scale) / 2,
                      width: ink.width * scale, height: ink.height * scale)
    into(out) {
        scratch.draw(in: dest, from: ink, operation: .sourceOver, fraction: 1,
                     respectFlipped: false, hints: [.interpolation: NSImageInterpolation.high])
    }
    return out
}

func save(_ rep: NSBitmapImageRep, _ path: String, background: NSColor?) {
    var out = rep
    if let bg = background {
        // The App Store rejects an icon carrying an alpha channel. Compositing has
        // to happen in a 32-bit context (CoreGraphics cannot back a 24-bit one at
        // all), so the alpha is dropped afterwards by copying RGB into a rep that
        // simply has no fourth sample.
        let w = rep.pixelsWide, h = rep.pixelsHigh
        let comp = newRep(w, h)
        into(comp) {
            if bg == BRAND {
                NSGradient(starting: BRAND_TOP, ending: BRAND_BOT)!
                    .draw(in: NSRect(x: 0, y: 0, width: w, height: h), angle: -90)
            } else {
                bg.setFill()
                NSBezierPath(rect: NSRect(x: 0, y: 0, width: w, height: h)).fill()
            }
            // .sourceOver explicitly: NSImageRep.draw(in:) composites with the
            // context's operation, which is .copy on a fresh context -- that
            // replaces the background with the mark's own transparency and the
            // whole tile comes out black.
            rep.draw(in: NSRect(x: 0, y: 0, width: w, height: h),
                     from: NSRect(x: 0, y: 0, width: w, height: h),
                     operation: .sourceOver, fraction: 1,
                     respectFlipped: false, hints: nil)
        }
        let flat = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h,
                                    bitsPerSample: 8, samplesPerPixel: 3, hasAlpha: false,
                                    isPlanar: false, colorSpaceName: .deviceRGB,
                                    bytesPerRow: w * 3, bitsPerPixel: 24)!
        flat.size = NSSize(width: w, height: h)
        let src = comp.bitmapData!, dst = flat.bitmapData!
        let srcRow = comp.bytesPerRow
        for y in 0..<h {
            for x in 0..<w {
                let s = y * srcRow + x * 4, d = y * w * 3 + x * 3
                dst[d] = src[s]; dst[d + 1] = src[s + 1]; dst[d + 2] = src[s + 2]
            }
        }
        out = flat
    }
    guard let data = out.representation(using: .png, properties: [:]) else {
        FileHandle.standardError.write("PNG encode failed for \(path)\n".data(using: .utf8)!)
        exit(1)
    }
    try! data.write(to: URL(fileURLWithPath: path))
    print("wrote \((path as NSString).lastPathComponent)  \(out.pixelsWide)x\(out.pixelsHigh) alpha=\(out.hasAlpha)")
}

// Draw `s` on its own scratch canvas and return it with its ink bounds.
func inkOf(_ s: String, _ a: [NSAttributedString.Key: Any]) -> (NSBitmapImageRep, NSRect) {
    let r = newRep(Int(SCRATCH), Int(SCRATCH))
    into(r) { draw(s, a, at: NSPoint(x: 200, y: 400)) }
    return (r, inkBounds(r))
}

// Fit a measured glyph run into `box`, centred on its ink.
func placeInk(_ g: (NSBitmapImageRep, NSRect), in box: NSRect, op: NSCompositingOperation = .sourceOver) {
    let (rep, ink) = g
    let k = min(box.width / ink.width, box.height / ink.height)
    let w = ink.width * k, h = ink.height * k
    rep.draw(in: NSRect(x: box.midX - w / 2, y: box.midY - h / 2, width: w, height: h),
             from: ink, operation: op, fraction: 1, respectFlipped: false,
             hints: [.interpolation: NSImageInterpolation.high])
}

// The house: walls, an overhanging roof and a chimney, every outer corner rounded
// (fill + a fat round-joined stroke of the same colour). IN_HOUSE sits in the walls;
// `inner: nil` leaves the house plain, `knockout` cuts it out of the house instead
// of painting it -- the notification icon has to be a single-colour silhouette.
// `under` hangs UNDER_HOUSE below the house, for the square slots.
func houseLockup(house: NSColor, inner: NSColor?, under: NSColor?, knockout: Bool = false) -> () -> Void {
    return {
        let cx = SCRATCH / 2, half: CGFloat = 520, eave: CGFloat = 110
        let bodyH: CGFloat = 600, roofH: CGFloat = 470
        let lifeH: CGFloat = under == nil ? 0 : 380
        let gap: CGFloat = under == nil ? 0 : 110
        let yb = (SCRATCH - (bodyH + roofH + gap + lifeH)) / 2 + lifeH + gap
        let top = yb + bodyH

        house.setFill(); house.setStroke()
        NSBezierPath(roundedRect: NSRect(x: cx + 250, y: top, width: 150, height: roofH * 0.86),
                     xRadius: 30, yRadius: 30).fill()
        let p = NSBezierPath()
        p.move(to: NSPoint(x: cx - half, y: yb))
        p.line(to: NSPoint(x: cx + half, y: yb))
        p.line(to: NSPoint(x: cx + half, y: top))
        p.line(to: NSPoint(x: cx + half + eave, y: top))
        p.line(to: NSPoint(x: cx, y: top + roofH))
        p.line(to: NSPoint(x: cx - half - eave, y: top))
        p.line(to: NSPoint(x: cx - half, y: top))
        p.close()
        p.lineJoinStyle = .round
        p.lineWidth = 90
        p.fill(); p.stroke()

        if let inner = inner {
            placeInk(inkOf(IN_HOUSE, attrs(520, knockout ? .black : inner)),
                     in: NSRect(x: cx - half * 0.70, y: yb + bodyH * 0.14, width: half * 1.40, height: bodyH * 0.80),
                     op: knockout ? .destinationOut : .sourceOver)
        }
        if let under = under {
            placeInk(inkOf(UNDER_HOUSE, attrs(520, under)),
                     in: NSRect(x: cx - 700, y: yb - gap - lifeH, width: 1400, height: lifeH))
        }
    }
}

// The wide lockup for the splash: a brand-blue house with a white IN_HOUSE, and
// BESIDE_HOUSE standing on the house's floor line next to it.
func houseWide() -> () -> Void {
    return {
        let house = newRep(Int(SCRATCH), Int(SCRATCH))
        into(house) { houseLockup(house: BRAND, inner: .white, under: nil)() }
        let hInk = inkBounds(house)
        let life = inkOf(BESIDE_HOUSE, attrs(520, BRAND))
        let lifeH = hInk.height * 0.42
        let lifeW = life.1.width * lifeH / life.1.height
        // Negative: "AndMe" tucks in under the eave, so the gap is measured from the
        // wall and the name reads as one word rather than "We AndMe".
        let gap = -hInk.width * 0.06
        let k: CGFloat = 0.55
        let x0 = (SCRATCH - (hInk.width + gap + lifeW) * k) / 2
        let y0 = (SCRATCH - hInk.height * k) / 2
        house.draw(in: NSRect(x: x0, y: y0, width: hInk.width * k, height: hInk.height * k),
                   from: hInk, operation: .sourceOver, fraction: 1, respectFlipped: false, hints: nil)
        placeInk(life, in: NSRect(x: x0 + (hInk.width + gap) * k, y: y0, width: lifeW * k, height: lifeH * k))
    }
}

let dir = CommandLine.arguments[1]

// ---- icon.png : full-bleed brand tile, no alpha. iOS rounds the corners itself, so
// the artwork is square and the mark keeps a wide margin to survive the mask.
save(centredMark(1024, fraction: 0.62, textMark("NT", .white)),
     "\(dir)/icon.png", background: BRAND)

// ---- adaptive-icon.png : Android foreground only. Any launcher may mask the outer
// third to a circle, squircle or teardrop, so the mark stays well inside the safe
// zone and the tile colour moves to adaptiveIcon.backgroundColor in app.json.
save(centredMark(1024, fraction: 0.46, textMark("NT", .white)),
     "\(dir)/adaptive-icon.png", background: nil)

// ---- splash.png : drawn on white (splash.backgroundColor) with resizeMode contain,
// which is the one slot with room for the wide lockup.
save(centredMark(1024, fraction: 0.80, textMark("Na Terenu", BRAND)), "\(dir)/splash.png", background: nil)

// ---- favicon.png : a browser tab reads this at 16px, where "&Me" is a smudge.
// The house with "We" only.
save(centredMark(64, fraction: 0.80, textMark("NT", .white)),
     "\(dir)/favicon.png", background: BRAND)

// ---- notification-icon.png : Android flattens every non-transparent pixel to a
// single colour and throws the artwork's own colours away, so this has to be a
// silhouette on transparent -- "We" is cut out of the house, not painted on it.
save(centredMark(96, fraction: 0.80, textMark("NT", .white)),
     "\(dir)/notification-icon.png", background: nil)

// ---- fav-<n>.png : the sizes a browser asks for, assembled into favicon.ico by
// the shell wrapper.
let favMark = newRep(Int(SCRATCH), Int(SCRATCH))
into(favMark) { textMark("NT", .white)() }
let favInk = inkBounds(favMark)

// A favicon is displayed square with no OS rounding, so the tile is drawn here.
// Below 32px the corner radius is rounded away to nothing anyway; keep it small.
for size in [16, 32, 48, 64, 128, 256] {
    let s = CGFloat(size)
    let out = newRep(size, size)
    into(out) {
        let r = NSRect(x: 0, y: 0, width: s, height: s)
        let path = NSBezierPath(roundedRect: r, xRadius: s * 0.18, yRadius: s * 0.18)
        path.addClip()
        NSGradient(starting: BRAND_TOP, ending: BRAND_BOT)!.draw(in: r, angle: -90)
        let frac: CGFloat = size <= 16 ? 0.86 : 0.78
        let scale = min(s * frac / favInk.width, s * frac / favInk.height)
        let dest = NSRect(x: (s - favInk.width * scale) / 2, y: (s - favInk.height * scale) / 2,
                          width: favInk.width * scale, height: favInk.height * scale)
        favMark.draw(in: dest, from: favInk, operation: .sourceOver, fraction: 1,
                   respectFlipped: false, hints: [.interpolation: NSImageInterpolation.high])
    }
    try! out.representation(using: .png, properties: [:])!
        .write(to: URL(fileURLWithPath: "\(dir)/fav-\(size).png"))
    print("wrote fav-\(size).png  \(size)x\(size)")
}
