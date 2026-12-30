import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PdfService } from '../../../common/pdf/pdf.service';
import type { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { type MailLang, mailLangOf } from '../user/templates/mailChrome';
import type { PlanNoticeDto, SubscriptionPaymentDto, SubscriptionPricesDto, SubscriptionSaveDto, SubscriptionSettingsDto } from './dto';
import { giveMeMailTemplatePlanNotice, giveMeMailTemplateSubscription, planNoticeSubject, subscriptionSubject } from './subscriptionMails';
import { renderSubscriptionSlipPdf, subscriptionSlipFileName, subscriptionSlipView } from './subscriptionSlip';

type Row = Record<string, unknown>;

/**
 * THE CLUB'S SUBSCRIPTION (task 84; PLAN §4.29): a record our staff keep by hand; nothing is charged and no invoice is issued. NO AUTHORISATION
 * HERE: SubscriptionStaffCheck for our staff, ClubSubscriptionGet for the president and the treasurer. "Today" is Zagreb's and always
 * comes from here, so a test can stand on another day.
 */
@Injectable()
export class SubscriptionsService {
    private readonly logger = new Logger(SubscriptionsService.name);

    constructor(
        private readonly db: DatabaseService,
        private readonly mail: MailService,
        private readonly config: ConfigService,
        private readonly pdfs: PdfService,
    ) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }
    private pageLink(): string { return `${this.config.get<IEnvConfigFixLinks>('fixLinks')?.klubLink ?? ''}/club/plan`; }

    // ---- our staff
    async list(r: string, staff: number): Promise<Row> {
        const d = (await this.call(r, 'AdminSubscriptionsList', [staff, zagrebToday()]))['data'];
        return {
            Today: zagrebToday(), BetaAllFree: Number(pickRow(d, 'flags')?.['BetaAllFree'] ?? 0), subscriptions: pickSet(d, 'subscriptions'), prices: pickSet(d, 'prices'),
            settings: Object.fromEntries(pickSet(d, 'settings').map((s) => [cellText(s['ConfigKey']), cellText(s['ConfigValue'])])),
        };
    }
    async due(r: string, staff: number, days: number): Promise<Row[]> {
        return pickSet((await this.call(r, 'AdminSubscriptionsDue', [staff, zagrebToday(), days]))['data'], 'due');
    }
    private one(ret: ReturnData): Row {
        const d = ret['data'];
        return { subscription: pickRow(d, 'subscriptions'), periods: pickSet(d, 'periods'), payments: pickSet(d, 'payments'), notices: pickSet(d, 'notices') };
    }
    async get(r: string, staff: number, clubID: number): Promise<Row> { return this.one(await this.call(r, 'AdminSubscriptionGet', [staff, clubID, zagrebToday()])); }
    async save(r: string, staff: number, clubID: number, b: SubscriptionSaveDto): Promise<Row> {
        return this.one(await this.call(r, 'AdminSubscriptionSave',
            [staff, clubID, zagrebToday(), b.PlanID, b.Courts, b.Pilot, b.FreeUntil, b.Period, b.AgreedCents, b.Note ?? '']));
    }
    async paymentAdd(r: string, staff: number, clubID: number, b: SubscriptionPaymentDto): Promise<Row> {
        return this.one(await this.call(r, 'AdminSubscriptionPaymentAdd',
            [staff, clubID, zagrebToday(), b.From, b.Periods, b.PaidOn, b.AmountCents, b.InvoiceNo ?? '', b.Note ?? '']));
    }
    async paymentCancel(r: string, staff: number, clubID: number, paymentID: number, reason: string): Promise<Row> {
        return this.one(await this.call(r, 'AdminSubscriptionPaymentCancel', [staff, clubID, zagrebToday(), paymentID, reason]));
    }
    async pricesSet(r: string, staff: number, b: SubscriptionPricesDto): Promise<Row> {
        await this.call(r, 'AdminSubscriptionPricesSet', [staff, zagrebToday(), b.ValidFrom, b.Tier1Max, b.Tier1Cents, b.Tier2Max, b.Tier2Cents, b.Tier3Cents, b.CourtCents, b.YearMonths]);
        return this.list(r, staff);
    }
    async settingsSet(r: string, staff: number, b: SubscriptionSettingsDto): Promise<Row> {
        await this.call(r, 'AdminSubscriptionSettingsSet', [staff, b.TrialDays, b.StartsOn, b.GraceDays, b.RemindBeforeDays, b.RemindAfterDays, b.Iban, b.Holder ?? '', b.Address ?? '']);
        return this.list(r, staff);
    }
    async planLoss(r: string, staff: number, day: string | null): Promise<Row> {
        const d = (await this.call(r, 'AdminPlanLossGet', [staff, zagrebToday(), day]))['data'];
        return { loss: pickSet(d, 'loss'), switch: pickRow(d, 'switch') };
    }
    /** Clubs told about the switch: with `mail` one mail to each president and treasurer; a club nobody could be mailed in stays "not told". */
    async planNotice(r: string, staff: number, b: PlanNoticeDto): Promise<{ clubs: number; mails: number; failed: number }> {
        const ret = await this.call(r, 'AdminPlanNoticeAdd', [staff, zagrebToday(), b.ClubIDs?.length ? JSON.stringify(b.ClubIDs) : null, b.FromDay, b.ToldOn ?? null, b.How, b.Note ?? '']);
        const notices = pickSet(ret['data'], 'notices');
        if (b.How === 'other') return { clubs: notices.length, mails: 0, failed: 0 };
        return this.mailOut(r, notices, pickSet(ret['data'], 'people'), (n, lang) => ({
            subject: planNoticeSubject(lang, cellText(n['ClubName'])),
            html: giveMeMailTemplatePlanNotice({
                clubName: cellText(n['ClubName']), fromDay: cellText(n['FromDay']), losesUprava: Number(n['LosesUprava']) === 1, losesCourts: Number(n['LosesCourts']) === 1, link: this.pageLink(),
            }, lang),
        }));
    }

    // ---- the club: the president and the treasurer
    async mine(r: string, userID: number, clubID: number): Promise<Row> {
        const d = (await this.call(r, 'ClubSubscriptionGet', [userID, clubID, zagrebToday()]))['data'];
        return { subscription: pickRow(d, 'subscription'), features: pickSet(d, 'features'), payments: pickSet(d, 'payments'), slip: subscriptionSlipView(pickRow(d, 'slip')) };
    }
    async slipPdf(r: string, userID: number, clubID: number, lang: 'hr' | 'en'): Promise<{ pdf: Buffer; name: string } | null> {
        const today = zagrebToday();
        const slip = pickRow((await this.call(r, 'ClubSubscriptionGet', [userID, clubID, today]))['data'], 'slip') ?? null;
        const pdf = await renderSubscriptionSlipPdf(this.pdfs, slip, lang, today);
        return pdf ? { pdf, name: subscriptionSlipFileName(slip) } : null;
    }

    // ---- the daily step
    async daily(r: string, day: string): Promise<{ started: number; kept: number; clubs: number; mails: number; failed: number }> {
        const s = pickRow((await this.call(r, 'SubscriptionsDaily', [day]))['data'], 'summary') ?? {};
        const ret = await this.call(r, 'SubscriptionRemindClaim', [0, day]);
        const out = await this.mailOut(r, pickSet(ret['data'], 'notices'), pickSet(ret['data'], 'people'), (n, lang) => ({
            subject: subscriptionSubject(lang, cellText(n['ClubName'])),
            html: giveMeMailTemplateSubscription({
                clubName: cellText(n['ClubName']), kind: n['Kind'] === 'after' ? 'after' : 'before', covered: n['Covered'] === 'paid' ? 'paid' : 'free', due: Number(n['Due']) === 1,
                until: cellText(n['CoveredUntil']), openUntil: cellText(n['OpenUntil']), period: n['Period'] === 'year' ? 'year' : 'month',
                nextFrom: cellText(n['NextFrom']), nextUntil: cellText(n['NextUntil']), cents: Number(n['AmountCents'] ?? 0), link: this.pageLink(),
            }, lang),
        }));
        return { started: Number(s['Started'] ?? 0), kept: Number(s['Kept'] ?? 0), ...out };
    }

    /** One notice after another; how many mails of each went out is written back (none = the notice is taken back). */
    private async mailOut(r: string, notices: Row[], people: Row[], make: (n: Row, lang: MailLang) => { subject: string; html: string }): Promise<{ clubs: number; mails: number; failed: number }> {
        const out = { clubs: 0, mails: 0, failed: 0 };
        for (const n of notices) {
            const id = Number(n['NoticeID']);
            let mails = 0;
            for (const u of people.filter((x) => Number(x['NoticeID']) === id)) {
                const m = make(n, mailLangOf(u['LangID']));
                const ok = await this.mail.sendThatMail(r, cellText(u['Email']), m.subject, htmlMailToTextMail(m.html), m.html, undefined, 'subscription').catch(() => false);
                if (ok) mails++; else out.failed++;
            }
            await this.call(r, 'SubscriptionNoticeDone', [id, mails]);
            out.mails += mails;
            if (mails > 0) out.clubs++;
        }
        return out;
    }
}
