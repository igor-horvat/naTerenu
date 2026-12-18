import { deflateSync } from 'zlib';

/**
 * bwip-js's package maps its Node build under the "node" export condition only, which this project's TypeScript
 * resolution does not take: its one call is typed here, and Node's require picks dist/bwip-js-node.js.
 */
interface BwipRawSymbol { pixs: number[]; pixx: number }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bwipjs = require('bwip-js') as { raw: (opts: Record<string, unknown>) => BwipRawSymbol[] };

/**
 * PDF417 for the HUB-3A slip's barcode (iZgrada's task 13; here task 13 too), as HUB's specification wants it -- "UPUTA o upotrebi PDF417 2D bar koda
 * na papirnatim nalozima za plaćanje u domaćem platnom prometu (obrazac HUB3A), Prilog A: Format zapisa 2D barkoda prema
 * HUB-3 standardu", verzija 6, rujan 2022. (Hrvatska udruga banaka; api/CLAUDE.md "HUB-3A slips"):
 *   1. širina osnovnog elementa 0,254 mm (10 mil)      HUB3_MODULE_MM
 *   2. omjer visine i širine osnovnog elementa 3 : 1     HUB3_ROW_MODULES (each row is 3 modules tall)
 *   3. razina ispravljanja pogreške 4                    eclevel 4, FIXED (BWIPP would raise it to fill the matrix)
 *   4. 9 podatkovnih stupaca                             columns 9
 *   5. kodiranje podataka je binarno                     BYTE COMPACTION: we hand BWIPP the codewords (pdf417ByteCodewords)
 *   6. / 7. no Compact (truncated) and no Macro PDF417
 * and at most 58 x 26 mm with the quiet zones (2 modules each side). bwip-js (MIT; BWIPP inside) makes the matrix; we
 * draw it ourselves -- as vector rectangles in a PDF (crisp at any printer resolution) and as an SVG path for the apps
 * and the site. jest checks that this produces HUB's own sample barcode MODULE FOR MODULE (slips/hub3.spec.ts).
 */

export const HUB3_MODULE_MM = 0.254;
export const HUB3_ROW_MODULES = 3;
export const HUB3_QUIET_MODULES = 2;
export const HUB3_COLUMNS = 9;
export const HUB3_ECLEVEL = 4;
export const HUB3_MAX_WIDTH_MM = 58;
export const HUB3_MAX_HEIGHT_MM = 26;

/** The symbol: `rows` rows of `cols` modules (1 = dark), row 0 at the top; each row is HUB3_ROW_MODULES modules tall. */
export interface Pdf417Matrix {
    rows: number;
    cols: number;
    bits: Uint8Array;
}

/**
 * PDF417 byte compaction (ISO/IEC 15438 5.4.3): latch 924 when the length is a multiple of 6, else 901; every 6 bytes
 * become 5 base-900 codewords, the rest (901 only) one codeword per byte.
 */
export function pdf417ByteCodewords(bytes: Uint8Array): number[] {
    const cws = [bytes.length % 6 === 0 ? 924 : 901];
    let i = 0;
    for (; i + 6 <= bytes.length; i += 6) {
        // 48 bits: exact in a double (< 2^53).
        let v = 0;
        for (let j = 0; j < 6; j++) v = v * 256 + bytes[i + j];
        const group: number[] = [];
        for (let k = 0; k < 5; k++) {
            group.unshift(v % 900);
            v = Math.floor(v / 900);
        }
        cws.push(...group);
    }
    for (; i < bytes.length; i++) cws.push(bytes[i]);
    return cws;
}

/** The HUB-3 PDF417 matrix of these bytes (the HUB3 payload in UTF-8). */
export function pdf417Matrix(bytes: Uint8Array, columns = HUB3_COLUMNS, eclevel = HUB3_ECLEVEL): Pdf417Matrix {
    const text = pdf417ByteCodewords(bytes).map((c) => `^${String(c).padStart(3, '0')}`).join('');
    const out = bwipjs.raw({ bcid: 'pdf417', text, raw: true, columns, eclevel, fixedeclevel: true, rowmult: HUB3_ROW_MODULES });
    const sym = out[0];
    const cols = sym.pixx;
    const rows = Math.round(sym.pixs.length / cols);
    return { rows, cols, bits: Uint8Array.from(sym.pixs) };
}

