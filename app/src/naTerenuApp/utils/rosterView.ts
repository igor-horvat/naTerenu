import type { ClubRole } from '@library/services/clubsService';
import type { RsvpAnswer } from '@library/services/eventsService';
import type { MedicalIcon, MedicalStatus } from '@library/services/medicalService';

import type { RosterStatus } from '../components/RosterStatusIcons';
import type { ToneKind } from './tone';

/**
 * Task 52 (docs/LAYOUT-ONE-HAND.md §2 "Grupe, the roster, the member, Članovi", §6 questions 18 and 19, §7.1 found 3, Appendix
 * A.9-A.12, items 102-123): what Grupe, a group's roster, a member's page in "Klub" mode and Članovi show, worked out from what
 * the API sent. THE API DECIDES WHO SEES WHAT (each role gets its own columns, fees per `View`, medical per `CanSee`, the
 * coach register's warnings per `CanSee`); nothing here adds a rule: it puts what arrived into rows and words.
 *   * the roster's three dots (task 16 RSVP, task 20 medical, task 12 fees) as before, each with ITS OWN WORDS for VoiceOver
 *     (the RSVP's said the fee's words until task 52: §7.1 found 3), and the row's line that says in words what needs attention
 *     ("🩺 istekla · 💶 duguje", "sve u redu"; nothing for what the role does not get: §6, 18);
 *   * a member's page: the record's lines for each field that arrived (as before), the Članarine and Dolasci rows' values, which
 *     blocks a role's page shows (the app's own role lists, unchanged), a refusal (draw nothing, as before) told from a failure
 *     (say it, with a retry), the contacts' call and mail rows, Što je ovo?'s texts;
 *   * the parents' chat switch: turning it off asks on the page (it closed at once until task 52: §7.1 found 2).
 * Pure: no React, no i18n (the screens pass the words in where a line is built), tested in utils/__tests__/rosterView.test.ts.
 */

/** i18next's `t`, as far as this file uses it. */
type T = (key: string, vars?: Record<string, unknown>) => string;

// ── The roster's dots ──────────────────────────────────────────────────────────────────────────────────────────────────

export type DotKind = 'rsvp' | 'medical' | 'fees';
/** The dots in their order: 📅 the next event, 🩺 the medical certificate, 💶 the fee. */
export const DOTS: readonly { kind: DotKind; icon: string; labelKey: string }[] = [
    { kind: 'rsvp', icon: '📅', labelKey: 'app:roster.iconRsvp' },
    { kind: 'medical', icon: '🩺', labelKey: 'app:roster.iconMedical' },
    { kind: 'fees', icon: '💶', labelKey: 'app:roster.iconFees' },
];

/**
 * EACH DOT'S OWN WORDS (§7.1 found 3: the RSVP's VoiceOver label read the fee's "u redu / duguje / duguje dugo" until task 52):
 * the RSVP "dolazi / bez odgovora / ne dolazi", the medical certificate "vrijedi / uskoro istječe ili je potrebna / istekla ili je
 * nema", the fee "u redu / duguje / duguje dugo"; `none` "nije potrebno".
 */
export const DOT_WORD_KEY: Record<DotKind, Record<RosterStatus, string>> = {
    rsvp: { ok: 'app:roster.rsvpStatus.ok', warn: 'app:roster.rsvpStatus.warn', bad: 'app:roster.rsvpStatus.bad', none: 'app:roster.status.none' },
    medical: { ok: 'app:roster.medicalStatus.ok', warn: 'app:roster.medicalStatus.warn', bad: 'app:roster.medicalStatus.bad', none: 'app:roster.status.none' },
    fees: { ok: 'app:roster.status.ok', warn: 'app:roster.status.warn', bad: 'app:roster.status.bad', none: 'app:roster.status.none' },
};

/** A dot's words: absent = this role does not see it, or there is nothing to say ("ne prikazuje se"). */
export const dotWordKey = (kind: DotKind, status: RosterStatus | undefined): string =>
    (status === undefined ? 'app:roster.iconUnknown' : DOT_WORD_KEY[kind][status]);

