import { cellText } from '../../../common/database/resultSets';
import { safeCell } from '../members/memberRules';
import { centsText, memberShort } from '../slips/slipRules';
import { dayText } from '../slips/slipPdf';

/**
 * REMINDERS (podsjetnici i opomene; PLAN §4.6, §9 question 22; task 15) -- THE PURE RULES. The procs are the truth that
 * runs (DunningStepsFill, DunningCandidatesFill, ClubDunningStepsSave); these are their twins, held to them by
 * dunning.spec.ts (by reading the SQL) and dunning.db.spec.ts (by running both), plus what only TypeScript does: the
 * texts in the receiver's language, the message's subject and alert, and the debtors' Excel cells.
 */

/** The jobs worker's daily step (dunning.step.ts) and minute job (dunningMessage.worker.ts). */
export const DUNNING_STEP = 'dunning';
export const DUNNING_MESSAGES_JOB = 'dunning-messages';

export const DUNNING_STEP_KEYS = ['before', 'after', 'warning', 'monthly'] as const;
export type DunningStepKey = (typeof DUNNING_STEP_KEYS)[number];
export type DunningLang = 'hr' | 'en';

export interface DunningStep {
    StepKey: DunningStepKey;
    Enabled: number;
    /** Days from the due date (negative = before it); for `monthly` the interval after the warning. */
    Days: number;
    Push: number;
    Email: number;
    WithSlip: number;
    WithCard: number;
    /** The club's text; null = our template (DUNNING_TEXTS). */
    TextHr: string | null;
    TextEn: string | null;
}
export type DunningSteps = Record<DunningStepKey, DunningStep>;

/** THE PLAN'S DEFAULTS (PLAN §4.6 step 1, question 22's recommendation): DunningStepsFill's twin. */
export const DUNNING_DEFAULTS: Readonly<Record<DunningStepKey, Omit<DunningStep, 'StepKey' | 'TextHr' | 'TextEn'>>> = {
    before:  { Enabled: 1, Days: -3, Push: 1, Email: 0, WithSlip: 0, WithCard: 0 },
    after:   { Enabled: 1, Days: 7,  Push: 1, Email: 1, WithSlip: 1, WithCard: 0 },
    warning: { Enabled: 1, Days: 21, Push: 0, Email: 1, WithSlip: 1, WithCard: 1 },
    monthly: { Enabled: 1, Days: 30, Push: 0, Email: 1, WithSlip: 1, WithCard: 1 },
};

/** What a step's Days may be (ClubDunningStepsSave checks the same; the warning must also come after "after"). */
export const STEP_DAYS_RANGE: Readonly<Record<DunningStepKey, readonly [number, number]>> = {
    before: [-14, -1], after: [1, 60], warning: [2, 120], monthly: [7, 90],
};

/** "No reminder when the last statement is older than 10 days" (PLAN §4.6 step 2, question 22). */
export const STATEMENT_MAX_AGE_DAYS = 10;
/** The longest text a club may write for a step (DunningSteps.TextHr / TextEn). */
export const DUNNING_TEXT_MAX = 600;
/** The placeholders a text may carry. */
export const DUNNING_PLACEHOLDERS = ['club', 'member', 'amount', 'due'] as const;
/** At most this many messages (payer x member x day) per worker run. */
export const DUNNING_MESSAGES_PER_RUN = 60;

/**
 * OUR TEMPLATES (the club may write its own per step and language; null = these). Gentle first, firm later; every one
 * says what to do when the parent has already paid. They name no attachment: the mail adds what it really carries.
 * DRAFTS for the owner and the pilot club to read (../ORDERTODO.md).
 */
