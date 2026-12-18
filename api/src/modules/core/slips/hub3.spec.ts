import { describe, expect, it } from '@jest/globals';
import { createHash } from 'crypto';
import { inflateSync } from 'zlib';
import { BinaryBitmap, DecodeHintType, HybridBinarizer, PDF417Reader, RGBLuminanceSource } from '@zxing/library';

import { HUB3_COLUMNS, HUB3_MODULE_MM, HUB3_ROW_MODULES, pdf417ByteCodewords, pdf417Matrix, pdf417SizeMm, pdf417SvgPath } from '../../../common/pdf/pdf417';
import { PdfService, mm } from '../../../common/pdf/pdf.service';
import { feeReference, isValidHr01 } from '../fees/feeReference';
import { HUB3_MAX, euroToCents, hub3Amount, hub3Bytes, hub3FieldValues, hub3Payload, hub3Split, hub3Text, type Hub3Fields } from './hub3';
import { renderSlipsPdf } from './slipPdf';
import { SLIP_PURPOSE_CODE, slipDescription, slipHub3Fields } from './slipRules';

/**
 * THE HUB-3A BARCODE AGAINST HUB'S SPECIFICATION (task 13; PLAN §4.4, §5.5 "tested on the specification's worked
 * example"): "UPUTA o upotrebi PDF417 2D bar koda ... (obrazac HUB3A), Prilog A: Format zapisa 2D barkoda prema HUB-3
 * standardu", verzija 6, rujan 2022. -- (1) the payload of the example's fields IS the example's text, byte for byte;
 * (2) our symbol of that text IS the specification's own barcode image, module for module (its SHA-256 below, read from
 * the image in iZgrada's task 13); (3) a symbol decodes back with a PDF417 reader (zxing); (4) a slip PDF of ours, its
 * vector barcode rasterised as printed, decodes to every field of the slip. Ported from iZgrada's hub3.spec.ts.
 */

// The spec's "Tekst za konverziju u barkod" (page 10), as printed.
const SPEC_TEXT = 'HRVHUB30\nEUR\n000000000012355\nŽELJKO SENEKOVIĆ\nIVANEČKA ULICA 125\n42000 VARAŽDIN\n2DBK d.d.\n'
    + 'ALKARSKI PROLAZ 13B\n21230 SINJ\nHR1210010051863000160\nHR01\n7269-68499637766-00019\nCOST\nTroškovi za 1. mjesec\n';
const SPEC_FIELDS: Hub3Fields = {
    amountCents: 12355, payerName: 'ŽELJKO SENEKOVIĆ', payerStreet: 'IVANEČKA ULICA 125', payerCity: '42000 VARAŽDIN',
    recipientName: '2DBK d.d.', recipientStreet: 'ALKARSKI PROLAZ 13B', recipientCity: '21230 SINJ', iban: 'HR1210010051863000160',
    model: 'HR01', reference: '7269-68499637766-00019', purpose: 'COST', description: 'Troškovi za 1. mjesec',
};
/**
 * The spec's barcode image ("Slika 3", a 452 x 138 px 1-bit image: 2 px a module, 6 px a row, 2 quiet modules left and
 * right) read module by module on 2026-11-04 -- 23 rows x 222 modules, '1' = dark, rows joined by '\n' -- and hashed.
 * That image still encodes the kuna-era currency "HRK" (otherwise it decodes to exactly SPEC_TEXT), so our symbol of
 * the same text with HRK must be the very same matrix.
 */
const SPEC_IMAGE_SHA256 = '55f10f59973d7bbac45aac49d9516b2898c76cbc8f4e57add7460bb69c6952ae';

const matrixBits = (m: { rows: number; cols: number; bits: Uint8Array }): string => {
    let out = '';
    for (let r = 0; r < m.rows; r++) out += `${Array.from(m.bits.slice(r * m.cols, (r + 1) * m.cols)).join('')}\n`;
    return out;
};

/** Decode a PDF417 from a grey image (0 = black, 255 = white); the text as the bytes it carried, read as UTF-8. */
function decode(lum: Uint8ClampedArray, w: number, h: number): string {
    const hints = new Map([[DecodeHintType.TRY_HARDER, true]]);
    const r = new PDF417Reader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(lum, w, h))), hints);
    return Buffer.from(r.getText(), 'latin1').toString('utf8');
}

