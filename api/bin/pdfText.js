#!/usr/bin/env node
/**
 * The text of a PDF we drew (pdfkit + Noto Sans), one text run per line: `node bin/pdfText.js <file.pdf>`.
 * FOR THE END-TO-END RUNS (bin/e2eTask22.sh: a cash document says "ISPLATNICA", its number, "NACRT", č ć đ š ž). pdfkit writes
 * text as glyph ids of a subset font with a ToUnicode map: the content stream's font switches (`/F1 12 Tf`) are followed to the
 * page's font resources, the font object and its ToUnicode stream -- every run is read with its own font's map.
 */
const zlib = require('zlib');
const fs = require('fs');

const buf = fs.readFileSync(process.argv[2]);
const raw = buf.toString('latin1');
// every object: its dictionary and, for a stream, the (inflated) data
const objs = new Map();
const objRe = /(\d+) 0 obj\b/g;
let m;
while ((m = objRe.exec(raw))) {
    const start = m.index + m[0].length;
    const end = raw.indexOf('endobj', start);
    const body = raw.slice(start, end);
    const si = body.search(/stream\r?\n/);
    let dict = body; let data = null;
    if (si >= 0) {
        dict = body.slice(0, si);
        const ds = start + si + body.slice(si).match(/stream\r?\n/)[0].length;
        const de = raw.indexOf('endstream', ds);
        const bytes = buf.subarray(ds, de);
        try { data = /FlateDecode/.test(dict) ? zlib.inflateSync(bytes).toString('latin1') : bytes.toString('latin1'); } catch { data = ''; }
    }
    objs.set(Number(m[1]), { dict, data });
}
const hexes = (line) => (line.match(/<[0-9a-fA-F]+>/g) ?? []).map((h) => h.slice(1, -1));
// a ToUnicode value: one or more UTF-16 code units, "<0066 0069>" for the "fi" ligature (task 23: a book's "neprofitnom") --
// read as ONE entry of the array, or every glyph after it would shift by one
const unicodeOf = (hex) => String.fromCharCode(...(hex.replace(/\s+/g, '').match(/.{4}/g) ?? []).map((u) => parseInt(u, 16)));
const cmap = (s) => {
    const map = new Map();
    for (const line of (s ?? '').split(/\r?\n/)) {
        const h = hexes(line);
        if (h.length < 2) continue;
        const from = parseInt(h[0], 16);
        if (line.includes('[')) {
            const values = (line.slice(line.indexOf('[')).match(/<[0-9a-fA-F\s]+>/g) ?? []).map((x) => x.slice(1, -1));
            values.forEach((u, k) => map.set(from + k, unicodeOf(u)));
        }
        else if (h.length >= 3) {
            const to = parseInt(h[1], 16); const u = parseInt(h[2], 16);
            for (let g = from; g <= to && g - from < 4096; g++) map.set(g, String.fromCodePoint(u + g - from));
        } else map.set(from, String.fromCodePoint(parseInt(h[1], 16)));
    }
    return map;
};
// the font resources: /F1 5 0 R -> the font object's ToUnicode map
const fonts = new Map();
for (const { dict } of objs.values()) {
    const fr = /\/Font\s*<<([^>]*)>>/.exec(dict);
    if (!fr) continue;
    for (const f of fr[1].matchAll(/\/(\w+)\s+(\d+) 0 R/g)) {
        const font = objs.get(Number(f[2]));
        const tu = font && /\/ToUnicode (\d+) 0 R/.exec(font.dict);
        if (tu) fonts.set(f[1], cmap(objs.get(Number(tu[1]))?.data));
    }
}
const out = [];
for (const { data } of objs.values()) {
    if (!data || !data.includes(' TJ')) continue;
    let current = null;
    for (const line of data.split(/\r?\n/)) {
        const tf = /\/(\w+) [\d.]+ Tf/.exec(line);
        if (tf) current = fonts.get(tf[1]) ?? null;
        if (!line.endsWith('TJ') || !current) continue;
        const glyphs = hexes(line).join('').match(/.{4}/g) ?? [];
        out.push(glyphs.map((g) => current.get(parseInt(g, 16)) ?? '?').join(''));
    }
}
console.log(out.join('\n'));
