import AppKit
import Foundation

// Na Terenu icon set.
//
// THE MARK IS ONE COURT OF FOUR SPORTS (2026-12-22, the owner's choice: Na Terenu is for every
// sport a club has, not only football; until then a placeholder, "NT" on a pitch-green tile,
// task 03). A court with rounded corners in four quarters, each its own surface and lines --
// football on grass, tennis on clay, basketball on parquet, a pool's lanes -- held together by
// the halfway line, the long axis, the frame and the centre circle in white (courtMark). The
// app icon and Android's adaptive icon put it on the brand tile (courtTile); the favicons are
// the court alone, and under 64 px only its surfaces, cross and circle; Android's one-colour
// notification icon its white lines alone; the splash the icon's tile with "Na Terenu" under it.
// Change the drawing below and run this again, then `npx expo prebuild`. The "NT" text mark
// (textMark) and the house drawing ported from weAndMe (houseLockup / houseWide) are kept for
// reference and no longer used.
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

// ---- The mark: one court, four sports -------------------------------------------------

func hex(_ h: UInt32, _ a: CGFloat = 1) -> NSColor {
    NSColor(srgbRed: CGFloat((h >> 16) & 0xFF) / 255, green: CGFloat((h >> 8) & 0xFF) / 255,
            blue: CGFloat(h & 0xFF) / 255, alpha: a)
}

let GRASS = hex(0x2FA862)   // football
let CLAY  = hex(0xC8653A)   // tennis
let WOOD  = hex(0xD9A066)   // basketball
let WOOD_KEY = hex(0xC4874D)
let WATER = hex(0x2B8FD6)   // the pool
let WATER_LANE = hex(0x1B5F9E)
let FLOAT_RED = hex(0xE5483B)