/** "Dolazak: dolazi" -- what VoiceOver reads for one dot. */
export const dotSaid = (t: T, kind: DotKind, status: RosterStatus | undefined): string =>
    `${t(DOTS.find((d) => d.kind === kind)?.labelKey ?? '')}: ${t(dotWordKey(kind, status))}`;

/** The group's next event (events.groupNext): the member's answer -- not on its list, or no such event, = grey (task 16, unchanged). */
export function rsvpStatus(answers: ReadonlyMap<number, RsvpAnswer | null> | null | undefined, memberID: number): RosterStatus | undefined {
    if (!answers || !answers.has(memberID)) return undefined;
    const a = answers.get(memberID);
    return a === 'yes' ? 'ok' : a === 'no' ? 'bad' : 'warn';
}

/**
 * The fee's dot: what my role's row carries (task 12, unchanged) -- a coach, a team manager and the treasurer `FeeState` (one
 * word, never an amount), the president and the secretary `Owes` (owes or not); nothing sent = grey.
 */
export function feesStatus(row: { FeeState?: 'ok' | 'warn' | 'bad' | null; Owes?: number | null }): RosterStatus | undefined {
    if (row.FeeState !== undefined && row.FeeState !== null) return row.FeeState;
    if (row.Owes !== undefined && row.Owes !== null) return Number(row.Owes) === 1 ? 'warn' : 'ok';
    return undefined;
}

/** The medical dot from the API's icon (absent: this role sees no medical data, task 20's `CanSee 0`: grey). */
export const medicalStatus = (icon: MedicalIcon | undefined): RosterStatus | undefined => icon;

/** The medical state in a word for the row's line ("uskoro istječe", "istekla", "nema svjedodžbe"). */
export const MEDICAL_WORD_KEY: Record<MedicalStatus, string> = {
    valid: 'app:roster.medicalWord.valid', expiring: 'app:roster.medicalWord.expiring', expired: 'app:roster.medicalWord.expired',
    missing: 'app:roster.medicalWord.missing',
};

export interface MemberDots {
    rsvp?: RosterStatus;
    /** The icon and the status the API sent (`useMedicalIcons`), when this role sees them. */
    medical?: { Icon: MedicalIcon; Status: MedicalStatus };
    fees?: RosterStatus;
}

/** One thing that needs attention: its dot's glyph and its word, orange (warn) or red (bad). */
export interface AttentionPart { kind: DotKind; icon: string; key: string; tone: 'warn' | 'bad' }

export interface Attention {
    /** What needs attention, in the dots' order; none = "sve u redu". */
    parts: AttentionPart[];
    /** The line's tone: red when anything is red, else orange, else green ("sve u redu"). */
    tone: ToneKind;
}

/**
 * THE ROW'S LINE IN WORDS (§6, 18): what of the three needs attention -- orange or red -- each with its dot's glyph and its own
 * word ("📅 bez odgovora", "🩺 istekla", "💶 duguje dugo"); nothing for a dot this role does not get (grey), and null when the
 * role gets none of the three (then the row says nothing about them). All fine: no parts, the tone green ("sve u redu").
 */
export function memberAttention(d: MemberDots): Attention | null {
    const known = d.rsvp !== undefined || d.medical !== undefined || d.fees !== undefined;
    if (!known) return null;
    const parts: AttentionPart[] = [];
    const bad = (s: RosterStatus | undefined): s is 'warn' | 'bad' => s === 'warn' || s === 'bad';
    if (bad(d.rsvp)) parts.push({ kind: 'rsvp', icon: '📅', key: DOT_WORD_KEY.rsvp[d.rsvp], tone: d.rsvp });
    if (d.medical && bad(d.medical.Icon)) parts.push({ kind: 'medical', icon: '🩺', key: MEDICAL_WORD_KEY[d.medical.Status], tone: d.medical.Icon });
    if (bad(d.fees)) parts.push({ kind: 'fees', icon: '💶', key: DOT_WORD_KEY.fees[d.fees], tone: d.fees });
    const tone: ToneKind = parts.some((p) => p.tone === 'bad') ? 'bad' : parts.length ? 'warn' : 'good';
    return { parts, tone };
}

