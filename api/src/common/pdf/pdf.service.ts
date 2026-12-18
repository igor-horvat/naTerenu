import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';

import { HUB3_MODULE_MM, HUB3_QUIET_MODULES, HUB3_ROW_MODULES, pdf417Runs, type Pdf417Matrix } from './pdf417';

/** Millimetres to PDF points (1 pt = 1/72 inch). */
export const mm = (v: number): number => (v * 72) / 25.4;

/** The fonts every PDF embeds (subset): Noto Sans, SIL OFL 1.1 -- fonts/README.md. */
const FONT_DIR = join(__dirname, 'fonts');
let fontCache: { regular: Buffer; bold: Buffer } | null = null;
function fonts(): { regular: Buffer; bold: Buffer } {
    if (!fontCache) {
        const regular = join(FONT_DIR, 'NotoSans-Regular.ttf');
        const bold = join(FONT_DIR, 'NotoSans-Bold.ttf');
        if (!existsSync(regular) || !existsSync(bold)) throw new Error(`PDF fonts missing in ${FONT_DIR} (nest-cli.json assets)`);
        fontCache = { regular: readFileSync(regular), bold: readFileSync(bold) };
    }
    return fontCache;
}

export interface PdfMeta {
    title: string;
    subject?: string;
    /** "Na Terenu" unless a task says otherwise. */
    author?: string;
}

/**
 * One PDF being drawn (A4 portrait, millimetres). pdfkit underneath (`doc`), with the two embedded fonts registered as
 * 'regular' and 'bold'; the helpers are what the slips (task 13), the members list (task 08) and the books
 * (task 23) need: text in a box, a line, a rectangle, a simple table row, a PDF417
 * symbol, page numbers, and end() -> the bytes.
 */
export class PdfDoc {
    readonly doc: PDFKit.PDFDocument;
    private readonly chunks: Buffer[] = [];
    private readonly done: Promise<Buffer>;

    constructor(meta: PdfMeta) {
        const f = fonts();
        this.doc = new PDFDocument({
            size: 'A4', margin: 0, autoFirstPage: false, bufferPages: true, lang: 'hr-HR', displayTitle: true,
            info: { Title: meta.title, Subject: meta.subject ?? meta.title, Author: meta.author ?? 'Na Terenu', Creator: 'Na Terenu', Producer: 'Na Terenu' },
        });
        this.doc.registerFont('regular', f.regular);
        this.doc.registerFont('bold', f.bold);
        this.done = new Promise<Buffer>((resolve, reject) => {
            this.doc.on('data', (c: Buffer) => this.chunks.push(c));
            this.doc.on('end', () => resolve(Buffer.concat(this.chunks)));
            this.doc.on('error', reject);
        });
    }

    /** A new A4 page; `landscape` turns it (297 x 210 mm: a wide table). */
    page(opts: { landscape?: boolean } = {}): this {
        this.doc.addPage({ size: 'A4', margin: 0, layout: opts.landscape ? 'landscape' : 'portrait' });
        return this;
    }

    /** The current page's size in mm (210 x 297, or 297 x 210 turned). */
    pageSize(): { width: number; height: number } {
        return { width: (this.doc.page.width * 25.4) / 72, height: (this.doc.page.height * 25.4) / 72 };
    }

    /**
     * Text at (x, y) mm, optionally wrapped in `width` mm; returns the height it took (mm). `size` in points.
     * `align` left | right | center; `ellipsis` cuts one line that does not fit.
     */
    text(str: string, x: number, y: number, opts: { size?: number; bold?: boolean; width?: number; align?: 'left' | 'right' | 'center';
        color?: string; lineGap?: number; ellipsis?: boolean; height?: number } = {}): number {
        const d = this.doc;
        d.font(opts.bold ? 'bold' : 'regular').fontSize(opts.size ?? 9).fillColor(opts.color ?? '#000000');
        const o: PDFKit.Mixins.TextOptions = { lineGap: opts.lineGap ?? 0.5, align: opts.align ?? 'left' };
        if (opts.width !== undefined) o.width = mm(opts.width);
        if (opts.height !== undefined) o.height = mm(opts.height);
        if (opts.ellipsis) { o.ellipsis = true; o.lineBreak = false; }
        const h = d.heightOfString(str, o);
        d.text(str, mm(x), mm(y), o);
        return (h * 25.4) / 72;
    }