/// The mark in the square `r`: a court with rounded corners in four quarters, each its own
/// surface with its own lines, as if four courts met at the centre spot -- football on grass
/// (top left: the penalty area and the goal), tennis on clay (top right: half a court, the
/// net on the halfway line), basketball on parquet (bottom left: the key, the hoop, the
/// three-point line), a pool (bottom right: lanes and lane ropes). The halfway line, the long
/// axis, the frame and the centre circle in white hold them together. `detail` false keeps
/// the surfaces, the cross, the circle and the frame: under 64 px the rest is a smudge.
func courtMark(in r: NSRect, detail: Bool, shadow: Bool) {
    let a = r.width, h = a / 2
    let x0 = r.minX, y0 = r.minY, x1 = r.maxX, y1 = r.maxY, cx = r.midX, cy = r.midY
    let radius = a * 0.08
    let lw = detail ? a * 0.021 : a * 0.05
    let court = NSBezierPath(roundedRect: r, xRadius: radius, yRadius: radius)
    if shadow {
        NSGraphicsContext.saveGraphicsState()
        let sh = NSShadow()
        sh.shadowColor = NSColor(white: 0, alpha: 0.35); sh.shadowBlurRadius = a * 0.035
        sh.shadowOffset = NSSize(width: 0, height: -a * 0.014); sh.set()
        GRASS.setFill(); court.fill()
        NSGraphicsContext.restoreGraphicsState()
    }
    func fill(_ c: NSColor, _ rect: NSRect) { c.setFill(); NSBezierPath(rect: rect).fill() }
    func stroke(_ p: NSBezierPath, _ c: NSColor = .white, _ w: CGFloat = lw) {
        c.setStroke(); p.lineWidth = w; p.lineCapStyle = .round; p.lineJoinStyle = .round; p.stroke()
    }
    func path(_ pts: [(CGFloat, CGFloat)]) -> NSBezierPath {
        let p = NSBezierPath(); p.move(to: NSPoint(x: pts[0].0, y: pts[0].1))
        for q in pts.dropFirst() { p.line(to: NSPoint(x: q.0, y: q.1)) }
        return p
    }

    NSGraphicsContext.saveGraphicsState()
    court.addClip()
    // the four surfaces, with the grain each has: mown stripes, parquet boards, the water's light
    fill(GRASS, NSRect(x: x0, y: cy, width: h, height: h))
    for i in stride(from: 1, to: 6, by: 2) { fill(NSColor(white: 0, alpha: 0.07), NSRect(x: x0, y: cy + CGFloat(i) * h / 6, width: h, height: h / 6)) }
    fill(CLAY, NSRect(x: cx, y: cy, width: h, height: h))
    fill(WOOD, NSRect(x: x0, y: y0, width: h, height: h))
    for i in stride(from: 1, to: 9, by: 2) { fill(NSColor(white: 0, alpha: 0.05), NSRect(x: x0 + CGFloat(i) * h / 9, y: y0, width: h / 9, height: h)) }
    fill(WATER, NSRect(x: cx, y: y0, width: h, height: h))
    NSGradient(colors: [NSColor(white: 1, alpha: 0.18), NSColor(white: 1, alpha: 0)])!
        .draw(in: NSRect(x: cx, y: y0, width: h, height: h), relativeCenterPosition: NSPoint(x: -0.5, y: 0.5))

    if detail {
        // football: the penalty area, the goal area, the spot and the arc, the goal on the top edge
        let fx = x0 + h / 2, u = h * 0.66 / 40.32          // the penalty area is 40.32 m wide
        stroke(path([(fx - 20.16 * u, y1), (fx - 20.16 * u, y1 - 16.5 * u), (fx + 20.16 * u, y1 - 16.5 * u), (fx + 20.16 * u, y1)]))
        stroke(path([(fx - 9.16 * u, y1), (fx - 9.16 * u, y1 - 5.5 * u), (fx + 9.16 * u, y1 - 5.5 * u), (fx + 9.16 * u, y1)]))
        let spot = NSPoint(x: fx, y: y1 - 11 * u)
        NSColor.white.setFill()
        NSBezierPath(ovalIn: NSRect(x: spot.x - lw * 0.7, y: spot.y - lw * 0.7, width: lw * 1.4, height: lw * 1.4)).fill()
        let arc = NSBezierPath()
        arc.appendArc(withCenter: spot, radius: 9.15 * u, startAngle: 216.95, endAngle: 323.05)
        stroke(arc)

        // tennis: half a court from the net (the halfway line) to the baseline (the top edge)
        let tw = h / 10.97, tl = h / 11.885                  // doubles width, half length
        let s0 = cx + 1.37 * tw, s1 = x1 - 1.37 * tw, service = cy + 6.4 * tl
        // the net along the halfway line: its shadow on the clay, under the lines
        fill(NSColor(white: 0, alpha: 0.22), NSRect(x: cx, y: cy + lw * 0.5, width: h, height: lw * 0.9))
        stroke(path([(s0, cy), (s0, y1)])); stroke(path([(s1, cy), (s1, y1)]))
        stroke(path([(s0, service), (s1, service)]))
        stroke(path([(cx + h / 2, cy), (cx + h / 2, service)]))
        stroke(path([(cx + h / 2, y1), (cx + h / 2, y1 - 0.4 * tl)]))

        // basketball: the key (painted), the free-throw circle, the backboard and hoop, the three-point line
        let bx = x0 + h / 2, bu = h / 15                    // the court is 15 m wide
        let key = NSRect(x: bx - 2.45 * bu, y: y0, width: 4.9 * bu, height: 5.8 * bu)
        fill(WOOD_KEY, key)
        stroke(NSBezierPath(rect: key))
        let ft = NSBezierPath()
        ft.appendArc(withCenter: NSPoint(x: bx, y: y0 + 5.8 * bu), radius: 1.8 * bu, startAngle: 0, endAngle: 180)
        stroke(ft)
        let hoop = NSPoint(x: bx, y: y0 + 1.575 * bu)
        stroke(path([(bx - 0.9 * bu, y0 + 1.2 * bu), (bx + 0.9 * bu, y0 + 1.2 * bu)]))
        stroke(NSBezierPath(ovalIn: NSRect(x: hoop.x - 0.3 * bu, y: hoop.y - 0.3 * bu + 0.15 * bu, width: 0.6 * bu, height: 0.6 * bu)), hex(0xE8742C), lw * 0.8)
        let a3 = asin(6.6 / 6.75) * 180 / .pi
        let three = path([(bx - 6.6 * bu, y0), (bx - 6.6 * bu, hoop.y + (6.75 * 6.75 - 6.6 * 6.6).squareRoot() * bu)])
        three.appendArc(withCenter: hoop, radius: 6.75 * bu, startAngle: 90 + a3, endAngle: 90 - a3, clockwise: true)
        three.line(to: NSPoint(x: bx + 6.6 * bu, y: y0))
        stroke(three)

        // the pool: a dark line on the bottom of each lane with its T, lane ropes of red and white floats
        let lanes = 4, lane = h / CGFloat(lanes)
        for i in 0..<lanes {
            let y = y0 + (CGFloat(i) + 0.5) * lane, e0 = cx + h * 0.16, e1 = x1 - h * 0.16
            stroke(path([(e0, y), (e1, y)]), WATER_LANE, lw * 0.9)
            stroke(path([(e0, y - lane * 0.18), (e0, y + lane * 0.18)]), WATER_LANE, lw * 0.9)
            stroke(path([(e1, y - lane * 0.18), (e1, y + lane * 0.18)]), WATER_LANE, lw * 0.9)
        }
        for i in 1..<lanes {
            let y = y0 + CGFloat(i) * lane, d = lw * 1.25
            var x = cx + d * 0.6, n = 0
            while x < x1 {
                (n % 4 < 2 ? FLOAT_RED : NSColor.white).setFill()
                NSBezierPath(ovalIn: NSRect(x: x - d / 2, y: y - d / 2, width: d, height: d)).fill()
                x += d * 1.1; n += 1
            }
        }
    }
    // what holds them together: the halfway line and the long axis (inside the clip, so their ends
    // stop at the frame), the centre circle and spot, the frame
    let cross = path([(x0, cy), (x1, cy)]); cross.append(path([(cx, y0), (cx, y1)]))
    stroke(cross, .white, lw * 1.25)
    NSGraphicsContext.restoreGraphicsState()

    let cr = a * (detail ? 0.13 : 0.17)
    stroke(NSBezierPath(ovalIn: NSRect(x: cx - cr, y: cy - cr, width: 2 * cr, height: 2 * cr)), .white, lw * 1.25)
    if detail {
        NSColor.white.setFill()
        NSBezierPath(ovalIn: NSRect(x: cx - lw * 1.1, y: cy - lw * 1.1, width: lw * 2.2, height: lw * 2.2)).fill()
    }
    let inset = lw * 0.625
    stroke(NSBezierPath(roundedRect: r.insetBy(dx: inset, dy: inset), xRadius: radius - inset, yRadius: radius - inset), .white, lw * 1.25)
}