/** The line itself: "🩺 istekla · 💶 duguje", or "sve u redu"; null when the role gets none of the three. */
export function attentionLine(t: T, a: Attention | null): string | null {
    if (!a) return null;
    return a.parts.length ? a.parts.map((p) => `${p.icon} ${t(p.key)}`).join(' · ') : t('app:roster.allFine');
}

/** VoiceOver's words for a member's row: the name, the line, then each dot with its own words. */
export const memberRowSaid = (t: T, name: string, line: string | null, d: MemberDots): string =>
    [name, line, dotSaid(t, 'rsvp', d.rsvp), dotSaid(t, 'medical', d.medical?.Icon), dotSaid(t, 'fees', d.fees)].filter(Boolean).join(', ');

// ── The roster's page ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The coach register's warnings: a row to their page only where the API says this role sees them (`my.CanSee`, the board) and there are some. */
export const warningsRowShown = (canSee: number | null | undefined, n: number): boolean => Number(canSee) === 1 && n > 0;

/**
 * The parents' chat switch (`roster-parents-switch`; shown to all, the API decides who may: 117841): turning it on goes at once,
 * TURNING IT OFF ASKS ON THE PAGE first (it closes the conversation for everyone, read-only; it closed unasked until task 52).
 */
export const parentsSwitchStep = (want: boolean): 'send' | 'ask' => (want ? 'send' : 'ask');

/** What a list page shows while it loads, after a failure, empty or with rows (the groups, the roster, Članovi). */
export type ListState = 'loading' | 'failed' | 'empty' | 'rows';
export function listState(rows: readonly unknown[] | null | undefined, error: string | null | undefined): ListState {
    if (rows && rows.length > 0) return 'rows';
    if (error) return 'failed';
    if (!rows) return 'loading';
    return 'empty';
}

// ── Grupe ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The empty text of Grupe, as before: no season yet; the board "no groups"; a coach "none of yours". */
export function groupsEmptyKey(hasSeason: boolean, onBoard: boolean): string {
    if (!hasSeason) return 'app:groups.noSeason';
    return onBoard ? 'app:groups.noGroups' : 'app:groups.noGroupsCoach';
}

/** A group's coaches of the API's answer, in its order. */
export const coachesOf = <C extends { GroupID: number }>(coaches: readonly C[] | null | undefined, groupID: number): C[] =>
    (coaches ?? []).filter((c) => c.GroupID === groupID);