export const DUNNING_TEXTS: Readonly<Record<DunningStepKey, Record<DunningLang, string>>> = {
    before: {
        hr: 'Podsjetnik iz kluba {{club}}: članarina za {{member}} ({{amount}}) dospijeva {{due}}. Ako ste već platili, zanemarite ovu poruku. Hvala!',
        en: 'A reminder from {{club}}: the fee for {{member}} ({{amount}}) is due on {{due}}. If you have already paid, please ignore this message. Thank you!',
    },
    after: {
        hr: 'Podsjetnik iz kluba {{club}}: članarina za {{member}} ({{amount}}) dospjela je {{due}}, a uplatu još nismo zaprimili. Ako ste platili u posljednjih nekoliko dana, zanemarite ovu poruku.',
        en: 'A reminder from {{club}}: the fee for {{member}} ({{amount}}) was due on {{due}} and we have not received the payment yet. If you paid in the last few days, please ignore this message.',
    },
    warning: {
        hr: 'Opomena kluba {{club}}: za člana {{member}} dospjelo je i nije plaćeno {{amount}} (najstarije dospijeće {{due}}). Molimo vas da uplatu izvršite što prije. Ako je riječ o pogrešci ili trebate dogovor o plaćanju, javite se blagajniku kluba.',
        en: 'Overdue notice from {{club}}: {{amount}} for {{member}} is overdue and unpaid (the oldest since {{due}}). Please pay as soon as you can. If this is a mistake or you need to agree on a payment plan, please contact the club\'s treasurer.',
    },
    monthly: {
        hr: 'Ponovljena opomena kluba {{club}}: za člana {{member}} i dalje je otvoreno {{amount}} (najstarije dospijeće {{due}}). Ako je riječ o pogrešci ili trebate dogovor o plaćanju, javite se blagajniku kluba.',
        en: 'Repeated overdue notice from {{club}}: {{amount}} for {{member}} is still open (the oldest since {{due}}). If this is a mistake or you need to agree on a payment plan, please contact the club\'s treasurer.',
    },
};

const STEP_ORDER: Readonly<Record<DunningStepKey, number>> = { before: 1, after: 2, warning: 3, monthly: 4 };
export const stepOrder = (k: string): number => STEP_ORDER[k as DunningStepKey] ?? 0;
export const isStepKey = (k: unknown): k is DunningStepKey => typeof k === 'string' && (DUNNING_STEP_KEYS as readonly string[]).includes(k);

/** The club's steps from its rows (missing = the default): DunningStepsFill's twin. */
export function effectiveSteps(rows: Partial<DunningStep>[] = []): DunningSteps {
    const out = {} as DunningSteps;
    for (const k of DUNNING_STEP_KEYS) {
        const r = rows.find((x) => x.StepKey === k);
        const d = DUNNING_DEFAULTS[k];
        out[k] = {
            StepKey: k,
            Enabled: Number(r?.Enabled ?? d.Enabled), Days: Number(r?.Days ?? d.Days), Push: Number(r?.Push ?? d.Push), Email: Number(r?.Email ?? d.Email),
            WithSlip: Number(r?.WithSlip ?? d.WithSlip), WithCard: Number(r?.WithCard ?? d.WithCard),
            TextHr: r?.TextHr ?? null, TextEn: r?.TextEn ?? null,
        };
    }
    return out;
}

/**
 * WHICH STEP A CHARGE HAS REACHED (DunningCandidatesFill's CASE): the HIGHEST step reached that is on --
 *   monthly  days >= warning + monthly (Round = (days - warning) DIV monthly), warning  days >= warning,
 *   after    days >= after,  before  before <= days < 0 for a charge issued before that window opened.
 * `days` = the day minus the due date; `entryMinusDue` = the charge's issue day minus its due date.
 */
export function stepFor(s: DunningSteps, days: number, entryMinusDue: number): { StepKey: DunningStepKey; Round: number } | null {
    const m = Math.max(s.monthly.Days || 30, 1);
    if (s.monthly.Enabled === 1 && days >= s.warning.Days + m) return { StepKey: 'monthly', Round: Math.floor((days - s.warning.Days) / m) };
    if (s.warning.Enabled === 1 && days >= s.warning.Days) return { StepKey: 'warning', Round: 0 };
    if (s.after.Enabled === 1 && days >= s.after.Days) return { StepKey: 'after', Round: 0 };
    if (s.before.Enabled === 1 && days >= s.before.Days && days < 0 && entryMinusDue < s.before.Days) return { StepKey: 'before', Round: 0 };
    return null;
}

/** 'YYYY-MM-DD' differences in whole days. */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

export type DunningStop = '' | 'notActive' | 'noStatement' | 'statementOld';
/**
 * MAY THE CLUB'S REMINDERS GO TODAY (the candidates' club row): not when it may not send to parents (ClubSendCheck);
 * with an active bank account, not before a statement was imported, nor when the last import is more than 10 days
 * before the day. A club with no bank account takes cash only: nothing to import.
 */
