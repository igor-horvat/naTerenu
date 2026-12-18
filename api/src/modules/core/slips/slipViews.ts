import { Response } from 'express';
import { HttpException, HttpStatus } from '@nestjs/common';

import { cellText } from '../../../common/database/resultSets';
import { pdf417Png, pdf417SvgPath } from '../../../common/pdf/pdf417';
import { attachmentHeader } from '../members/membersRegister';
import { slipBarcode } from './slipPdf';
import { SLIP_PURPOSE_CODE, memberShort, slipCopyValues, type SlipRow, type SlipState } from './slipRules';

/**
 * What the slip routes answer (task 13), in one place, so "Plati" in the app, the slip by link on the site and the
 * board's sample show the same thing: the slip's printed values, the COPY BUTTONS' values (exactly the barcode's), and
 * THE BARCODE RENDERED HERE (PLAN §1.6: "the API renders the symbol; the app shows the image") as one SVG path in module
 * units -- draw it in a viewBox of `-Q -Q (Cols + 2Q) (Rows * 3 + 2Q)`, black on white -- plus a PNG route for sharing.
 * A slip that is not open carries its state only (and, for the link, the club's name): nothing to pay, nothing to copy.
 */
export interface SlipView {
    slip: Record<string, unknown>;
    copy: ReturnType<typeof slipCopyValues> | null;
    barcode: { Path: string; Cols: number; Rows: number; RowModules: 3; Quiet: 2; Payload?: string } | null;
}

/** The fields a page shows of an open slip. `forLink`: no member number, the member as "Luka H." (the link travels). */
function shownFields(row: SlipRow, forLink: boolean): Record<string, unknown> {
    return {
        State: cellText(row['State']),
        ...(forLink ? {} : { ChargeID: Number(row['ChargeID'] ?? 0), MemberID: Number(row['MemberID'] ?? 0), MemberNo: Number(row['MemberNo'] ?? 0) }),
        ClubName: cellText(row['ClubName']),
        Member: memberShort(row['MemberName'], row['MemberSurname']),
        ...(forLink ? {} : { MemberName: cellText(row['MemberName']), MemberSurname: cellText(row['MemberSurname']) }),
        Kind: cellText(row['Kind']), PlanName: cellText(row['PlanName']), Period: cellText(row['Period']),
        AmountCents: Number(row['AmountCents'] ?? 0), PaidCents: Number(row['PaidCents'] ?? 0), OpenCents: Number(row['OpenCents'] ?? 0),
        DueDate: cellText(row['DueDate']).slice(0, 10),
        PayerName: [cellText(row['PayerName']), cellText(row['PayerSurname'])].filter(Boolean).join(' '),
        RecipientName: cellText(row['RecipientName']), RecipientStreet: cellText(row['RecipientStreet']), RecipientCity: cellText(row['RecipientCity']),
        Purpose: SLIP_PURPOSE_CODE,
        ...(Number(row['Sample'] ?? 0) === 1 ? { Sample: 1 } : {}),
    };
}

/** An open slip's view (with the barcode), or a closed one's state. */
export function slipView(row: SlipRow | null, opts: { forLink: boolean; withPayload?: boolean }): SlipView {
    const state = cellText(row?.['State']) as SlipState;
    if (!row || state !== 'open') {
        return {
            slip: { State: state || 'none', ClubName: cellText(row?.['ClubName']), ...(opts.forLink || !row ? {} : { ChargeID: Number(row['ChargeID'] ?? 0) }) },
            copy: null, barcode: null,
        };
    }
    const { payload, matrix } = slipBarcode(row);
    return {
        slip: shownFields(row, opts.forLink),
        copy: slipCopyValues(row),
        barcode: { Path: pdf417SvgPath(matrix), Cols: matrix.cols, Rows: matrix.rows, RowModules: 3, Quiet: 2, ...(opts.withPayload ? { Payload: payload } : {}) },
    };
}

/**
 * Why a slip that is not open cannot be drawn as a PDF / PNG: noAccount -> 117624, unavailable -> 117627, anything else
 * (paid, cancelled, written off, replaced, not a charge a slip is for) -> 117626.
 */
export function notOpenCode(state: string): string {
    if (state === 'noAccount') return '117624';
    if (state === 'unavailable') return '117627';
    return '117626';
}

export function assertOpen(row: SlipRow | null): asserts row is SlipRow {
    const state = cellText(row?.['State']);
    if (!row || state !== 'open') throw new HttpException(notOpenCode(state), HttpStatus.NOT_ACCEPTABLE);
}

/** A PDF answer: a download, never cached, never indexed. */
export function sendPdf(res: Response, pdf: Buffer, name: string): void {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', attachmentHeader(name));
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.setHeader('Content-Length', String(pdf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.end(pdf);
}

/** The barcode as a PNG (8 px a module): what "Share" sends to a banking app that reads a slip from a picture. */
export function sendBarcodePng(res: Response, row: SlipRow, name: string): void {
    const png = pdf417Png(slipBarcode(row).matrix, 8, 4);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', attachmentHeader(name));
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.setHeader('Content-Length', String(png.length));
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.end(png);
}