/// A square picture: the brand tile, the court on it `margin` from each edge. Opaque.
func courtTile(_ size: Int, margin: CGFloat) -> NSBitmapImageRep {
    let S = CGFloat(size * 2)                     // drawn at twice the size, scaled down once
    let big = newRep(size * 2, size * 2)
    into(big) {
        NSGradient(starting: BRAND_TOP, ending: BRAND_BOT)!.draw(in: NSRect(x: 0, y: 0, width: S, height: S), angle: -90)
        courtMark(in: NSRect(x: S * margin, y: S * margin, width: S * (1 - 2 * margin), height: S * (1 - 2 * margin)),
                  detail: true, shadow: true)
    }
    let out = newRep(size, size)
    into(out) { big.draw(in: NSRect(x: 0, y: 0, width: size, height: size)) }
    return out
}

/// A rounded tile (the splash's icon) clipped from `art`.
func tile(_ art: NSBitmapImageRep, in r: NSRect, radius: CGFloat) {
    NSGraphicsContext.saveGraphicsState()
    NSBezierPath(roundedRect: r, xRadius: radius, yRadius: radius).addClip()
    art.draw(in: r, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: false,
             hints: [.interpolation: NSImageInterpolation.high])
    NSGraphicsContext.restoreGraphicsState()
}

/// `text` in the brand type at the largest size that fits the scratch canvas, with its ink.
func wordInk(_ text: String, _ color: NSColor) -> (NSBitmapImageRep, NSRect) {
    var size: CGFloat = 600
    while NSAttributedString(string: text, attributes: attrs(size, color)).size().width > SCRATCH - 500 { size -= 20 }
    return inkOf(text, attrs(size, color))
}

let dir = CommandLine.arguments[1]

// ---- icon.png : full-bleed and opaque (the App Store rejects alpha). iOS rounds the corners
// itself; the court keeps clear of the mask on the brand tile.
let ICON_ART = courtTile(1024, margin: 0.12)
save(ICON_ART, "\(dir)/icon.png", background: BRAND)

