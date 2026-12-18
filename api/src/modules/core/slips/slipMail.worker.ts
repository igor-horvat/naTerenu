import { randomUUID } from 'crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PdfService, pdfFileName } from '../../../common/pdf/pdf.service';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { mailLangOf } from '../user/templates/mailChrome';
import { dayText, periodWords, renderSlipsPdf, slipFileName } from './slipPdf';
import { SLIP_MAILS_PER_RUN, centsText, memberShort, newSlipToken, periodSlash, slipAlertMessage, type SlipRow } from './slipRules';
import { SlipsService } from './slips.service';
import { giveMeMailTemplateSlip, slipMailSubject } from './templates/slipMail.template';

/** The jobs worker's minute job: the queued slips. */
export const SLIP_MAILS_JOB = 'slip-mails';

/**
 * THE SLIPS' MAILS, NEVER INSIDE A REQUEST (task 13; PLAN §4.4 step 4; MemberInviteWorker's pattern, a minute job of the
 * one jobs worker): SlipMailClaim takes the queued slips OF ACTIVE CLUBS WITH A DEFAULT ACCOUNT, BY PAYER AND MEMBER, and
 * for each pair this makes ONE MAIL: a token per slip (made HERE, mailed once as <web>/u/<token>, never stored -- only
 * its hash, by SlipMailDone), the PDF with every slip of the pair ATTACHED (the letter in the payer's language), and the
 * mail through MailService (kind 'slip'; the mail log keeps the attachment's name and strips the link's token). Then
 * SlipMailDone writes the alert slip_new and this sends it on the socket and as a push (ClubsNotifyService.fanOut). A
 * payer with no address gets the alert and the push only (noEmail). A club in setup has nothing queued (SlipsMakeForCharge
 * makes no slip there), and a club that stopped being active keeps its rows queued. `kick()` runs it right after an
 * issue, so nobody waits for the next minute.
 */
@Injectable()
export class SlipMailWorker implements OnModuleInit {
    private readonly logger = new Logger('SlipMailWorker');
    private running = false;

    constructor(
        private readonly slips: SlipsService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly pdfs: PdfService,
        private readonly config: ConfigService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: SLIP_MAILS_JOB,
            label: 'Slanje uplatnica platiteljima (samo aktivni klubovi sa žiro računom)',
            run: ({ requestID }) => this.drain(requestID),
        });
    }

    /** Right after charges were issued or "Pošaljite neposlane": best effort, never awaited by the request. */
    kick(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        void this.drain(`slipmails-${String(Date.now())}`).catch((err: unknown) => {
            this.logger.warn({ message: `|slip mails: kick failed: ${err instanceof Error ? err.message : String(err)}` });
        });
    }

    async drain(requestID: string): Promise<{ sent: number; noEmail: number; failed: number }> {
        const out = { sent: 0, noEmail: 0, failed: 0 };
        if (this.running) return out;
        this.running = true;
        try {
            const items = pickSet((await this.slips.mailClaim(requestID, SLIP_MAILS_PER_RUN))['data'], 'items');
            // One mail per (payer, member), in the claim's order.
            const pairs = new Map<string, SlipRow[]>();
            for (const it of items) {
                const key = `${cellText(it['PayerUserID'])}:${cellText(it['MemberID'])}`;
                const list = pairs.get(key) ?? [];
                list.push(it);
                pairs.set(key, list);
            }
            for (const rows of pairs.values()) {
                const result = await this.one(requestID, rows);
                out[result]++;
            }
            if (items.length > 0) {
                this.logger.log({ requestID, message: `|slip mails: ${String(out.sent)} sent, ${String(out.noEmail)} without an address, ${String(out.failed)} failed` });
            }
        } finally {
            this.running = false;
        }
        return out;
    }

    /** One mail: the tokens, the PDF, the mail, then SlipMailDone (the hashes, the alert) and the push. */
    private async one(requestID: string, rows: SlipRow[]): Promise<'sent' | 'noEmail' | 'failed'> {
        const first = rows[0];
        const lang = mailLangOf(first['LangID']);
        const email = cellText(first['Email']);
        const clubName = cellText(first['ClubName']);
        const member = memberShort(first['MemberName'], first['MemberSurname']);
        const total = rows.reduce((s, r) => s + Number(r['OpenCents'] ?? 0), 0);
        const mailRequestID = randomUUID();
        const base = this.config.get<IEnvConfigFixLinks>('fixLinks')!.slipLink;
        const tokens = rows.map(() => newSlipToken());
        let result: 'sent' | 'noEmail' | 'failed' = 'noEmail';
        if (email) {
            result = 'failed';
            try {
                const items = rows.map((r, i) => ({
                    what: cellText(r['Kind']) === 'opening'
                        ? (lang === 'hr' ? 'Početno stanje' : 'Opening balance')
                        : `${cellText(r['PlanName'])} · ${periodWords(cellText(r['Period']), lang)}`,
                    amount: `${centsText(Number(r['OpenCents'] ?? 0), lang)} €`,
                    due: dayText(r['DueDate'], lang),
                    link: base + tokens[i].token,
                }));
                const input = { clubName, member, items };
                const pdf = await renderSlipsPdf(this.pdfs, rows, lang === 'hr' ? 'Uplatnica' : 'Payment slip', lang, zagrebToday());
                const fileName = rows.length === 1 ? slipFileName(first)
                    : pdfFileName(`Uplatnice-${member.replace(/\./g, '')}-${cellText(first['Period']).slice(4, 6)}-${cellText(first['Period']).slice(0, 4)}`);
                const html = giveMeMailTemplateSlip(input, lang);
                const ok = await this.mail.sendThatMail(mailRequestID, email, slipMailSubject(input, periodSlash(cellText(first['Period'])), lang),
                    htmlMailToTextMail(html), html, { filename: fileName, content: pdf, contentType: 'application/pdf' }, 'slip');
                result = ok ? 'sent' : 'failed';
            } catch (err) {
                this.logger.warn({ requestID, message: `|slip mail (${String(rows.length)} slip(s)) failed: ${err instanceof Error ? err.message : String(err)}` });
            }
        }
        try {
            const ret = await this.slips.mailDone(requestID,
                rows.map((r, i) => ({ SlipID: Number(r['SlipID']), Hash: result === 'sent' ? tokens[i].hash : '' })),
                result, mailRequestID, slipAlertMessage(clubName, member, total, lang));
            if (result !== 'failed') this.notify.fanOut(requestID, ret);
        } catch (err) {
            this.logger.warn({ requestID, message: `|slip mail not recorded: ${err instanceof Error ? err.message : String(err)}` });
        }
        return result;
    }
}
