import { randomUUID } from 'crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PdfService } from '../../../common/pdf/pdf.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { dayText, periodWords } from '../slips/slipPdf';
import { centsText, type SlipRow } from '../slips/slipRules';
import { mailLangOf } from '../user/templates/mailChrome';
import { type DunningCard, dunningFileName, renderDunningPdf } from './dunningPdf';
import { DUNNING_MESSAGES_JOB, DUNNING_MESSAGES_PER_RUN, dunningMessage } from './dunningRules';
import { DunningService } from './dunning.service';
import { giveMeMailTemplateDunning } from './templates/dunningMail.template';

export { DUNNING_MESSAGES_JOB };

type Row = Record<string, unknown>;
export type MessageResult = 'sent' | 'alerted' | 'noEmail' | 'failed';

/**
 * THE REMINDERS' MESSAGES, NEVER INSIDE A REQUEST (task 15; SlipMailWorker's pattern, a minute job of the one jobs worker,
 * kicked by the daily step `dunning` right after it queued rows): DunningMessageClaim drops what changed since the run
 * (paid, cancelled, written off, paused, the club no longer active, the payer erased) and takes the queued rows BY
 * (payer, member, day) -- ONE MESSAGE PER PAYER AND CHILD. For each:
 *   - the text of its highest step, the club's or ours, IN THE PAYER'S LANGUAGE (dunningRules.ts dunningMessage);
 *   - a step that e-mails: the mail (kind 'fee_reminder') with ONE PDF attached -- the slips of its charges that are
 *     still open and, for an opomena, the member card (dunningPdf.ts); no address -> the alert instead (noEmail);
 *   - a step that pushes (or noEmail): ONE alert fee_reminder (RefID = the member) through DunningMessageDone, then
 *     the socket and the push (ClubsNotifyService.fanOut).
 * Only MemberPayersFill's payers ever have rows: never a child's own address, never a group chat. Nothing is retried
 * after a failed mail (the next step comes in its time); the treasurer sees it in "Poslano".
 */
@Injectable()
export class DunningMessageWorker implements OnModuleInit {
    private readonly logger = new Logger('DunningMessageWorker');
    private running = false;

    constructor(
        private readonly dunning: DunningService,
        private readonly jobs: JobsService,
        private readonly mail: MailService,
        private readonly pdfs: PdfService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: DUNNING_MESSAGES_JOB,
            label: 'Slanje podsjetnika i opomena platiteljima (samo aktivni klubovi)',
            run: ({ requestID }) => this.drain(requestID),
        });
    }

    /** Right after the daily step queued rows: best effort, never awaited by anybody. */
    kick(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        void this.drain(`dunningmsg-${String(Date.now())}`).catch((err: unknown) => {
            this.logger.warn({ message: `|reminders: kick failed: ${err instanceof Error ? err.message : String(err)}` });
        });
    }

    async drain(requestID: string): Promise<Record<MessageResult, number>> {
        const out: Record<MessageResult, number> = { sent: 0, alerted: 0, noEmail: 0, failed: 0 };
        if (this.running) return out;
        this.running = true;
        try {
            const items = pickSet((await this.dunning.messageClaim(requestID, DUNNING_MESSAGES_PER_RUN))['data'], 'items');
            const groups = new Map<string, Row[]>();
            for (const it of items) {
                const key = `${cellText(it['PayerUserID'])}:${cellText(it['MemberID'])}:${cellText(it['RunDay'])}`;
                const list = groups.get(key) ?? [];
                list.push(it);
                groups.set(key, list);
            }
            for (const rows of groups.values()) out[await this.one(requestID, rows)]++;
            if (items.length > 0) {
                this.logger.log({ requestID, message: `|reminders: ${String(out.sent)} mailed, ${String(out.alerted)} pushed, ${String(out.noEmail)} without an address, ${String(out.failed)} failed` });
            }
        } finally {
            this.running = false;
        }
        return out;
    }

    /** One message: the text, the mail with its PDF (when the step mails), then DunningMessageDone (the alert) and the push. */
    private async one(requestID: string, rows: Row[]): Promise<MessageResult> {
        const first = rows[0];
        const lang = mailLangOf(first['LangID']);
        const msg = dunningMessage(rows as never, lang);
        const address = cellText(first['Address']);
        const day = cellText(first['RunDay']).slice(0, 10);
        const mailRequestID = randomUUID();
        let result: MessageResult = msg.email ? (address ? 'failed' : 'noEmail') : 'alerted';
        if (msg.email && address) {
            try {
                const slips = msg.withSlip ? rows.filter((r) => cellText(r['SlipState']) === 'open') as SlipRow[] : [];
                let card: DunningCard | null = null;
                if (msg.withCard) {
                    const d = (await this.dunning.memberCard(requestID, Number(first['MemberID'])))['data'];
                    card = { member: pickRow(d, 'member') ?? {}, state: pickRow(d, 'state') ?? {}, ledger: pickSet(d, 'ledger') };
                }
                const firm = msg.step === 'warning' || msg.step === 'monthly';
                const items = rows.map((r) => ({
                    what: cellText(r['Kind']) === 'opening' ? (lang === 'hr' ? 'Početno stanje' : 'Opening balance')
                        : `${cellText(r['PlanName'])} · ${periodWords(cellText(r['Period']), lang)}`,
                    amount: `${centsText(Number(r['OpenCents'] ?? 0), lang)} €`,
                    due: dayText(r['DueDate'], lang),
                }));
                const html = giveMeMailTemplateDunning({ clubName: msg.club, member: msg.member, text: msg.text, firm, items, slips: slips.length > 0, card: !!card }, lang);
                const attachment = slips.length > 0 || card
                    ? { filename: dunningFileName(firm, lang, first['MemberName'], first['MemberSurname'], day),
                        content: await renderDunningPdf(this.pdfs, { slips, card }, lang, day, msg.subject), contentType: 'application/pdf' }
                    : undefined;
                const ok = await this.mail.sendThatMail(mailRequestID, address, msg.subject, htmlMailToTextMail(html), html, attachment, 'fee_reminder');
                result = ok ? 'sent' : 'failed';
            } catch (err) {
                this.logger.warn({ requestID, message: `|reminder mail (${String(rows.length)} charge(s)) failed: ${err instanceof Error ? err.message : String(err)}` });
            }
        }
        // The alert: the step pushes, or a mail was wanted and there is no address (the reminder still reaches the app).
        const alert = result !== 'failed' && (msg.push || result === 'noEmail');
        try {
            const ret = await this.dunning.messageDone(requestID, rows.map((r) => Number(r['SentID'])), result, alert,
                result === 'sent' || result === 'failed' ? mailRequestID : '', msg.alert);
            if (alert) this.notify.fanOut(requestID, ret);
        } catch (err) {
            this.logger.warn({ requestID, message: `|reminder not recorded: ${err instanceof Error ? err.message : String(err)}` });
        }
        return result;
    }
}
