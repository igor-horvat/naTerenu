import { Response } from 'express';
import { Controller, Get, HttpException, HttpStatus, Logger, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiNotAcceptableResponse, ApiNotFoundResponse, ApiOkResponse, ApiProduces, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { pickRow } from '../../../common/database/resultSets';
import { Public, RequestID } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService } from '../../../common/pdf/pdf.service';
import { mailLangOf } from '../user/templates/mailChrome';
import { SlipLangQuery, SlipTokenParam } from './dto';
import { renderSlipsPdf, slipFileName } from './slipPdf';
import { isSlipToken, slipTokenHash, type SlipRow } from './slipRules';
import { assertOpen, sendBarcodePng, sendPdf, slipView } from './slipViews';
import { SlipsService } from './slips.service';

/** Reads of a slip by its link, per address a minute (the invitations' 30; a page loads the slip once and maybe the PDF). */
const READ_PER_MINUTE = 30;

/**
 * THE SLIP BY LINK, WITH NO ACCOUNT (PLAN §1.5 `/u/<token>`, §4.4 steps 6-7, §5.12; task 13): "the same page" as "Plati"
 * for the parent who only reads mail -- the site's /u/<token> reads these. The token is random (a UUIDv4 the worker
 * made and mailed once), PER CHARGE AND PAYER; only its SHA-256 is stored, so the API hashes what it is given. It DIES
 * when the charge is paid, cancelled, written off or replaced, and the page says so (State; nothing about the member).
 * An unknown, malformed or erased token is one 404 (117625). No list of people, ever. Throttled per address (117111);
 * the token is masked in the access log (startEnd.middleware) and never logged here. Every answer is noindex.
 */
@ApiTags('public')
@Controller('public/slips')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: READ_PER_MINUTE, ttl: 60_000 } })
export class SlipsPublicController {
    private readonly logger = new Logger(SlipsPublicController.name);

    constructor(private readonly slips: SlipsService, private readonly pdfs: PdfService) { }

    /** The slip row of a link, or a 404. */
    private async row(requestID: string, token: string): Promise<SlipRow | null> {
        if (!isSlipToken(token)) throw new HttpException('117625', HttpStatus.NOT_FOUND);
        try {
            return pickRow((await this.slips.byToken(requestID, slipTokenHash(token)))['data'], 'slip');
        } catch (err) {
            if (err instanceof HttpException && err.message === '117625') throw new HttpException('117625', HttpStatus.NOT_FOUND);
            throw err;
        }
    }

    @Get('/:Token')
    @Public()
    @ApiOkResponse({ description: '{ slip: { State: open | replaced | cancelled | paid | written_off | unavailable | noAccount, ClubName, Member ("Luka H."), Kind, PlanName, Period, AmountCents, PaidCents, OpenCents, DueDate, PayerName, RecipientName, RecipientStreet, RecipientCity, Purpose }, copy | null, barcode | null, Lang } -- a dead link carries its State and the club\'s name only.' })
    @ApiNotFoundResponse({ description: 'No such link (117625).' })
    @ApiTooManyRequestsResponse({ description: 'Too many requests (117111).' })
    async get(@RequestID() requestID: string, @Param() param: SlipTokenParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/slips/:token => validationOK' });
        const row = await this.row(requestID, param.Token);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.json({ ...slipView(row, { forLink: true }), Lang: mailLangOf(row?.['LangID']) });
    }

    @Get('/:Token/pdf')
    @Public()
    @ApiProduces('application/pdf')
    @ApiOkResponse({ description: 'The slip as a PDF (the letter in ?Lang=, else the payer\'s language).' })
    @ApiNotFoundResponse({ description: 'No such link (117625).' })
    @ApiNotAcceptableResponse({ description: 'Nothing to pay any more (117626); no default account (117624); the club takes no payments now (117627).' })
    async pdf(@RequestID() requestID: string, @Param() param: SlipTokenParam, @Query() query: SlipLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/slips/:token/pdf => validationOK' });
        const row = await this.row(requestID, param.Token);
        assertOpen(row);
        const lang = query.Lang ?? mailLangOf(row['LangID']);
        sendPdf(res, await renderSlipsPdf(this.pdfs, [row], lang === 'hr' ? 'Uplatnica' : 'Payment slip', lang, zagrebToday()), slipFileName(row));
    }

    @Get('/:Token/png')
    @Public()
    @ApiProduces('image/png')
    @ApiOkResponse({ description: 'The barcode alone as a PNG.' })
    @ApiNotFoundResponse({ description: 'No such link (117625).' })
    async png(@RequestID() requestID: string, @Param() param: SlipTokenParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET public/slips/:token/png => validationOK' });
        const row = await this.row(requestID, param.Token);
        assertOpen(row);
        sendBarcodePng(res, row, slipFileName(row).replace(/\.pdf$/, '.png'));
    }
}