/** Width and height of the symbol WITH its quiet zones, in mm, at HUB's module size. */
export function pdf417SizeMm(m: Pdf417Matrix): { width: number; height: number } {
    return {
        width: (m.cols + 2 * HUB3_QUIET_MODULES) * HUB3_MODULE_MM,
        height: (m.rows * HUB3_ROW_MODULES + 2 * HUB3_QUIET_MODULES) * HUB3_MODULE_MM,
    };
}

/** The dark runs of each row: [row, startCol, length]. */
export function pdf417Runs(m: Pdf417Matrix): Array<[number, number, number]> {
    const runs: Array<[number, number, number]> = [];
    for (let r = 0; r < m.rows; r++) {
        let c = 0;
        while (c < m.cols) {
            if (m.bits[r * m.cols + c] !== 1) { c++; continue; }
            const start = c;
            while (c < m.cols && m.bits[r * m.cols + c] === 1) c++;
            runs.push([r, start, c - start]);
        }
    }
    return runs;
}

/**
 * The symbol as ONE SVG path in module units (a row HUB3_ROW_MODULES tall), without the quiet zone: draw it in a viewBox
 * of `-2 -2 (cols + 4) (rows * 3 + 4)` (the apps' and the site's PDF417 view; black on white). Each dark run is a
 * rectangle "M x y h w v 3 h -w z".
 */
export function pdf417SvgPath(m: Pdf417Matrix): string {
    return pdf417Runs(m).map(([r, c, n]) => `M${c} ${r * HUB3_ROW_MODULES}h${n}v${HUB3_ROW_MODULES}h-${n}z`).join('');
}

// ---- the symbol as a PNG (task 13: "Share" of the slip's image, PLAN §4.4 step 5) ----------------------------------------

const CRC_TABLE: Uint32Array = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(buf: Buffer): number {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td), 0);
    return Buffer.concat([len, td, crc]);
}

/**
 * The symbol as a PNG: black on white, 1-bit greyscale, `scale` pixels a module (a row HUB3_ROW_MODULES modules tall),
 * with a quiet zone of `quiet` modules all round (HUB's minimum is 2; a picture shared to a banking app is cropped and
 * scaled by whoever reads it, so 4 by default). Exact pixels, no anti-aliasing: what a scanner reads.
 */
export function pdf417Png(m: Pdf417Matrix, scale = 4, quiet = 4): Buffer {
    const s = Math.max(1, Math.floor(scale));
    const q = Math.max(0, Math.floor(quiet));
    const width = (m.cols + 2 * q) * s;
    const height = (m.rows * HUB3_ROW_MODULES + 2 * q) * s;
    const rowBytes = Math.ceil(width / 8);
    const raw = Buffer.alloc((rowBytes + 1) * height, 0);
    for (let y = 0; y < height; y++) {
        const off = y * (rowBytes + 1);
        raw[off] = 0; // filter: none
        const r = Math.floor(y / s) - q;
        const symbolRow = r >= 0 && r < m.rows * HUB3_ROW_MODULES ? Math.floor(r / HUB3_ROW_MODULES) : -1;
        for (let x = 0; x < width; x++) {
            const c = Math.floor(x / s) - q;
            const dark = symbolRow >= 0 && c >= 0 && c < m.cols && m.bits[symbolRow * m.cols + c] === 1;
            // 1-bit greyscale: 1 = white
            if (!dark) raw[off + 1 + (x >> 3)] |= 0x80 >> (x & 7);
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 1; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk('IHDR', ihdr),
        pngChunk('IDAT', deflateSync(raw)),
        pngChunk('IEND', Buffer.alloc(0)),
    ]);
}