    /** The height (mm) a text would take. */
    textHeight(str: string, width: number, opts: { size?: number; bold?: boolean; lineGap?: number } = {}): number {
        this.doc.font(opts.bold ? 'bold' : 'regular').fontSize(opts.size ?? 9);
        return (this.doc.heightOfString(str, { width: mm(width), lineGap: opts.lineGap ?? 0.5 }) * 25.4) / 72;
    }

    line(x1: number, y1: number, x2: number, y2: number, opts: { width?: number; color?: string; dash?: number } = {}): this {
        const d = this.doc;
        d.save().lineWidth(opts.width ?? 0.5).strokeColor(opts.color ?? '#000000');
        if (opts.dash) d.dash(mm(opts.dash), { space: mm(opts.dash) });
        d.moveTo(mm(x1), mm(y1)).lineTo(mm(x2), mm(y2)).stroke();
        d.undash().restore();
        return this;
    }

    rect(x: number, y: number, w: number, h: number, opts: { stroke?: string; fill?: string; width?: number } = {}): this {
        const d = this.doc;
        d.save().lineWidth(opts.width ?? 0.5);
        d.rect(mm(x), mm(y), mm(w), mm(h));
        if (opts.fill && opts.stroke) d.fillAndStroke(opts.fill, opts.stroke);
        else if (opts.fill) d.fill(opts.fill);
        else d.stroke(opts.stroke ?? '#000000');
        d.restore();
        return this;
    }

    /**
     * A PDF417 symbol with its top-left QUIET ZONE corner at (x, y) mm, at HUB's 0.254 mm module (`moduleMm` to change
     * it): every dark run of a row is one rectangle, all filled black in ONE path (crisp at any resolution; a scanner
     * reads it as printed). Returns the size it took with the quiet zones (mm).
     */
    pdf417(m: Pdf417Matrix, x: number, y: number, moduleMm = HUB3_MODULE_MM): { width: number; height: number } {
        const d = this.doc;
        const ox = x + HUB3_QUIET_MODULES * moduleMm;
        const oy = y + HUB3_QUIET_MODULES * moduleMm;
        const rowH = HUB3_ROW_MODULES * moduleMm;
        d.save();
        for (const [r, c, n] of pdf417Runs(m)) d.rect(mm(ox + c * moduleMm), mm(oy + r * rowH), mm(n * moduleMm), mm(rowH));
        d.fill('#000000');
        d.restore();
        return { width: (m.cols + 2 * HUB3_QUIET_MODULES) * moduleMm, height: (m.rows * HUB3_ROW_MODULES + 2 * HUB3_QUIET_MODULES) * moduleMm };
    }

    /**
     * "Stranica 1 od 3" (or any words) at the bottom of every page so far; call once, just before end(). `y` is from the
     * page's top on a portrait page (289 mm); a turned page puts it the same 8 mm above its own bottom edge.
     */
    pageNumbers(label: (page: number, total: number) => string, y = 289, size = 7): this {
        const range = this.doc.bufferedPageRange();
        for (let i = 0; i < range.count; i++) {
            this.doc.switchToPage(range.start + i);
            const { width, height } = this.pageSize();
            this.text(label(i + 1, range.count), 15, y - (297 - height), { size, width: width - 30, align: 'right', color: '#555555' });
        }
        return this;
    }

    /** Finish: the PDF's bytes. */
    async end(): Promise<Buffer> {
        if (this.doc.bufferedPageRange().count === 0) this.page();
        this.doc.end();
        return this.done;
    }
}

/**
 * THE PDF SERVICE (iZgrada's common/pdf; PLAN §1.6: slips, books, lists -- tasks 08, 13, 23 use it): A4 documents with the embedded
 * Noto Sans (Croatian letters, the euro sign) through pdfkit (MIT). Nothing is stored: a PDF is drawn when it is asked
 * for, from the database's values, and streamed (`sendPdf`).
 */
@Injectable()
export class PdfService {
    create(meta: PdfMeta): PdfDoc {
        return new PdfDoc(meta);
    }
}

/** A file name for Content-Disposition: Croatian letters folded, anything else odd dropped ("Uplatnica-Stan-4-11-2026.pdf"). */
export function pdfFileName(base: string): string {
    const folded = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return `${folded || 'dokument'}.pdf`;
}
