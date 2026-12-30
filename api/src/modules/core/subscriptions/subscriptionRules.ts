import { cellText } from '../../../common/database/resultSets';
import { centsText } from '../slips/slipRules';
import { safeCell } from '../members/memberRules';

/**
 * THE CLUB'S SUBSCRIPTION AS PURE FUNCTIONS (task 84; PLAN §4.29). The procedures and the view ClubCover decide; these are their twins, held
 * together by subscriptions.spec.ts and subscriptions.db.spec.ts. Nothing is charged and no invoice is issued by this API.
 */
export const PLAN_NEEDS = ['free', 'uprava', 'tereni'] as const;
export type PlanNeed = (typeof PLAN_NEEDS)[number];

/** WHICH FEATURE BELONGS TO WHICH PLAN: the twin of mysql/tables/388_PlanFeatures.sql. */
export const PLAN_FEATURES: Readonly<Record<string, PlanNeed>> = Object.freeze({
    members: 'free', membersRegister: 'free', guardians: 'free', signup: 'free', calendar: 'free', attendance: 'free', cards: 'free', chat: 'free',
    announcements: 'free', polls: 'free', fees: 'free', familyFees: 'free', matches: 'free', obligations: 'free',
    medical: 'uprava', coaches: 'uprava', background: 'uprava', treasury: 'uprava', decisions: 'uprava', votes: 'uprava', volunteers: 'uprava',
    courts: 'tereni', booking: 'tereni', courtPrices: 'tereni', lessons: 'tereni', ladder: 'tereni', tournaments: 'tereni',
});

/** Why a writer of a paid feature stays open when the club's part is read-only (`plan-open:` in the proc). */
export const PLAN_OPEN_REASONS = ['withdraw', 'called', 'child', 'law'] as const;

/** The switch-off wants every club that would lose something told this many days before. */
export const TOLD_BEFORE_DAYS = 30;
export const SUBSCRIPTIONS_STEP = 'subscriptions';
export const SUBSCRIPTIONS_HOUR = 9;

// ---- days ('YYYY-MM-DD', compared as text) ----------------------------------------------------------------------------------------
const at = (day: string): Date => new Date(`${day}T12:00:00Z`);
const text = (d: Date): string => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number): string => { const d = at(day); d.setUTCDate(d.getUTCDate() + n); return text(d); };

/** A day of the month, or the month's last one when it is shorter; `months` after the month of `day`. */
function anchored(day: string, months: number, anchor: number): string {
    const d = at(day);
    const y = d.getUTCFullYear(); const m = d.getUTCMonth() + months;
    const last = new Date(Date.UTC(y, m + 1, 0, 12)).getUTCDate();
    return text(new Date(Date.UTC(y, m, Math.min(anchor, last), 12)));
}

export interface SubscriptionPeriod { from: string; until: string }

/** SubscriptionPeriodsFill's days: `count` periods one after another from `next`, each beginning on the anchor day (31 January -> 28 February -> 31 March). */
export function periodsFrom(next: string, anchor: number, period: 'month' | 'year', count: number): SubscriptionPeriod[] {
    const step = period === 'year' ? 12 : 1;
    return Array.from({ length: count }, (_, i) => ({ from: anchored(next, i * step, anchor), until: addDays(anchored(next, (i + 1) * step, anchor), -1) }));
}

// ---- the price --------------------------------------------------------------------------------------------------------------------
export interface PriceList { ValidFrom: string; Tier1Max: number; Tier1Cents: number; Tier2Max: number; Tier2Cents: number; Tier3Cents: number; CourtCents: number; YearMonths: number }

/** The list in force on a period's first day (the first one of all when none is yet). */
export function priceListOn(lists: readonly PriceList[], day: string): PriceList {
    const sorted = [...lists].sort((a, b) => a.ValidFrom.localeCompare(b.ValidFrom));
    return sorted.filter((x) => x.ValidFrom <= day).pop() ?? sorted[0];
}

/** What a month costs: the agreed amount, else Uprava by the members' step and Tereni per court. */
export function monthCents(i: { uprava: boolean; courts: boolean; members: number; courtCount: number; agreedCents: number | null }, p: PriceList): number {
    if (i.agreedCents !== null) return i.agreedCents;
    const step = i.members <= p.Tier1Max ? p.Tier1Cents : i.members <= p.Tier2Max ? p.Tier2Cents : p.Tier3Cents;
    return (i.uprava ? step : 0) + (i.courts ? i.courtCount * p.CourtCents : 0);
}
export const periodCents = (month: number, period: 'month' | 'year', p: PriceList): number => month * (period === 'year' ? p.YearMonths : 1);