/** The filled rectangle runs (>= 50 "re" then "f") of a pdfkit PDF's content streams: each run in points (y down). */
function barcodeRects(pdf: Buffer): Array<Array<[number, number, number, number]>> {
    const s = pdf.toString('latin1');
    const out: Array<Array<[number, number, number, number]>> = [];
    let i = 0;
    while ((i = s.indexOf('stream', i)) >= 0) {
        const dictStart = s.lastIndexOf('<<', i);
        const dict = s.slice(dictStart, i);
        let st = i + 6;
        if (s[st] === '\r') st++;
        if (s[st] === '\n') st++;
        const end = s.indexOf('endstream', st);
        i = end + 9;
        if (!/\/FlateDecode/.test(dict) || /\/Subtype|\/Length1|\/Type \/XObject/.test(dict)) continue;
        let body: string;
        try { body = inflateSync(pdf.subarray(st, end)).toString('latin1'); } catch { continue; }
        const tokens = body.split(/\s+/);
        let run: Array<[number, number, number, number]> = [];
        for (let t = 0; t < tokens.length; t++) {
            if (tokens[t] === 're') {
                run.push([Number(tokens[t - 4]), Number(tokens[t - 3]), Number(tokens[t - 2]), Number(tokens[t - 1])]);
            } else if (tokens[t] === 'f' || tokens[t] === 'f*') {
                if (run.length >= 50) out.push(run);
                run = [];
            } else if (['S', 's', 'B', 'B*', 'b', 'b*', 'n', 'Q'].includes(tokens[t])) {
                run = []; // a stroked or discarded path (the form's boxes): not a barcode
            }
        }
    }
    return out;
}

/** Rasterise one run of rectangles (points) at `scale` px per point with a white margin, and decode it. */
function decodeRects(rects: Array<[number, number, number, number]>, scale = 12): string {
    const minX = Math.min(...rects.map((r) => r[0]));
    const minY = Math.min(...rects.map((r) => r[1]));
    const maxX = Math.max(...rects.map((r) => r[0] + r[2]));
    const maxY = Math.max(...rects.map((r) => r[1] + r[3]));
    const pad = 30;
    const w = Math.ceil((maxX - minX) * scale) + 2 * pad;
    const h = Math.ceil((maxY - minY) * scale) + 2 * pad;
    const lum = new Uint8ClampedArray(w * h).fill(255);
    for (const [x, y, rw, rh] of rects) {
        const x0 = Math.round((x - minX) * scale) + pad;
        const y0 = Math.round((y - minY) * scale) + pad;
        const x1 = Math.round((x + rw - minX) * scale) + pad;
        const y1 = Math.round((y + rh - minY) * scale) + pad;
        for (let yy = y0; yy < y1; yy++) lum.fill(0, yy * w + x0, yy * w + x1);
    }
    return decode(lum, w, h);
}