// ── The member's page ──────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Which of the member's blocks a role's page shows -- THE APP'S OWN ROLE LISTS, as they were (task 17, task 20): Dolasci for
 * the president, the secretary, a coach and a team manager (the treasurer is not asked: the API's 117501); the medical
 * certificate for the president, the secretary and a coach. The API decides again inside.
 */
export const ATTENDANCE_ROLES: readonly ClubRole[] = ['president', 'secretary', 'coach', 'team_manager'];
export const MEDICAL_ROLES: readonly ClubRole[] = ['president', 'secretary', 'coach'];
export const memberBlocksFor = (roles: readonly ClubRole[]): { attendance: boolean; medical: boolean } => ({
    attendance: roles.some((r) => ATTENDANCE_ROLES.includes(r)),
    medical: roles.some((r) => MEDICAL_ROLES.includes(r)),
});

/** "Poruka igraču i roditeljima": a current member only (a former one has no chat button, as before); the API decides who may. */
export const chatRowShown = (m: { LeftDate?: string | null }): boolean => !m.LeftDate;

/**
 * An answer of a block's call (the fees, the attendance): the data; A REFUSAL -- the API answered with its code (a coach of
 * another group: 117501, the fees' refusal) -- draws nothing, as before (who sees what is unchanged); A FAILURE -- no answer,
 * offline, a server error -- is said, with Pokušajte ponovno (§7.1 found 4: both blocks drew nothing until task 52).
 */
export type BlockState = 'loading' | 'data' | 'refused' | 'failed';
export function answerState(r: { success: boolean; data?: unknown; error?: string; errorCode?: string; unreachable?: boolean }): Exclude<BlockState, 'loading'> {
    if (r.success && r.data) return 'data';
    if (!r.unreachable && r.errorCode) return 'refused';
    return 'failed';
}

/** The fees' words (the API's `View`: the card for the treasurer and the president, owes for the secretary, one word for a coach). */
export const FEE_WORD_KEY: Record<'ok' | 'warn' | 'bad', string> = { ok: 'app:fees.state.ok', warn: 'app:fees.state.warn', bad: 'app:fees.state.bad' };
const FEE_TONE: Record<'ok' | 'warn' | 'bad', ToneKind> = { ok: 'good', warn: 'warn', bad: 'bad' };

export interface FeesLike {
    View: 'card' | 'owes' | 'icon';
    state: { FeeState?: 'ok' | 'warn' | 'bad' | null; Owes?: number | null; BalanceCents?: number | null };
}

/**
 * THE ČLANARINE ROW'S VALUE, from what the API sent my role: the card -- the state's word and the balance under it ("duguje" ·
 * "Saldo: 45,00 €"); owes -- "Duguje" / "Ne duguje" (no amount); one word -- "u redu" / "duguje" / "duguje dugo" (no amount).
 * Each in its tone with its word (R10). `balanceCents` only for the card (the only view that carries an amount).
 */
export function feesRowView(f: FeesLike): { wordKey: string; tone: ToneKind; balanceCents: number | null } {
    if (f.View === 'owes') {
        const owes = Number(f.state.Owes) === 1;
        return { wordKey: owes ? 'app:fees.klub.owes' : 'app:fees.klub.owesNot', tone: owes ? 'warn' : 'good', balanceCents: null };
    }
    const state = f.state.FeeState ?? 'ok';
    return { wordKey: FEE_WORD_KEY[state], tone: FEE_TONE[state], balanceCents: f.View === 'card' ? Number(f.state.BalanceCents ?? 0) : null };
}

/** "Naplati gotovinu" -- the fees page's bottom button: on the card only (the treasurer's and the president's), as before. */
export const cashShown = (f: FeesLike | null, canCash: boolean): boolean => !!f && f.View === 'card' && canCash;

/** The Dolasci row's value: this month's "7 od 8" (present and late of all but the excused), or null without a month yet. */
export function attendanceRowValue(d: { totals: readonly { Scope: string; Present: number; Late: number; Absent: number }[] } | null): { came: number; of: number } | null {
    const m = d?.totals.find((x) => x.Scope === 'month');
    return m ? { came: m.Present + m.Late, of: m.Present + m.Late + m.Absent } : null;
}

export interface MemberLike {
    MemberNo: number; LeftDate?: string | null; LeftReason?: string; Category?: string; BirthDate?: string | null; Sex?: string;
    Oib?: string | null; HasOib?: number; OibUnreadable?: number; Address?: string; PostalCode?: string; City?: string;
    JoinedDate?: string | null; Claimed?: number; Note?: string;
}

/** One line of the record: its words, and its testID where the old line had one. */
export interface MemberFact { label: string; value: string; testID?: string }

/**
 * THE RECORD'S LINES, A LINE ONLY WHEN ITS FIELD ARRIVED (task 08, moved unchanged from MemberScreen): Kategorija (the board),
 * Datum rođenja with the age (the president, the secretary, a coach), Spol, OIB ("upisan" / "nije moguće pročitati"), Adresa,
 * Datum pristupanja, Prestanak članstva and its reason, Račun u aplikaciji, Napomena (the president and the secretary). So nothing
 * here knows the roles: the API sends each its own columns.
 */
export function memberFacts(
    t: T, m: MemberLike, words: { day: (v: string | null | undefined) => string; age: number | null; categoryKey: string },
): MemberFact[] {
    const has = (field: keyof MemberLike): boolean => (m as unknown as Record<string, unknown>)[field] !== undefined;
    const out: MemberFact[] = [];
    if (has('Category')) out.push({ label: t('app:member.category'), value: t(words.categoryKey), testID: 'member-category' });
    if (has('BirthDate')) {
        out.push({
            label: t('app:member.birth'),
            value: m.BirthDate ? [words.day(m.BirthDate), words.age !== null ? t('app:roster.age', { n: words.age }) : ''].filter(Boolean).join(' · ') : t('app:member.notSet'),
            testID: 'member-birth',
        });
    }
    if (has('Sex') && m.Sex) out.push({ label: t('app:member.sex'), value: m.Sex === 'f' ? t('app:member.sexF') : t('app:member.sexM') });
    if (has('Oib') || has('HasOib')) {
        out.push({
            label: t('app:member.oib'),
            value: m.OibUnreadable === 1 ? t('app:member.oibUnreadable') : m.Oib ? m.Oib : m.HasOib === 1 ? t('app:member.oibStored') : t('app:member.notSet'),
            testID: 'member-oib',
        });
    }
    if (has('Address')) {
        const address = [m.Address, [m.PostalCode, m.City].filter(Boolean).join(' ')].filter(Boolean).join(', ');
        out.push({ label: t('app:member.address'), value: address || t('app:member.notSet'), testID: 'member-address' });
    }
    if (has('JoinedDate')) out.push({ label: t('app:member.joined'), value: words.day(m.JoinedDate) || t('app:member.notSet') });
    if (m.LeftDate) out.push({ label: t('app:member.left'), value: words.day(m.LeftDate) });
    if (m.LeftDate && m.LeftReason) out.push({ label: t('app:member.leftReason'), value: m.LeftReason });
    if (has('Claimed')) out.push({ label: t('app:member.account'), value: m.Claimed === 1 ? t('app:member.claimedYes') : t('app:member.claimedNo') });
    if (has('Note') && m.Note) out.push({ label: t('app:member.note'), value: m.Note });
    return out;
}

/** A contact's rows: Nazovi (the dialer) and Pošalji e-poštu (the mail app), each a 56 pt row; neither when it has neither. */
export function contactActions(c: { Phone?: string | null; Email?: string | null }): Array<{ kind: 'call' | 'mail'; url: string; shown: string }> {
    const out: Array<{ kind: 'call' | 'mail'; url: string; shown: string }> = [];
    if (c.Phone) out.push({ kind: 'call', url: `tel:${c.Phone.replace(/[^\d+]/g, '')}`, shown: c.Phone });
    if (c.Email) out.push({ kind: 'mail', url: `mailto:${c.Email}`, shown: c.Email });
    return out;
}

/** The member's groups: now (no end) and before (Povijest grupa: the president and the secretary get it, a coach only the current ones). */
export function memberGroups<G extends { ToDate: string | null }>(groups: readonly G[] | null | undefined): { current: G[]; past: G[] } {
    const all = groups ?? [];
    return { current: all.filter((g) => g.ToDate === null), past: all.filter((g) => g.ToDate !== null) };
}

/**
 * The member page's Što je ovo? (§2): the console note (with `CanEdit`), the fees' hint as the view had it (the card's console
 * hint, else "Iznose vide blagajnik i predsjednik."), the chat's hint where its row is.
 */
export function memberWhatIs(x: { canEdit: boolean; feesView: FeesLike['View'] | null; chat: boolean }): string[] {
    return [
        x.canEdit ? 'member.editInConsole' : null,
        x.feesView === 'card' ? 'fees.klub.cardHint' : x.feesView ? 'fees.klub.narrowHint' : null,
        x.chat ? 'chat.playerAndParentsHint' : null,
    ].filter((k): k is string => !!k);
}

// ── Članovi ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The search's line under the field: "Sadašnjih članova: n" with nothing typed, "Pronađeno: n" for a search (as before). */
export const searchCountKey = (search: string): string => (search ? 'app:memberSearch.found' : 'app:memberSearch.current');
