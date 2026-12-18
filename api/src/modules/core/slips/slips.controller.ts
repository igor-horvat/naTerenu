import { Response } from 'express';
import { Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { AuditService } from '../audit/audit.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { mod11ini } from '../fees/feeReference';
import { SlipChargeParam, SlipLangQuery, SlipsBatchQuery, SlipsQuery } from './dto';
import { SlipMailWorker } from './slipMail.worker';
import { dayText, periodWords, renderSlipsPdf, slipFileName } from './slipPdf';
import { SLIP_BATCH_MAX, centsText, memberShort, sampleSlipRow, type SlipRow } from './slipRules';
import { assertOpen, sendBarcodePng, sendPdf, slipView } from './slipViews';
import { SlipsService } from './slips.service';
import { giveMeMailTemplateSlip, slipMailSubject } from './templates/slipMail.template';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/** The sample's reference: member number 0 (no member has it), this period, the plan's number, MOD11INI -- matches nobody. */
const sampleReference = (period: string, planNo: number): string => `0-${period}-${String(planNo)}${String(mod11ini(`0${period}${String(planNo)}`))}`;

/**
 * HUB-3A SLIPS (uplatnice; PLAN §4.4 steps 3-7, §5.5; task 13): the treasurer's "Uplatnice" (what went out, "Pošaljite
 * neposlane", the batch PDF for printing, the sample the board sees before anything is sent), and "Plati" for who pays
 * (the slip with its barcode, the copy buttons' values, the PDF and the barcode's PNG for Share). The slip by link is
 * SlipsPublicController's. The mail itself is SlipMailWorker's (one mail per payer and child, the PDF attached).
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user (ClubAccessGet for the club's side, MemberFeesAccessCheck
 * for the parents'). Nothing is sent while the club is in setup (ClubSendCheck in the procs); a club with no default
 * account draws no slip (117624, ClubSlipAccountCheck). AUDITED: "Pošaljite neposlane" (fees.slips-send) and every batch
 * PDF (fees.slips-batch: a file of members' names and amounts leaves the system), refusals too.
 */
@ApiTags('slips')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001, 117002); not a charge of a member of yours (117501); a helper who is not the named payer (117302).' })
@Controller()
export class SlipsController {
    private readonly logger = new Logger(SlipsController.name);

    constructor(
        private readonly slips: SlipsService,
        private readonly pdfs: PdfService,
        private readonly audit: AuditService,
        private readonly notify: ClubsNotifyService,
        private readonly worker: SlipMailWorker,
        private readonly config: ConfigService,
    ) { }

    // ================================================================================================================
    // THE CLUB'S SIDE ("Članarine -> Uplatnice"; the treasurer and the president)
    // ================================================================================================================