describe('HUB3 payload (HUB, Prilog A, verzija 6, rujan 2022.)', () => {
    it('builds the specification\'s worked example byte for byte', () => {
        expect(hub3Payload(SPEC_FIELDS)).toBe(SPEC_TEXT);
        expect(hub3Split(SPEC_TEXT)).toHaveLength(14);
    });

    it('writes the amount in cents, right-aligned to 15 digits with leading zeros (123,55 EUR)', () => {
        expect(hub3Amount(12355)).toBe('000000000012355');
        expect(hub3Amount(0)).toBe('000000000000000');
        expect(euroToCents('115.20')).toBe(11520);
        expect(euroToCents(0.1 + 0.2)).toBe(30);
        expect(() => hub3Amount(-1)).toThrow();
        expect(() => hub3Amount(1.5)).toThrow();
    });

    it('cuts a field to its length in CHARACTERS (not bytes) and keeps only the allowed characters', () => {
        const name = 'Čćđšž Ž'.repeat(10);
        const cut = hub3Text(name, HUB3_MAX.payerName);
        expect([...cut].length).toBeLessThanOrEqual(30);
        expect(Buffer.byteLength(cut, 'utf8')).toBeGreaterThan(30);
        expect(hub3Text('Pričuva 11/2026 · Stan 4', 35)).toBe('Pričuva 11/2026 , Stan 4'.replace(' ,', ','));
        expect(hub3Text('René Müller & Söhne_d.o.o. "Zagreb" #3 @x', 60)).toBe("Rene Muller + Sohne-d.o.o. 'Zagreb' 3 x");
        expect(hub3Text('a\tb\n c', 10)).toBe('a b c');
        for (const v of hub3FieldValues({ ...SPEC_FIELDS, payerName: 'A€B%C;D=E*F' })) expect(v).toMatch(/^[0-9A-Za-zČčĆćĐđŠšŽž ,.:\-+?'/()]*$/);
    });

    it('ends every field -- the last one too -- with a line feed, and pads nothing but the amount', () => {
        const p = hub3Payload({ ...SPEC_FIELDS, description: '' });
        expect(p.endsWith('COST\n\n')).toBe(true);
        expect(p.split('\n')).toHaveLength(15);
    });
});

describe('PDF417 symbol (HUB3: 0,254 mm, 3:1, ECL 4, 9 columns, binary)', () => {
    it('reproduces the specification\'s own barcode image module for module', () => {
        const kuna = hub3Payload({ ...SPEC_FIELDS, currency: 'HRK' });
        const m = pdf417Matrix(hub3Bytes(kuna));
        expect(m.cols).toBe(17 * (HUB3_COLUMNS + 4) + 1);
        expect(m.rows).toBe(23);
        expect(createHash('sha256').update(matrixBits(m)).digest('hex')).toBe(SPEC_IMAGE_SHA256);
    });

    it('uses byte compaction (latch 901 / 924) and fits HUB\'s 58 x 26 mm', () => {
        const bytes = hub3Bytes(SPEC_TEXT);
        const cws = pdf417ByteCodewords(bytes);
        expect(cws[0]).toBe(bytes.length % 6 === 0 ? 924 : 901);
        expect(cws.length).toBe(1 + Math.floor(bytes.length / 6) * 5 + (bytes.length % 6));
        const size = pdf417SizeMm(pdf417Matrix(bytes));
        expect(size.width).toBeLessThanOrEqual(58);
        expect(size.height).toBeLessThanOrEqual(26);
        expect(HUB3_MODULE_MM).toBe(0.254);
        expect(HUB3_ROW_MODULES).toBe(3);
    });

    it('decodes back to the payload (UTF-8, Croatian letters intact)', () => {
        const m = pdf417Matrix(hub3Bytes(SPEC_TEXT));
        const scale = 3;
        const w = (m.cols + 8) * scale;
        const h = (m.rows * 3 + 8) * scale;
        const lum = new Uint8ClampedArray(w * h).fill(255);
        for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) {
            if (!m.bits[r * m.cols + c]) continue;
            for (let yy = (4 + r * 3) * scale; yy < (4 + r * 3 + 3) * scale; yy++) lum.fill(0, yy * w + (4 + c) * scale, yy * w + (5 + c) * scale);
        }
        expect(decode(lum, w, h)).toBe(SPEC_TEXT);
        expect(pdf417SvgPath(m)).toMatch(/^M0 0h8v3h-8z/);
    });
});

// A slip row as the procs give it (the view SlipCharges' printed columns + the payer): Croatian letters everywhere, a
// long name and a long plan name (both cut, never wrapped), a partly paid charge (the slip asks for the rest).
const REF = feeReference(1042, '202703', 3) as string;
const SLIP_ROW: Record<string, unknown> = {
    State: 'open', ChargeID: 7, Kind: 'fee', PlanName: 'Trenarina škola nogometa U11 – proljeće', Period: '202703',
    AmountCents: 3600, PaidCents: 1100, OpenCents: 2500, DueDate: '2027-03-15', Model: 'HR01', Reference: REF,
    MemberNo: 1042, MemberName: 'Luka', MemberSurname: 'Horvat', ClubName: 'NK Primjer',
    RecipientName: 'NOGOMETNI KLUB PRIMJER ŠIBENIK-ĐAKOVO ČAKOVEC', RecipientStreet: 'Športska ulica 1', RecipientCity: '10000 Zagreb',
    Iban: 'HR29 2360 0001 1023 4567 8', PayerName: 'Đurđica Šimić-Žužić Čavlović Kovačević', PayerStreet: 'Ulica Ivana Gundulića 101a',
    PayerCity: '10000 Zagreb',
};

describe('a slip as a PDF (the barcode as printed, decoded back)', () => {
    it('carries a barcode that decodes to every HUB3 field of the slip: cut to the lengths, HR01 with a valid check digit, OTHR', async () => {
        const pdf = await renderSlipsPdf(new PdfService(), [SLIP_ROW], 'Uplatnica', 'hr', '2027-03-01');
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
        // The font is embedded (a subset of Noto Sans), so č ć đ š ž print.
        expect(pdf.toString('latin1')).toMatch(/\/FontFile2/);
        expect(pdf.toString('latin1')).toMatch(/NotoSans/);
        const runs = barcodeRects(pdf);
        expect(runs.length).toBe(1);
        const text = decodeRects(runs[0]);
        const f = hub3Split(text) as string[];
        expect(f).not.toBeNull();
        expect(f[0]).toBe('HRVHUB30');
        expect(f[1]).toBe('EUR');
        expect(f[2]).toBe('000000000002500');                         // the rest, not the whole charge
        expect(f[3]).toBe('Đurđica Šimić-Žužić Čavlović K');           // cut to 30 characters (not bytes)
        expect([...f[3]].length).toBe(30);
        expect(f[4]).toBe('Ulica Ivana Gundulića 101a');
        expect(f[5]).toBe('10000 Zagreb');
        expect(f[6]).toBe('NOGOMETNI KLUB PRIMJER ŠI');                // cut to 25
        expect([...f[6]].length).toBe(25);
        expect(f[7]).toBe('Športska ulica 1');
        expect(f[8]).toBe('10000 Zagreb');
        expect(f[9]).toBe('HR2923600001102345678');                    // 21, the spaces gone
        expect(f[10]).toBe('HR01');
        expect(f[11]).toBe('1042-202703-36');
        expect(isValidHr01(f[11])).toBe(true);
        expect(f[12]).toBe(SLIP_PURPOSE_CODE);
        expect(f[12]).toBe('OTHR');
        expect(f[13]).toBe('Trenarina škola nog 03/2027 Luka H.');
        expect([...f[13]].length).toBe(35);
        expect(f[13].endsWith('03/2027 Luka H.')).toBe(true);           // the plan's name is cut, never the period or the child
        expect(f[13]).toBe(slipDescription({ kind: 'fee', planName: SLIP_ROW['PlanName'], period: '202703', memberName: 'Luka', memberSurname: 'Horvat' }));
        expect(text).toBe(hub3Payload(slipHub3Fields(SLIP_ROW)));
    });

    it('puts the barcode in the bottom-left field, 1 mm from its left and top edge, at 0,254 mm a module', async () => {
        const pdf = await renderSlipsPdf(new PdfService(), [SLIP_ROW], 'Uplatnica', 'en', '2027-03-01');
        const rects = barcodeRects(pdf)[0];
        const minX = Math.min(...rects.map((r) => r[0]));
        const minY = Math.min(...rects.map((r) => r[1]));
        expect(minX).toBeCloseTo(mm(8 + 1 + 2 * 0.254), 2);
        expect(minY).toBeCloseTo(mm(198 + 56 + 1 + 2 * 0.254), 2);
        const narrowest = Math.min(...rects.map((r) => r[2]));
        expect(narrowest).toBeCloseTo(mm(0.254), 3);
    });

    it('draws a batch: one page per slip, each with its barcode', async () => {
        const second = { ...SLIP_ROW, ChargeID: 8, MemberName: 'Ema', MemberSurname: 'Kovač', PayerName: 'Ana Kovač', PaidCents: 0, OpenCents: 3600 };
        const pdf = await renderSlipsPdf(new PdfService(), [SLIP_ROW, second], 'Uplatnice', 'hr', '2027-03-01');
        expect((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBe(2);
        const runs = barcodeRects(pdf);
        expect(runs).toHaveLength(2);
        expect(hub3Split(decodeRects(runs[1]))?.[3]).toBe('Ana Kovač');
    });
});