export function statementStop(sendCode: number, accounts: number, lastImportDay: string | null, day: string): DunningStop {
    if (sendCode !== 0) return 'notActive';
    if (accounts > 0 && !lastImportDay) return 'noStatement';
    if (accounts > 0 && lastImportDay && daysBetween(lastImportDay, day) > STATEMENT_MAX_AGE_DAYS) return 'statementOld';
    return '';
}

export type CandidateStatus = 'sent' | 'stopped' | 'paused' | 'paidToday' | 'noPayer' | 'due';
/** A charge at a step: why it does not go, in this order (the candidates' Status). */
export function candidateStatus(c: { sent: boolean; stop: DunningStop; paused: boolean; paidToday: boolean; hasPayer: boolean }): CandidateStatus {
    if (c.sent) return 'sent';
    if (c.stop !== '') return 'stopped';
    if (c.paused) return 'paused';
    if (c.paidToday) return 'paidToday';
    if (!c.hasPayer) return 'noPayer';
    return 'due';
}

// ---- the steps a club saves -------------------------------------------------------------------------------------

/** Placeholders a text names that we do not fill (none = fine). */
export function unknownPlaceholders(text: string): string[] {
    const out: string[] = [];
    for (const m of text.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)) {
        if (!(DUNNING_PLACEHOLDERS as readonly string[]).includes(m[1])) out.push(m[1]);
    }
    return out;
}

/**
 * THE STEPS A TREASURER SENDS (PUT /clubs/:id/dunning/steps): each known once; Days in range; 0/1 switches; a step
 * that is on has a channel; a text at most 600 characters with only our placeholders; and -- with the steps the club
 * keeps -- the warning after "after". Returns the first problem's key, or null.
 */
export function checkSteps(steps: Partial<DunningStep>[], current: DunningSteps = effectiveSteps()): string | null {
    if (!Array.isArray(steps) || steps.length === 0 || steps.length > 4) return 'count';
    const seen = new Set<string>();
    for (const s of steps) {
        if (!isStepKey(s.StepKey) || seen.has(s.StepKey)) return 'stepKey';
        seen.add(s.StepKey);
        const [lo, hi] = STEP_DAYS_RANGE[s.StepKey];
        if (!Number.isInteger(s.Days) || Number(s.Days) < lo || Number(s.Days) > hi) return 'days';
        for (const f of ['Enabled', 'Push', 'Email', 'WithSlip', 'WithCard'] as const) {
            if (s[f] !== 0 && s[f] !== 1) return 'switch';
        }
        if (s.Enabled === 1 && s.Push !== 1 && s.Email !== 1) return 'channel';
        for (const t of [s.TextHr, s.TextEn]) {
            if (t === null || t === undefined || t === '') continue;
            if (typeof t !== 'string' || t.length > DUNNING_TEXT_MAX) return 'text';
            if (unknownPlaceholders(t).length > 0) return 'placeholder';
        }
    }
    const after = Number(steps.find((s) => s.StepKey === 'after')?.Days ?? current.after.Days);
    const warning = Number(steps.find((s) => s.StepKey === 'warning')?.Days ?? current.warning.Days);
    if (warning <= after) return 'order';
    return null;
}

// ---- one message: the text in the receiver's language ---------------------------------------------------------------

/** The text with its placeholders filled (an unknown one is left as written). */
export function renderDunningText(template: string, v: { club: string; member: string; amount: string; due: string }): string {
    return template.replace(/\{\{\s*(club|member|amount|due)\s*\}\}/g, (_m, k: keyof typeof v) => v[k]).replace(/\s+/g, ' ').trim();
}

/** The step's text in a language: the club's, else ours. */
export function stepText(step: DunningStepKey, lang: DunningLang, club: { TextHr?: unknown; TextEn?: unknown }): string {
    const own = cellText(lang === 'hr' ? club.TextHr : club.TextEn).trim();
    return own || DUNNING_TEXTS[step][lang];
}

export interface DunningMessageRow {
    StepKey: unknown; OpenCents: unknown; DueDate: unknown; ClubName: unknown; MemberName: unknown; MemberSurname: unknown;
    TextHr?: unknown; TextEn?: unknown; Push?: unknown; Email?: unknown; WithSlip?: unknown; WithCard?: unknown;
}
export interface DunningMessage {
    step: DunningStepKey;
    lang: DunningLang;
    text: string;
    subject: string;
    /** The alert / push text: the same words, at most 255 characters. */
    alert: string;
    totalCents: number;
    member: string;
    club: string;
    push: boolean;
    email: boolean;
    withSlip: boolean;
    withCard: boolean;
}