// ---- until when, and what may be written ------------------------------------------------------------------------------------------
export interface CoverInput {
    /** null = no ClubSubscriptions row: the club has not begun */
    sub: { freeUntil: string | null; courts: boolean } | null;
    planID: number;
    paidUntil: string | null;
    startsOn: string;
    graceDays: number;
    beta: boolean;
    today: string;
}
export interface Cover { freeUntil: string | null; coveredUntil: string | null; openUntil: string | null; due: boolean; uprava: boolean; tereni: boolean }

/** The twin of the view ClubCover. */
export function coverOf(i: CoverInput): Cover {
    if (!i.sub) return { freeUntil: null, coveredUntil: null, openUntil: null, due: i.planID > 1, uprava: true, tereni: true };
    const beforeStart = addDays(i.startsOn, -1);
    const own = i.sub.freeUntil ?? '2026-01-01';
    const freeUntil = own > beforeStart ? own : beforeStart;
    const coveredUntil = i.paidUntil && i.paidUntil > freeUntil ? i.paidUntil : freeUntil;
    const due = i.planID > 1 || i.sub.courts;
    const openUntil = due ? addDays(coveredUntil, i.graceDays) : coveredUntil;
    const all = i.beta || freeUntil >= i.today;
    const open = openUntil >= i.today;
    return { freeUntil, coveredUntil, openUntil, due, uprava: all || (open && i.planID > 1), tereni: all || (open && i.sub.courts) };
}

export const SUBSCRIPTION_STATES = ['none', 'free', 'paid', 'soon', 'late', 'core'] as const;
export type SubscriptionState = (typeof SUBSCRIPTION_STATES)[number];

/** SubscriptionFill's state. */
export function stateOf(c: Cover, paidUntil: string | null, today: string, beforeDays: number): SubscriptionState {
    if (!c.coveredUntil) return 'none';
    if (c.coveredUntil < today) return c.due ? 'late' : 'core';
    if (addDays(today, beforeDays) >= c.coveredUntil) return 'soon';
    return paidUntil && paidUntil >= today ? 'paid' : 'free';
}

// ---- words ------------------------------------------------------------------------------------------------------------------------
/** '2027-02-01' -> '1. 2. 2027.' (hr) / '1 Feb 2027' (en). */
export function dayWords(day: unknown, lang: 'hr' | 'en'): string {
    const v = cellText(day).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return '';
    const [y, m, d] = v.split('-').map(Number);
    return lang === 'hr' ? `${String(d)}. ${String(m)}. ${String(y)}.` : at(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const planWords = (planID: number, courts: number): string => [planID > 1 ? 'Uprava' : '', courts === 1 ? 'Tereni' : ''].filter(Boolean).join(' + ');

const csvCell = (v: string): string => { const s = safeCell(v); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const DUE_COLUMNS = ['Broj kluba', 'Klub', 'Puni naziv', 'OIB', 'Adresa', 'Poštanski broj', 'Mjesto', 'E-mail kluba', 'Paket', 'Plaća', 'Od', 'Do', 'Članova', 'Terena',
    'Procjena', 'Dogovorena cijena', 'Iznos (EUR)', 'Kasni'] as const;

/** The periods to invoice, for the program that makes the invoices: UTF-8 with a BOM, ';', CRLF, an amount with a comma. */
export function dueCsv(rows: readonly Record<string, unknown>[]): Buffer {
    const yes = (v: unknown): string => (Number(v) === 1 ? 'da' : 'ne');
    const lines = [DUE_COLUMNS.join(';'), ...rows.map((r) => [
        ...['ClubID', 'ShortName', 'LegalName', 'Oib', 'Address', 'PostalCode', 'City', 'ContactEmail'].map((k) => cellText(r[k])),
        planWords(Number(r['PlanID']), Number(r['Courts'])), r['Period'] === 'year' ? 'godišnje' : 'mjesečno', dayWords(r['PeriodFrom'], 'hr'), dayWords(r['PeriodUntil'], 'hr'),
        String(Number(r['Members'] ?? 0)), String(Number(r['CourtCount'] ?? 0)), yes(r['Estimate']), yes(r['Agreed']),
        centsText(Number(r['AmountCents'] ?? 0), 'hr').replace(/\./g, ''), yes(r['Late']),
    ].map(csvCell).join(';'))];
    return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}
