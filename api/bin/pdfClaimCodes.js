#!/usr/bin/env node
/**
 * The claim codes printed in a letters PDF (task 10), in page order: `node bin/pdfClaimCodes.js <file.pdf>`.
 * FOR THE END-TO-END RUN ONLY (bin/e2eTask10.sh): the API keeps no readable code, so a test reads the letter as a
 * parent does. pdfkit writes text as glyph ids of a subset font with a ToUnicode map: every map is tried on every
 * text run, and what reads as XXXXX-XXXXX in the code's alphabet is a code.
 */
const zlib = require('zlib');
const fs = require('fs');

const buf = fs.readFileSync(process.argv[2]);
const raw = buf.toString('latin1');
const streams = [];
const re = /stream\r?\n/g;
let m;
while ((m = re.exec(raw))) {
    const s = m.index + m[0].length;
    const e = raw.indexOf('endstream', s);
    try { streams.push(zlib.inflateSync(buf.subarray(s, e)).toString('latin1')); } catch { /* not a deflated stream */ }
}
// Line by line (a letter's content stream is long: the QR is hundreds of rectangles), no pattern that can backtrack.
const hexes = (line) => (line.match(/<[0-9a-fA-F]+>/g) ?? []).map((h) => h.slice(1, -1));
const maps = [];
for (const s of streams) {
    if (!s.includes('beginbfrange') && !s.includes('beginbfchar')) continue;
    const map = new Map();
    for (const line of s.split(/\r?\n/)) {
        const h = hexes(line);
        if (h.length < 2) continue;
        const from = parseInt(h[0], 16);
        if (line.includes('[')) {                       // <from> <to> [<u1> <u2> ...]
            h.slice(2).forEach((u, k) => map.set(from + k, String.fromCodePoint(parseInt(u, 16))));
        } else if (h.length >= 3) {                     // <from> <to> <u>
            const to = parseInt(h[1], 16); const u = parseInt(h[2], 16);
            for (let g = from; g <= to && g - from < 4096; g++) map.set(g, String.fromCodePoint(u + g - from));
        } else {                                        // <glyph> <u>
            map.set(from, String.fromCodePoint(parseInt(h[1], 16)));
        }
    }
    maps.push(map);
}
const CODE = /^[2-9A-HJKMNP-Z]{5}-[2-9A-HJKMNP-Z]{5}$/;
const out = [];
for (const s of streams) {
    if (!s.includes(' TJ')) continue;
    for (const line of s.split(/\r?\n/)) {
        if (!line.endsWith('TJ')) continue;
        const glyphs = hexes(line).join('').match(/.{4}/g) ?? [];
        if (glyphs.length !== 11) continue;
        for (const map of maps) {
            const text = glyphs.map((g) => map.get(parseInt(g, 16)) ?? '?').join('');
            if (CODE.test(text)) { out.push(text); break; }
        }
    }
}
console.log(out.join('\n'));
