import { Global, Module } from '@nestjs/common';

import { PdfService } from './pdf.service';

/** The PDF service (iZgrada's common/pdf), global: any module draws a PDF with PdfService.create(). */
@Global()
@Module({
    providers: [PdfService],
    exports: [PdfService],
})
export class PdfModule { }
