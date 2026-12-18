import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { isDailyStepName } from '../../../common/jobs/jobs.service';
import { MAIL_KINDS } from '../../../common/mails/mailLog';
import { OWES_LONG_DAYS } from '../fees/feeRules';
import { DunningPauseDto, DunningStepsDto } from './dto';
import {
    DUNNING_DEFAULTS, DUNNING_MESSAGES_JOB, DUNNING_STEP, DUNNING_PLACEHOLDERS, DUNNING_STEP_KEYS, DUNNING_TEXTS, DUNNING_TEXT_MAX, STATEMENT_MAX_AGE_DAYS, STEP_DAYS_RANGE, candidateStatus,
    checkSteps, debtorsCells, dunningMessage, effectiveSteps, renderDunningText, statementStop, stepFor, unknownPlaceholders,
} from './dunningRules';
import { giveMeMailTemplateDunning } from './templates/dunningMail.template';

/**
 * REMINDERS (task 15; PLAN §4.6, §5.5, §5.11, §9 question 22): the rules as pure functions, and the procs HELD TO THEM by
 * reading their SQL (no database here: dunning.db.spec.ts runs the steps, the stops, once per step, who receives and the
 * language on the local one; bin/e2eTask15.sh the whole flow through the API with the job's day as a parameter).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const dun = (name: string): string => proc('Dunning', name);
const table = (f: string): string => strip(readFileSync(join(API, 'mysql/tables', f), 'utf8'));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);

describe('THE STEPS: the plan\'s defaults, one place in SQL and its twin', () => {
    it('3 days before (push), 7 after (push + mail + slip), 21 after (mail + slip + card), then every 30 days -- the same in DunningStepsFill', () => {
        expect(DUNNING_DEFAULTS).toEqual({
            before:  { Enabled: 1, Days: -3, Push: 1, Email: 0, WithSlip: 0, WithCard: 0 },
            after:   { Enabled: 1, Days: 7,  Push: 1, Email: 1, WithSlip: 1, WithCard: 0 },
            warning: { Enabled: 1, Days: 21, Push: 0, Email: 1, WithSlip: 1, WithCard: 1 },
            monthly: { Enabled: 1, Days: 30, Push: 0, Email: 1, WithSlip: 1, WithCard: 1 },
        });
        const sql = dun('DunningStepsFill');
        const rows = [...sql.matchAll(/SELECT '(before|after|warning|monthly)'(?: COLLATE utf8mb4_unicode_ci AS `StepKey`)?,\s*(\d)(?: AS `Ord`)?,\s*(\d)(?: AS `Enabled`)?,\s*(-?\d+)(?: AS `Days`)?,\s*(\d)(?: AS `Push`)?,\s*(\d)(?: AS `Email`)?,\s*(\d)(?: AS `WithSlip`)?,\s*(\d)/g)]
            .map((m) => [m[1], { Enabled: Number(m[3]), Days: Number(m[4]), Push: Number(m[5]), Email: Number(m[6]), WithSlip: Number(m[7]), WithCard: Number(m[8]) }]);
        expect(Object.fromEntries(rows)).toEqual(DUNNING_DEFAULTS);
        expect(effectiveSteps().warning.Days).toBe(21);
    });

    it('"OWES LONG" (the coach\'s icon) is the club\'s warning step: the view\'s default, feeRules\' and the step\'s are one number', () => {
        expect(OWES_LONG_DAYS).toBe(DUNNING_DEFAULTS.warning.Days);
        const v = table('247_MemberFeeState.sql');
        expect(v).toMatch(new RegExp(`IFNULL\\(ds\\.\`Days\`, ${String(DUNNING_DEFAULTS.warning.Days)}\\) DAY THEN 'bad'`));
        expect(v).toMatch(new RegExp(`CAST\\(IFNULL\\(ds\\.\`Days\`, ${String(DUNNING_DEFAULTS.warning.Days)}\\) AS SIGNED\\) AS \`OwesLongDays\``));
    });

    it('a club\'s steps are checked before they are saved: ranges, the order, a channel, the texts\' placeholders and length; the proc checks the ranges again', () => {
        const d = DUNNING_STEP_KEYS.map((k) => ({ StepKey: k, ...DUNNING_DEFAULTS[k], TextHr: null, TextEn: null }));
        expect(checkSteps(d)).toBeNull();
        expect(checkSteps([])).toBe('count');
        expect(checkSteps([{ ...d[0], StepKey: 'later' as never }])).toBe('stepKey');
        expect(checkSteps([d[1], d[1]])).toBe('stepKey');
        expect(checkSteps([{ ...d[0], Days: 0 }])).toBe('days');
        expect(checkSteps([{ ...d[0], Days: -15 }])).toBe('days');
        expect(checkSteps([{ ...d[1], Days: 61 }])).toBe('days');
        expect(checkSteps([{ ...d[3], Days: 6 }])).toBe('days');
        expect(checkSteps([{ ...d[2], Days: 7.5 }])).toBe('days');
        expect(checkSteps([{ ...d[0], Push: 2 }])).toBe('switch');
        expect(checkSteps([{ ...d[0], Push: 0, Email: 0 }])).toBe('channel');
        expect(checkSteps([{ ...d[0], Enabled: 0, Push: 0, Email: 0 }])).toBeNull();          // a step that is off needs no channel
        expect(checkSteps([{ ...d[2], Days: 7 }])).toBe('order');                              // the warning not after "after" (7)
        expect(checkSteps([{ ...d[1], Days: 30 }])).toBe('order');                             // "after" past the club's warning (21)
        expect(checkSteps([{ ...d[1], Days: 30 }, { ...d[2], Days: 45 }])).toBeNull();
        expect(checkSteps([{ ...d[1], TextHr: 'Dug {{member}}: {{iznos}}' }])).toBe('placeholder');
        expect(checkSteps([{ ...d[1], TextEn: 'x'.repeat(DUNNING_TEXT_MAX + 1) }])).toBe('text');
        expect(checkSteps([{ ...d[1], TextHr: '{{club}} {{member}} {{amount}} {{due}}', TextEn: '' }])).toBeNull();
        expect(unknownPlaceholders('{{ club }} {{amount}} {{x}}')).toEqual(['x']);
        const save = dun('ClubDunningStepsSave');
        for (const k of DUNNING_STEP_KEYS) {
            const [lo, hi] = STEP_DAYS_RANGE[k];
            expect(save).toContain(`(s.\`StepKey\` = '${k}' AND (s.\`Days\` < ${String(lo)} OR s.\`Days\` > ${String(hi)}))`);
        }
        expect(save).toMatch(/OR \(s\.`Enabled` = 1 AND s\.`Push` = 0 AND s\.`Email` = 0\)\);/);
        expect(save).toMatch(/IF mybad > 0 OR mywarning <= myafter THEN/);
        expect(save).toMatch(/IF mypres = 0 AND mytreas = 0 THEN\s+SELECT 117002 AS exit_code; LEAVE MyProc;\s+END IF;\s+CALL `ClubWriteCheck`\(_ClubID, mycode\);/);
        expect(codes(plainToInstance(DunningStepsDto, { Steps: [] }))).toContain('42127');
        expect(codes(plainToInstance(DunningStepsDto, { Steps: d }))).toEqual([]);
    });
});

describe('THE STEP A CHARGE HAS REACHED (DunningCandidatesFill = stepFor)', () => {
    const s = effectiveSteps();
    it('the highest step reached that is on; "before" only before the due date and for a charge issued before its window', () => {
        const at = (days: number, entry = -10) => stepFor(s, days, entry);
        expect(at(-5)).toBeNull();
        expect(at(-3)).toEqual({ StepKey: 'before', Round: 0 });
        expect(at(-1)).toEqual({ StepKey: 'before', Round: 0 });
        expect(at(-2, -2)).toBeNull();                                   // issued inside the window: its slip just went
        expect(at(-3, -3)).toBeNull();
        expect(at(0)).toBeNull();
        expect(at(6)).toBeNull();
        expect(at(7)).toEqual({ StepKey: 'after', Round: 0 });
        expect(at(20)).toEqual({ StepKey: 'after', Round: 0 });
        expect(at(21)).toEqual({ StepKey: 'warning', Round: 0 });
        expect(at(50)).toEqual({ StepKey: 'warning', Round: 0 });
        expect(at(51)).toEqual({ StepKey: 'monthly', Round: 1 });
        expect(at(80)).toEqual({ StepKey: 'monthly', Round: 1 });
        expect(at(81)).toEqual({ StepKey: 'monthly', Round: 2 });
        // a step that is off is skipped, never replaced by a lower one at its distance
        const off = effectiveSteps([{ StepKey: 'warning', Enabled: 0 }, { StepKey: 'before', Enabled: 0 }]);
        expect(stepFor(off, 25, -10)).toEqual({ StepKey: 'after', Round: 0 });
        expect(stepFor(off, -2, -10)).toBeNull();
        expect(stepFor(off, 51, -10)).toEqual({ StepKey: 'monthly', Round: 1 });          // monthly counts from the warning's day even when it is off
    });

    it('the SQL says the same, in the same order', () => {
        const c = dun('DunningCandidatesFill');
        expect(c).toMatch(/CASE WHEN mym_on = 1 AND DATEDIFF\(_Day, c\.`DueDate`\) >= myw_days \+ mym_days THEN 'monthly'\s+WHEN myw_on = 1 AND DATEDIFF\(_Day, c\.`DueDate`\) >= myw_days THEN 'warning'\s+WHEN mya_on = 1 AND DATEDIFF\(_Day, c\.`DueDate`\) >= mya_days THEN 'after'\s+WHEN myb_on = 1 AND DATEDIFF\(_Day, c\.`DueDate`\) >= myb_days AND DATEDIFF\(_Day, c\.`DueDate`\) < 0\s+AND c\.`EntryDate` < c\.`DueDate` \+ INTERVAL myb_days DAY THEN 'before'/);
        expect(c).toMatch(/SET t\.`Round` = IF\(t\.`StepKey` = 'monthly', FLOOR\(\(t\.`Days` - myw_days\) \/ mym_days\), 0\)/);
        // only what is owed: open / partly fees and opening debts with something open
        expect(c).toMatch(/WHERE c\.`ClubID` = _ClubID AND c\.`Kind` IN \('fee', 'opening'\) AND c\.`Status` IN \('open', 'partly'\)\s+AND c\.`AmountCents` > c\.`PaidCents`/);
    });
});

describe('THE STOPS (PLAN §4.6 step 2)', () => {
    it('the club: not active (ClubSendCheck), no statement with a bank account, the last import more than 10 days old', () => {
        expect(STATEMENT_MAX_AGE_DAYS).toBe(10);
        expect(statementStop(117009, 1, '2026-11-12', '2026-11-12')).toBe('notActive');
        expect(statementStop(117004, 0, null, '2026-11-12')).toBe('notActive');
        expect(statementStop(0, 1, null, '2026-11-12')).toBe('noStatement');
        expect(statementStop(0, 0, null, '2026-11-12')).toBe('');                 // cash only: nothing to import
        expect(statementStop(0, 1, '2026-11-02', '2026-11-12')).toBe('');         // 10 days: still fresh
        expect(statementStop(0, 1, '2026-11-01', '2026-11-12')).toBe('statementOld');
        const c = dun('DunningCandidatesFill');
        expect(c).toMatch(/CALL `ClubSendCheck`\(_ClubID, 'parents', mysend\);/);
        expect(c).toMatch(/SET mystop = CASE WHEN IFNULL\(mysend, 117009\) <> 0 THEN 'notActive'\s+WHEN myaccounts > 0 AND mylast IS NULL THEN 'noStatement'\s+WHEN myaccounts > 0 AND myage > 10 THEN 'statementOld'/);
        expect(c).toMatch(/SET mylast = \(SELECT MAX\(s\.`ImportedAt`\) FROM `BankStatements` s WHERE s\.`ClubID` = _ClubID\);/);
    });

    it('a charge: sent at that step, the club stopped, the member paused, a payment that day, nobody to send to -- in this order', () => {
        const base = { sent: false, stop: '' as const, paused: false, paidToday: false, hasPayer: true };
        expect(candidateStatus(base)).toBe('due');
        expect(candidateStatus({ ...base, sent: true, stop: 'statementOld' })).toBe('sent');
        expect(candidateStatus({ ...base, stop: 'statementOld', paused: true })).toBe('stopped');
        expect(candidateStatus({ ...base, paused: true, paidToday: true })).toBe('paused');
        expect(candidateStatus({ ...base, paidToday: true, hasPayer: false })).toBe('paidToday');
        expect(candidateStatus({ ...base, hasPayer: false })).toBe('noPayer');
        const c = dun('DunningCandidatesFill');
        expect(c).toMatch(/SET t\.`Status` = CASE\s+WHEN EXISTS \(SELECT 1 FROM `DunningSent` s WHERE s\.`ChargeID` = t\.`ChargeID` AND s\.`StepKey` = t\.`StepKey` AND s\.`Round` = t\.`Round`\) THEN 'sent'\s+WHEN mystop <> '' THEN 'stopped'\s+WHEN t\.`PauseUntil` IS NOT NULL THEN 'paused'\s+WHEN EXISTS \(SELECT 1 FROM `PaymentAllocations` a LEFT JOIN `Payments` p ON p\.`PaymentID` = a\.`PaymentID`\s+WHERE a\.`ChargeID` = t\.`ChargeID` AND a\.`Status` = 'active' AND \(DATE\(a\.`CreatedAt`\) >= _Day OR p\.`PaidOn` >= _Day\)\) THEN 'paidToday'\s+ELSE 'due' END;/);
        expect(c).toMatch(/SET t\.`Status` = 'noPayer'\s+WHERE t\.`Status` = 'due' AND h\.`MemberID` IS NULL;/);
        // a pause holds from its first to its last day, unless ended
        expect(c).toMatch(/WHERE p\.`MemberID` = t\.`MemberID` AND p\.`EndedAt` IS NULL AND p\.`FromDate` <= _Day AND p\.`Until` >= _Day/);
    });

    it('the run takes only active clubs and sends nothing itself; the worker drops what changed since (paid, cancelled, paused, not active, payer gone)', () => {
        const r = dun('DunningRun');
        expect(r).toMatch(/WHERE c\.`Status` = 'active' AND \(IFNULL\(_ClubID, 0\) = 0 OR c\.`ClubID` = _ClubID\)/);
        expect(r).toMatch(/IF mystop <> '' THEN\s+SET mystopped = mystopped \+ 1;/);
        expect(r).not.toMatch(/Notifications|MailLog/);
        const w = dun('DunningMessageClaim');
        expect(w).toMatch(/SET s\.`State` = 'dropped',/);
        expect(w).toMatch(/WHERE s\.`State` = 'queued'\s+AND \(s\.`PayerUserID` IS NULL OR c\.`Status` NOT IN \('open', 'partly'\) OR c\.`PaidCents` >= c\.`AmountCents` OR k\.`Status` <> 'active'\s+OR EXISTS \(SELECT 1 FROM `DunningPauses` p/);
    });
});

describe('ONCE PER STEP, AND TO WHOM (PLAN §4.6 steps 2 and 5)', () => {
    it('a (charge, step, round) with any row is never sent again: the candidates say "sent", the INSERT checks again under the club\'s lock, the unique key is the net', () => {
        const r = dun('DunningRun');
        expect(r).toMatch(/SELECT 1 INTO @mylock FROM `Clubs` WHERE `ClubID` = myclub FOR UPDATE;/);
        expect(r).toMatch(/INSERT IGNORE INTO `DunningSent`/);
        expect(r).toMatch(/AND NOT EXISTS \(SELECT 1 FROM `DunningSent` s WHERE s\.`ChargeID` = t\.`ChargeID` AND s\.`StepKey` = t\.`StepKey` AND s\.`Round` = t\.`Round`\);/);
        expect(table('248_DunningSent.sql')).toMatch(/UNIQUE KEY `UK_DunningSent_Once` \(`ChargeID`, `StepKey`, `Round`, `PayerUserID`\)/);
    });

    it('the rows go to MemberPayersFill\'s payers only -- never the child\'s own address, never the club\'s typed contacts, never a chat', () => {
        const c = dun('DunningCandidatesFill');
        expect(c).toMatch(/CALL `MemberPayersFill`\(mymember\);\s+INSERT INTO `tmpDunningPayers` \(`MemberID`, `UserID`, `Via`\) SELECT mymember, p\.`UserID`, p\.`Via` FROM `tmpMemberPayers` p;/);
        expect(dun('DunningRun')).toMatch(/INNER JOIN `tmpDunningPayers` p ON p\.`MemberID` = t\.`MemberID`\s+WHERE t\.`Status` = 'due'/);
        for (const name of ['DunningCandidatesFill', 'DunningRun', 'DunningMessageClaim', 'DunningMessageDone']) {
            expect({ name, contacts: /MemberContacts|Conversation|ChatMessage/.test(dun(name)) }).toEqual({ name, contacts: false });
        }
        // MemberPayersFill: a minor's own account is never a payer
        expect(proc('Claims', 'MemberPayersFill')).toMatch(/SET myadult = IF\(mypersonuser IS NOT NULL AND mybirth IS NOT NULL AND TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) >= 18, 1, 0\);/);
    });
});

describe('THE TEXTS AND THE MESSAGE: the club\'s or ours, in the receiver\'s language', () => {
    const row = (step: string, cents: number, due: string, extra: Record<string, unknown> = {}) => ({
        StepKey: step, OpenCents: cents, DueDate: due, ClubName: 'NK Primjer', MemberName: 'Luka', MemberSurname: 'Horvat', Push: 1, Email: 1, WithSlip: 1, WithCard: 0, ...extra,
    });

    it('our templates: every step in hr and en, only our placeholders, all four used, gentle ones say "already paid? ignore it", the push steps fit an alert', () => {
        for (const k of DUNNING_STEP_KEYS) {
            for (const lang of ['hr', 'en'] as const) {
                const t = DUNNING_TEXTS[k][lang];
                expect({ k, lang, unknown: unknownPlaceholders(t) }).toEqual({ k, lang, unknown: [] });
                for (const p of DUNNING_PLACEHOLDERS) expect({ k, lang, p, has: t.includes(`{{${p}}}`) }).toEqual({ k, lang, p, has: true });
                expect(t.length).toBeLessThanOrEqual(DUNNING_TEXT_MAX);
                expect(t).not.toMatch(/privitk|attached/i);              // the mail says what it really carries
            }
        }
        expect(DUNNING_TEXTS.before.hr).toMatch(/Ako ste već platili, zanemarite/);
        expect(DUNNING_TEXTS.after.hr).toMatch(/Ako ste platili u posljednjih nekoliko dana, zanemarite/);
        expect(DUNNING_TEXTS.before.en).toMatch(/If you have already paid, please ignore/);
        for (const k of ['before', 'after'] as const) {
            for (const lang of ['hr', 'en'] as const) {
                const t = renderDunningText(DUNNING_TEXTS[k][lang], { club: 'Nogometni klub Primjer Zagreb', member: 'Luka H.', amount: '1.234,00 €', due: '15. 11. 2026.' });
                expect({ k, lang, len: t.length <= 255 }).toEqual({ k, lang, len: true });
            }
        }
    });

    it('one message: the HIGHEST step\'s text, the open amount of its charges, the oldest due date, in the payer\'s language; the club\'s own text wins', () => {
        const hr = dunningMessage([row('before', 2000, '2026-11-15'), row('after', 3500, '2026-10-31')], 'hr');
        expect(hr.step).toBe('after');
        expect(hr.text).toBe('Podsjetnik iz kluba NK Primjer: članarina za Luka H. (55,00 €) dospjela je 31. 10. 2026., a uplatu još nismo zaprimili. Ako ste platili u posljednjih nekoliko dana, zanemarite ovu poruku.');
        expect(hr.subject).toBe('Podsjetnik: NK Primjer · Luka H. · 55,00 €');
        const en = dunningMessage([row('warning', 123456, '2026-10-01', { Push: 0, WithCard: 1 })], 'en');
        expect(en.text).toBe('Overdue notice from NK Primjer: 1,234.56 € for Luka H. is overdue and unpaid (the oldest since 1 Oct 2026). Please pay as soon as you can. If this is a mistake or you need to agree on a payment plan, please contact the club\'s treasurer.');
        expect(en.subject).toBe('Overdue notice: NK Primjer · Luka H. · 1,234.56 €');
        expect([en.push, en.email, en.withSlip, en.withCard]).toEqual([false, true, true, true]);
        const own = dunningMessage([row('after', 3500, '2026-10-31', { TextHr: 'Dragi roditelji, {{member}} duguje {{amount}} od {{due}}. {{club}}', TextEn: null })], 'hr');
        expect(own.text).toBe('Dragi roditelji, Luka H. duguje 35,00 € od 31. 10. 2026.. NK Primjer');
        expect(dunningMessage([row('after', 3500, '2026-10-31', { TextHr: 'Samo hrvatski' })], 'en').text).toMatch(/^A reminder from NK Primjer/);
        const long = dunningMessage([row('warning', 100, '2026-10-01', { TextHr: 'x'.repeat(400) })], 'hr');
        expect(long.alert.length).toBe(255);
        expect(long.alert.endsWith('…')).toBe(true);
    });

    it('the mail: the text escaped, the charges, what is attached named only when it is, in the payer\'s language', () => {
        const m = { clubName: 'NK <Primjer>', member: 'Luka H.', text: 'Dug <b>35 €</b>', firm: true, items: [{ what: 'Trenarina U11 · studeni 2026.', amount: '35,00 €', due: '15. 11. 2026.' }], slips: true, card: true };
        const hr = giveMeMailTemplateDunning(m, 'hr');
        expect(hr).toContain('Dug &lt;b&gt;35 €&lt;/b&gt;');
        expect(hr).toContain('U privitku (PDF): uplatnica i kartica člana.');
        expect(hr).toContain('Opomena');
        const en = giveMeMailTemplateDunning({ ...m, slips: false, card: false, firm: false }, 'en');
        expect(en).not.toContain('Attached');
        expect(en).toContain('Reminder');
        expect(MAIL_KINDS).toContain('fee_reminder');
    });
});

describe('WHO SEES WHAT, THE EXCEL, THE DTOs, THE JOBS', () => {
    it('the debtors by role: full (amounts, the last reminder, the pause and its reason), owes (names), icon (FeeState of my groups)', () => {
        const d = dun('ClubDebtorsList');
        expect(d).toMatch(/SET myview = IF\(mypres = 1 OR mytreas = 1, 'full', IF\(mysec = 1, 'owes', 'icon'\)\);/);
        const owes = d.slice(d.indexOf("ELSEIF myview = 'owes' THEN"), d.indexOf('    ELSE\n'));
        const iconAll = d.slice(d.indexOf('    ELSE\n'));
        const icon = iconAll.slice(0, iconAll.indexOf('FROM `MemberFeeState`'));
        for (const f of ['BalanceCents', 'OverdueCents', 'Reason', 'Until', 'RunDay', 'DunningSent']) {
            expect({ f, owes: owes.includes(f) }).toEqual({ f, owes: false });
        }
        expect(owes).toMatch(/1 AS `Owes`/);
        for (const f of ['BalanceCents', 'OverdueCents', 'Reason', 'MemberNo', 'LeftDate']) expect({ f, icon: icon.includes(`\`${f}\``) }).toEqual({ f, icon: false });
        expect(iconAll).toMatch(/r\.`UserID` = _UserID AND r\.`ClubID` = _ClubID AND r\.`Active` = 1/);
        // the pause's reason only in the treasurer's and president's answers
        expect(dun('ClubDunningGet')).toMatch(/IF mypres = 0 AND mytreas = 0 THEN\s+SELECT 117002 AS exit_code;/);
        expect(dun('ClubDunningSentList')).toMatch(/IF mypres = 0 AND mytreas = 0 THEN\s+SELECT 117002 AS exit_code;/);
        expect(FORBIDDEN_EXIT_CODES.has(117661)).toBe(true);
    });

    it('the Excel: a cell that starts with = + - @ is text; the pause\'s reason is never in it', () => {
        const cells = debtorsCells([
            { MemberNo: 7, Name: 'Luka', Surname: '=HYPERLINK("http://x")', Groups: '+U11', BalanceCents: 5500, OverdueCents: 3500, OldestOverdue: '2026-10-15',
                DaysOverdue: 28, FeeState: 'bad', LastReminderDay: '2026-11-05', LastReminderStep: 'warning', Reminders: 2, PauseUntil: null, PauseReason: 'Socijalni slučaj', LeftDate: null },
        ]);
        expect(cells.rows[0][1]).toBe('\'=HYPERLINK("http://x") Luka');
        expect(cells.rows[0][2]).toBe('\'+U11');
        expect(cells.rows[0].slice(3, 10)).toEqual(['55,00', '35,00', '15. 10. 2026.', '28', 'da', '5. 11. 2026.', 'opomena']);
        expect(JSON.stringify(cells)).not.toContain('Socijalni');
        expect(cells.header).not.toContain('Razlog');
    });

    it('a pause needs an end day and a reason (42128)', () => {
        expect(codes(plainToInstance(DunningPauseDto, { Until: '2026-12-31', Reason: 'Dogovor' }))).toEqual([]);
        expect(codes(plainToInstance(DunningPauseDto, { Until: '31.12.2026', Reason: 'Dogovor' }))).toContain('42128');
        expect(codes(plainToInstance(DunningPauseDto, { Until: '2026-12-31', Reason: 'x' }))).toContain('42128');
        expect(dun('ClubDunningPauseSet')).toMatch(/IF _Until IS NULL OR _Until <= mytoday OR _Until > mytoday \+ INTERVAL 366 DAY/);
    });

    it('the daily step and the minute job have names the worker takes', () => {
        expect(DUNNING_STEP).toBe('dunning');
        expect(DUNNING_MESSAGES_JOB).toBe('dunning-messages');
        expect(isDailyStepName(DUNNING_STEP) && isDailyStepName(DUNNING_MESSAGES_JOB)).toBe(true);
    });

    it('export and erase know the three tables', () => {
        const erase = proc('Users', 'AdminUserErase');
        const exp = proc('Users', 'UserDataExportGet');
        for (const t of ['DunningSent', 'DunningPauses', 'DunningSteps']) {
            expect({ t, erase: erase.includes(`\`${t}\``), exp: exp.includes(`\`${t}\``) }).toEqual({ t, erase: true, exp: true });
        }
        expect(erase).toMatch(/`State` = IF\(`State` IN \('queued', 'sending'\), 'dropped', `State`\), `PayerUserID` = NULL/);
    });
});
