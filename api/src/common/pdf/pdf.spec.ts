import { describe, expect, it } from '@jest/globals';
import { existsSync } from 'fs';
import { join } from 'path';

import { PdfService, mm, pdfFileName } from './pdf.service';

describe('the PDF helper (iZgrada\'s common/pdf: pdfkit with Noto Sans)', () => {
    it('the two Noto Sans fonts are in the tree, with their licence', () => {
        for (const f of ['NotoSans-Regular.ttf', 'NotoSans-Bold.ttf', 'OFL.txt']) {
            expect(existsSync(join(__dirname, 'fonts', f))).toBe(true);
        }
    });

    it('makes a PDF with Croatian letters, the embedded font and page numbers', async () => {
        const doc = new PdfService().create({ title: 'Popis članova', subject: 'NK Primjer' });
        doc.page();
        doc.text('Čćđšž ČĆĐŠŽ: Šibenik, Đakovo, Čakovec', 20, 20, { size: 12, bold: true });
        doc.line(20, 30, 190, 30).rect(20, 35, 50, 10, { stroke: '#000000' });
        doc.page({ landscape: true });
        doc.pageNumbers((p, t) => `Stranica ${String(p)} / ${String(t)}`);
        const bytes = await doc.end();
        expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
        expect(bytes.length).toBeGreaterThan(5000);
        const raw = bytes.toString('latin1');
        expect(raw).toMatch(/NotoSans/);
        expect(raw).toMatch(/\/Count 2/);
    });

    it('millimetres and file names', () => {
        expect(mm(25.4)).toBeCloseTo(72, 6);
        expect(pdfFileName('Popis članova NK Primjer')).toMatch(/\.pdf$/);
    });
});
