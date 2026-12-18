// decodeSlipPdf.swift -- READ THE PDF417 BARCODES OF A SLIP PDF THE WAY A PHONE DOES (task 13; PLAN §4.4, §5.5).
//
// Every page of the PDF is RASTERISED by macOS's own PDF renderer (PDFKit / Core Graphics, as a printer or a screen
// would draw it) at a resolution of your choice, and Apple's Vision framework -- the barcode reader iPhones use -- looks
// for PDF417 symbols on it. A decoder that shares no code with ours (jest uses zxing on the PDF's vector rectangles;
// this one sees only pixels). For each symbol it prints one JSON line: { "page": n, "payload": "<the bytes as UTF-8>",
// "fields": [the 14 HUB3 fields] }.
//
//   swift bin/decodeSlipPdf.swift <file.pdf> [dpi=300]
//
// macOS only (PDFKit, Vision, AppKit). Exit 1 when a page holds no symbol, 2 on a file it cannot read.
import Foundation
import PDFKit
import Vision
import AppKit

let args = CommandLine.arguments
guard args.count >= 2 else {
    FileHandle.standardError.write("usage: swift decodeSlipPdf.swift <file.pdf> [dpi]\n".data(using: .utf8)!)
    exit(2)
}
let dpi = args.count >= 3 ? (Double(args[2]) ?? 300) : 300
guard let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else {
    FileHandle.standardError.write("cannot open \(args[1])\n".data(using: .utf8)!)
    exit(2)
}

func render(_ page: PDFPage, dpi: Double) -> CGImage? {
    let box = page.bounds(for: .mediaBox)
    let scale = dpi / 72.0
    let w = Int(box.width * scale), h = Int(box.height * scale)
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                              space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return nil }
    ctx.setFillColor(gray: 1, alpha: 1)
    ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    ctx.scaleBy(x: scale, y: scale)
    page.draw(with: .mediaBox, to: ctx)
    return ctx.makeImage()
}

var missing = false
for i in 0..<doc.pageCount {
    guard let page = doc.page(at: i), let img = render(page, dpi: dpi) else { missing = true; continue }
    let req = VNDetectBarcodesRequest()
    req.symbologies = [.pdf417]
    let handler = VNImageRequestHandler(cgImage: img, options: [:])
    try? handler.perform([req])
    let found = (req.results ?? [])
    if found.isEmpty { missing = true }
    for obs in found {
        // The raw bytes when the OS gives them (HUB3 is UTF-8 in byte compaction); else the string Vision made of them.
        var text = obs.payloadStringValue ?? ""
        if #available(macOS 14.0, *), let data = obs.payloadData, let s = String(data: data, encoding: .utf8) { text = s }
        else if let latin = text.data(using: .isoLatin1), let s = String(data: latin, encoding: .utf8) { text = s }
        var fields = text.components(separatedBy: "\n")
        if fields.last == "" { fields.removeLast() }
        let out: [String: Any] = ["page": i + 1, "payload": text, "fields": fields]
        if let json = try? JSONSerialization.data(withJSONObject: out, options: [.sortedKeys]), let line = String(data: json, encoding: .utf8) {
            print(line)
        }
    }
}
exit(missing ? 1 : 0)