const firm = (k: DunningStepKey): boolean => k === 'warning' || k === 'monthly';
const SUBJECT: Record<DunningLang, { gentle: string; firm: string }> = {
    hr: { gentle: 'Podsjetnik', firm: 'Opomena' },
    en: { gentle: 'Reminder', firm: 'Overdue notice' },
};

/**
 * ONE MESSAGE (one payer, one member, one day) from its rows: the HIGHEST step among them gives the text (the club's or
 * ours, in the payer's language); {{amount}} = what is open on its charges now, {{due}} = the oldest due date of them.
 * Push / e-mail / slip / card: any row asking for it.
 */
export function dunningMessage(rows: DunningMessageRow[], lang: DunningLang): DunningMessage {
    const top = rows.reduce((a, r) => (stepOrder(cellText(r.StepKey)) > stepOrder(cellText(a.StepKey)) ? r : a), rows[0]);
    const step = (isStepKey(cellText(top.StepKey)) ? cellText(top.StepKey) : 'after') as DunningStepKey;
    const totalCents = rows.reduce((s, r) => s + Math.max(0, Number(r.OpenCents ?? 0)), 0);
    const dues = rows.map((r) => cellText(r.DueDate).slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const club = cellText(top.ClubName).replace(/[\r\n]+/g, ' ').trim();
    const member = memberShort(top.MemberName, top.MemberSurname);
    const amount = `${centsText(totalCents, lang)} €`;
    const text = renderDunningText(stepText(step, lang, top), { club, member, amount, due: dues.length ? dayText(dues[0], lang) : '' });
    const word = SUBJECT[lang][firm(step) ? 'firm' : 'gentle'];
    const any = (f: keyof DunningMessageRow): boolean => rows.some((r) => Number(r[f] ?? 0) === 1);
    return {
        step, lang, text, totalCents, member, club,
        subject: `${word}: ${club.slice(0, 60)} · ${member} · ${amount}`,
        alert: text.length > 255 ? `${text.slice(0, 254)}…` : text,
        push: any('Push'), email: any('Email'), withSlip: any('WithSlip'), withCard: any('WithCard'),
    };
}

// ---- the debtors as Excel ---------------------------------------------------------------------------------------------

export const STEP_HR: Readonly<Record<DunningStepKey, string>> = {
    before: 'podsjetnik prije dospijeća', after: 'podsjetnik', warning: 'opomena', monthly: 'ponovljena opomena',
};

const hrDay = (v: unknown): string => {
    const s = v instanceof Date ? `${String(v.getFullYear())}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}` : cellText(v).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? dayText(s, 'hr') : '';
};
const eur = (cents: unknown): string => centsText(Number(cents ?? 0), 'hr');

/**
 * THE DEBTORS' CELLS (GET /clubs/:id/debtors/export; the treasurer and the president): who owes what, since when, the
 * last reminder, the pause's end -- NEVER the pause's reason (it stays in the app). Croatian (a file the club keeps).
 * Every text cell goes through safeCell: a name that starts with = + - @ is written as text (PLAN §5.12).
 */
export function debtorsCells(rows: Record<string, unknown>[]): { header: string[]; rows: string[][] } {
    const header = ['Čl. br.', 'Prezime i ime', 'Grupe', 'Duguje (€)', 'Dospjelo (€)', 'Dospjelo od', 'Dana', 'Dugo duguje', 'Zadnji podsjetnik', 'Korak', 'Podsjetnika', 'Pauza do', 'Istupio'];
    const out = rows.map((r) => [
        cellText(r['MemberNo']), `${cellText(r['Surname'])} ${cellText(r['Name'])}`.trim(), cellText(r['Groups']), eur(r['BalanceCents']), eur(r['OverdueCents']),
        hrDay(r['OldestOverdue']), cellText(r['DaysOverdue']), cellText(r['FeeState']) === 'bad' ? 'da' : 'ne', hrDay(r['LastReminderDay']),
        isStepKey(cellText(r['LastReminderStep'])) ? STEP_HR[cellText(r['LastReminderStep']) as DunningStepKey] : '', cellText(r['Reminders']) || '0',
        hrDay(r['PauseUntil']), hrDay(r['LeftDate']),
    ].map((c) => safeCell(c)));
    return { header, rows: out };
}