    @Get('/clubs/:ClubID/fees/slips')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ summary: { ClubID, ClubStatus, CanSend, SendCode, HasAccount, Slips, Queued, Sent, NoEmail, Failed, Dropped, Opened, Replaced, Unsent }, slips: [{ SlipID, ChargeID, MemberID, MemberNo, Name, Surname, PayerName, Via, MailState: queued | sending | sent | noEmail | failed | dropped, MailedAt, LinkOpenedAt, Replaced, CreatedAt, Period, PlanName, Kind, OpenCents, ChargeStatus, SlipState, RunID }] }' })
    async list(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: SlipsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/slips => validationOK' });
        const d = (await this.slips.list(requestID, uid(res), param.ClubID, query.Period ?? '', query.RunID ?? 0))['data'];
        res.json({ summary: pickRow(d, 'summary') ?? {}, slips: pickSet(d, 'slips') });
    }

    /**
     * "POŠALJITE NEPOSLANE UPLATNICE": every open charge gets the slips it lacks, a failed mail is queued again -- for the
     * charges issued while the club was in setup, a payer who came later, a mail that failed. The worker mails at once.
     */
    @Post('/clubs/:ClubID/fees/slips/send')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, Made, Requeued }' })
    @ApiNotAcceptableResponse({ description: 'The club is in setup (117009), paused (117004), closed (117003); no default account (117624).' })
    async send(@RequestID() requestID: string, @Param() param: ClubIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/fees/slips/send => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.slips-send', targetType: 'club', targetID: param.ClubID },
            async () => pickRow((await this.slips.send(requestID, actor, param.ClubID))['data'], 'sent') ?? {},
            (r) => ({
                summary: `Slips of club #${String(param.ClubID)} sent: ${cellText(r['Made'])} new, ${cellText(r['Requeued'])} failed mail(s) queued again`,
                details: { made: Number(r['Made'] ?? 0), requeued: Number(r['Requeued'] ?? 0) },
            }));
        if (Number(row['Made'] ?? 0) + Number(row['Requeued'] ?? 0) > 0) this.worker.kick();
        this.notify.afterClubChange(requestID, param.ClubID, 'fees');
        res.status(201).json(row);
    }

    /** THE BATCH PDF FOR PRINTING: one slip per open charge (filtered by run, period, group or one charge), by surname. */
    @Get('/clubs/:ClubID/fees/slips/batch')
    @Roles('user')
    @ApiBearerAuth()
    @ApiProduces('application/pdf')
    @ApiOkResponse({ description: 'The PDF, one HUB-3A slip a page (a download). ?RunID=&Period=&GroupID=&ChargeID=&Lang=hr|en' })
    @ApiNotAcceptableResponse({ description: 'The club is in setup (117009); no default account (117624); nothing open to print (117626); more than 1000 slips (117628).' })
    async batch(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: SlipsBatchQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/slips/batch => validationOK' });
        const actor = uid(res);
        const lang = query.Lang ?? 'hr';
        const pdf = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'fees.slips-batch', targetType: 'club', targetID: param.ClubID },
            async () => {
                const rows = pickSet((await this.slips.batch(requestID, actor, param.ClubID, query.RunID ?? 0, query.Period ?? '', query.GroupID ?? 0, query.ChargeID ?? 0))['data'], 'slips');
                if (rows.length === 0) throw new HttpException('117626', HttpStatus.NOT_ACCEPTABLE);
                if (rows.length > SLIP_BATCH_MAX) throw new HttpException('117628', HttpStatus.NOT_ACCEPTABLE);
                const bytes = await renderSlipsPdf(this.pdfs, rows, lang === 'hr' ? 'Uplatnice za ispis' : 'Payment slips to print', lang, zagrebToday());
                return { bytes, count: rows.length, one: rows.length === 1 ? rows[0] : null, club: cellText(rows[0]['ClubName']) };
            },
            (r) => ({
                summary: `Slips of club #${String(param.ClubID)} printed: ${String(r.count)} slip(s) as one PDF`,
                details: { count: r.count, runID: query.RunID ?? 0, period: query.Period ?? '', groupID: query.GroupID ?? 0, chargeID: query.ChargeID ?? 0 },
            }));
        const name = pdf.one ? slipFileName(pdf.one) : pdfFileName(`Uplatnice-${pdf.club}-${query.Period ?? zagrebToday()}`);
        sendPdf(res, pdf.bytes, name);
    }

    /**
     * WHAT PARENTS WILL GET (PLAN §3.1 step 10, in any status: in setup this is ALL the board gets): a sample slip of the
     * club -- its recipient exactly as the bank has it, its default account -- with a MADE-UP member, the mail as a payer
     * gets it (sample links that open nothing), and whether anything is missing (HasAccount 0: srv says so). Sends nothing.
     */
    @Get('/clubs/:ClubID/fees/slips/sample')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ sample: { ClubID, ClubName, ClubStatus, CanSend, HasAccount, Payers, RecipientName, Iban }, slip, copy, barcode, mail: { Subject, Html } }' })
    async sample(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: SlipLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/slips/sample => validationOK' });
        const lang = query.Lang ?? 'hr';
        const s = pickRow((await this.slips.sample(requestID, uid(res), param.ClubID))['data'], 'sample') ?? {};
        const row = this.sampleRow(s, lang);
        const link = `${this.config.get<IEnvConfigFixLinks>('fixLinks')!.slipLink}primjer-poveznice`;
        const what = `${cellText(row['PlanName'])} · ${periodWords(cellText(row['Period']), lang)}`;
        const mailInput = { clubName: cellText(s['ClubName']), member: memberShort(row['MemberName'], row['MemberSurname']),
            items: [{ what, amount: `${centsText(Number(row['OpenCents']), lang)} €`, due: dayText(row['DueDate'], lang), link }] };
        const view = Number(s['HasAccount'] ?? 0) === 1 ? slipView(row, { forLink: false }) : { slip: { State: 'noAccount' }, copy: null, barcode: null };
        res.json({
            sample: {
                ClubID: s['ClubID'], ClubName: s['ClubName'], ClubStatus: s['ClubStatus'], CanSend: s['CanSend'], HasAccount: s['HasAccount'],
                Payers: s['Payers'], RecipientName: s['RecipientName'], Iban: s['Iban'] ?? null,
            },
            ...view,
            mail: { Subject: slipMailSubject(mailInput, cellText(row['Period']).slice(4, 6) + '/' + cellText(row['Period']).slice(0, 4), lang), Html: giveMeMailTemplateSlip(mailInput, lang) },
        });
    }

    @Get('/clubs/:ClubID/fees/slips/sample/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiProduces('application/pdf')
    @ApiOkResponse({ description: 'The sample slip as a PDF, marked "PRIMJER" (a made-up member; its reference matches nobody).' })
    @ApiNotAcceptableResponse({ description: 'No default account (117624).' })
    async samplePdf(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: SlipLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/fees/slips/sample/pdf => validationOK' });
        const lang = query.Lang ?? 'hr';
        const s = pickRow((await this.slips.sample(requestID, uid(res), param.ClubID))['data'], 'sample') ?? {};
        if (Number(s['HasAccount'] ?? 0) !== 1) throw new HttpException('117624', HttpStatus.NOT_ACCEPTABLE);
        const row = this.sampleRow(s, lang);
        sendPdf(res, await renderSlipsPdf(this.pdfs, [row], lang === 'hr' ? 'Primjer uplatnice' : 'Sample payment slip', lang, zagrebToday()),
            pdfFileName(`Primjer-uplatnice-${cellText(s['ClubName'])}`));
    }

    private sampleRow(s: Record<string, unknown>, lang: 'hr' | 'en'): SlipRow {
        const today = zagrebToday();
        const period = `${today.slice(0, 4)}${today.slice(5, 7)}`;
        return sampleSlipRow(s, lang, today, sampleReference(period, Number(s['PlanNo'] ?? 1)));
    }

    // ================================================================================================================
    // "PLATI" (the app and its web build): for the member, a guardian, a helper only as the named payer
    // ================================================================================================================

    @Get('/fees/mine/charges/:ChargeID/slip')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ slip: { State: open | replaced | cancelled | paid | written_off | unavailable | noAccount | none, ChargeID, MemberID, MemberNo, ClubName, Member, MemberName, MemberSurname, Kind, PlanName, Period, AmountCents, PaidCents, OpenCents, DueDate, PayerName, RecipientName, RecipientStreet, RecipientCity, Purpose }, copy: { Iban, Model, Reference, ModelReference, Amount, Description, Recipient } | null, barcode: { Path (SVG, module units), Cols, Rows, RowModules 3, Quiet 2, Payload } | null } -- copy and barcode only while it may be paid.' })
    async mine(@RequestID() requestID: string, @Param() param: SlipChargeParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/charges/:id/slip => validationOK' });
        const row = pickRow((await this.slips.mine(requestID, uid(res), param.ChargeID))['data'], 'slip');
        res.setHeader('Cache-Control', 'no-store');
        res.json(slipView(row, { forLink: false, withPayload: true }));
    }

    @Get('/fees/mine/charges/:ChargeID/slip/pdf')
    @Roles('user')
    @ApiBearerAuth()
    @ApiProduces('application/pdf')
    @ApiOkResponse({ description: 'The slip as a PDF (the letter in ?Lang=hr|en, the HUB-3A form with the barcode). The payer printed is the caller.' })
    @ApiNotAcceptableResponse({ description: 'Nothing to pay on it (117626); no default account (117624); the club takes no payments now (117627).' })
    async minePdf(@RequestID() requestID: string, @Param() param: SlipChargeParam, @Query() query: SlipLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/charges/:id/slip/pdf => validationOK' });
        const row = pickRow((await this.slips.mine(requestID, uid(res), param.ChargeID))['data'], 'slip');
        assertOpen(row);
        const lang = query.Lang ?? 'hr';
        sendPdf(res, await renderSlipsPdf(this.pdfs, [row], lang === 'hr' ? 'Uplatnica' : 'Payment slip', lang, zagrebToday()), slipFileName(row));
    }

    @Get('/fees/mine/charges/:ChargeID/slip/png')
    @Roles('user')
    @ApiBearerAuth()
    @ApiProduces('image/png')
    @ApiOkResponse({ description: 'The barcode alone as a PNG (Share to a banking app that reads a slip from a picture).' })
    @ApiNotAcceptableResponse({ description: 'As the PDF.' })
    async minePng(@RequestID() requestID: string, @Param() param: SlipChargeParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET fees/mine/charges/:id/slip/png => validationOK' });
        const row = pickRow((await this.slips.mine(requestID, uid(res), param.ChargeID))['data'], 'slip');
        assertOpen(row);
        sendBarcodePng(res, row, slipFileName(row).replace(/\.pdf$/, '.png'));
    }
}