// ---- adaptive-icon.png : Android's foreground, full-bleed. A launcher may show only the
// middle 66% of it, as a circle: the court sits inside that circle, the brand tile around it.
// (adaptiveIcon.backgroundColor shows only while it loads.)
save(courtTile(1024, margin: 0.265), "\(dir)/adaptive-icon.png", background: BRAND)

// ---- splash.png : on white (splash.backgroundColor), resizeMode contain, shown 100 dp wide:
// the icon's tile and "Na Terenu" under it. (Until 2026-12-22 the word ran off the scratch
// canvas and the splash read "Na Te".)
do {
    let S: CGFloat = 1024
    let side = S * 0.50, gap = S * 0.06, wordH = S * 0.105
    let word = wordInk(BESIDE_HOUSE, BRAND)
    let wordW = word.1.width * wordH / word.1.height
    let y0 = (S - (side + gap + wordH)) / 2
    let rep = newRep(Int(S), Int(S))
    into(rep) {
        let r = NSRect(x: (S - side) / 2, y: y0 + wordH + gap, width: side, height: side)
        NSGraphicsContext.saveGraphicsState()
        let sh = NSShadow()
        sh.shadowColor = NSColor(white: 0, alpha: 0.22); sh.shadowBlurRadius = S * 0.03
        sh.shadowOffset = NSSize(width: 0, height: -S * 0.012); sh.set()
        NSColor.white.setFill()
        NSBezierPath(roundedRect: r, xRadius: side * 0.2237, yRadius: side * 0.2237).fill()
        NSGraphicsContext.restoreGraphicsState()
        tile(ICON_ART, in: r, radius: side * 0.2237)
        placeInk(word, in: NSRect(x: (S - wordW) / 2, y: y0, width: wordW, height: wordH))
    }
    save(rep, "\(dir)/splash.png", background: nil)
}

// ---- notification-icon.png : Android flattens every non-transparent pixel to one colour,
// so this is the court's lines alone in white on transparent: the frame, the cross, the circle.
do {
    let S: CGFloat = 96 * 4
    let big = newRep(Int(S), Int(S))
    into(big) {
        let a = S * 0.80, r = NSRect(x: (S - a) / 2, y: (S - a) / 2, width: a, height: a), lw = a * 0.075
        NSColor.white.setStroke()
        let frame = NSBezierPath(roundedRect: r.insetBy(dx: lw / 2, dy: lw / 2), xRadius: a * 0.1, yRadius: a * 0.1)
        let cross = NSBezierPath()
        cross.move(to: NSPoint(x: r.minX, y: r.midY)); cross.line(to: NSPoint(x: r.maxX, y: r.midY))
        cross.move(to: NSPoint(x: r.midX, y: r.minY)); cross.line(to: NSPoint(x: r.midX, y: r.maxY))
        let c = NSBezierPath(ovalIn: NSRect(x: r.midX - a * 0.18, y: r.midY - a * 0.18, width: a * 0.36, height: a * 0.36))
        for p in [frame, cross, c] { p.lineWidth = lw; p.stroke() }
    }
    let out = newRep(96, 96)
    into(out) { big.draw(in: NSRect(x: 0, y: 0, width: 96, height: 96)) }
    save(out, "\(dir)/notification-icon.png", background: nil)
}

// ---- the favicons: the court itself, its rounded corners drawn here (a browser does not
// round them), no brand tile around it. Under 64 px the surfaces, the cross and the circle only.
func favicon(_ size: Int) -> NSBitmapImageRep {
    let S = CGFloat(size * 4)
    let big = newRep(size * 4, size * 4)
    into(big) { courtMark(in: NSRect(x: 0, y: 0, width: S, height: S), detail: size >= 64, shadow: false) }
    let out = newRep(size, size)
    into(out) { big.draw(in: NSRect(x: 0, y: 0, width: size, height: size)) }
    return out
}

// ---- favicon.png : the app's web build (app.json web.favicon).
save(favicon(64), "\(dir)/favicon.png", background: nil)

// ---- fav-<n>.png : the sizes a browser asks for, assembled into favicon.ico by the shell
// wrapper (the site and the console).
for size in [16, 32, 48, 64, 128, 256] {
    try! favicon(size).representation(using: .png, properties: [:])!
        .write(to: URL(fileURLWithPath: "\(dir)/fav-\(size).png"))
    print("wrote fav-\(size).png  \(size)x\(size)")
}
