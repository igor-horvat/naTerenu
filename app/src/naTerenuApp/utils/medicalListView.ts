/**
 * Liječničke svjedodžbe for one hand (task 63; docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.30 items 279–281),
 * worked out here so screens/KlubMedicalScreen only draws it:
 *   * THE ANSWER "Članova: 120" with "istekla: 4 · nema je: 6 · uskoro istječe: 9 · unio roditelj: 2" as its line (the API's
 *     counts, the same five numbers the old line had);
 *   * **Stanje: Svi** a row → Koje stanje? (Svi · Istekla · Nema je · Uskoro istječe · Unio roditelj · Vrijedi as Choice buttons:
 *     they were chips); **Grupa: Sve grupe** a row → Koja grupa?, shown where the group chips showed (more than one group) or while a
 *     group is picked;
 *   * EACH MEMBER A ROW → the member: the dot with its word (the status in its tone: "Istekla" red, "Uskoro istječe" amber,
 *     "Vrijedi" green, "Nema svjedodžbe" red or amber by the API's icon), "U11 · Istekla 1. 11. 2026. · unio roditelj · privola
 *     roditelja nije predana";
 *   * the footnote in Što je ovo?.
 * EVERY READ IS A LOGGED LOOK, exactly as before: on opening, on each filter CHANGE (one choice = one look, as one chip tap was),
 * on a pull and on the return from a member's page; never on a socket event, a timer or a focus refresh, and not on the way back
 * from Što je ovo? (a page the old screen did not have). Who sees which members is the API's (PR SE every member, C their groups,
 * TM TR 117871). Tested in utils/__tests__/medicalListView.test.ts.
 */
import type { MedicalIcon, MedicalList, MedicalListFilter, MedicalListRow } from '@library/services/medicalService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** The statuses in the old chips' order (Svi first). */
export const MEDICAL_FILTERS: readonly MedicalListFilter[] = ['', 'expired', 'missing', 'expiring', 'unconfirmed', 'valid'];
/** Each status's word (spelled out so the code scan sees every key). */
export const MEDICAL_FILTER_KEY: Record<MedicalListFilter, string> = {
    '': 'app:medical.filter.all', expired: 'app:medical.filter.expired', missing: 'app:medical.filter.missing', expiring: 'app:medical.filter.expiring',
    valid: 'app:medical.filter.valid', unconfirmed: 'app:medical.filter.unconfirmed',
};
/** A status choice's testID, as the chip's was: `klub-medical-status-all`, `-expired` … */
export const medicalStatusTestID = (f: MedicalListFilter): string => `klub-medical-status-${f || 'all'}`;

/** The dot's colour as a tone, its word beside it (R10). */
export const MEDICAL_ICON_TONE: Record<MedicalIcon, ToneKind> = { ok: 'good', warn: 'warn', bad: 'bad' };

// ── The answer ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "Članova: 120" and "istekla: 4 · nema je: 6 · uskoro istječe: 9 · unio roditelj: 2" (the old line's five numbers). */
export const medicalListAnswer = (c: MedicalList['counts'], t: Tr): { value: string; line: string } => ({
    value: t('app:medical.countTotal', { total: c.Total }),
    line: t('app:medical.countsLine', { expired: c.Expired, missing: c.Missing, expiring: c.Expiring, unconfirmed: c.Unconfirmed }),
});

// ── Stanje: and Grupa: ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** "Stanje: Svi", "Stanje: Istekla". */
export const medicalStatusRowTitle = (f: MedicalListFilter, t: Tr): string => t('app:medical.statusRow', { name: t(MEDICAL_FILTER_KEY[f]) });

/** The Grupa: row shows where the group chips showed (more than one group), and while a group is picked (so it can be put back). */
export const medicalGroupRowShown = (groups: number, groupID: number): boolean => groups > 1 || groupID !== 0;

/** The picked group's name, "Sve grupe" for none (or one the answer no longer has). */
export const medicalGroupName = (groups: ReadonlyArray<{ GroupID: number; Name: string }>, groupID: number, t: Tr): string =>
    (groupID ? groups.find((g) => g.GroupID === groupID)?.Name : null) ?? t('app:medical.allGroups');

/**
 * A choice is one logged look, as one chip tap was: picking the filter that is already on changes nothing (the chip's
 * setState with the same value read nothing either), any other one reads once.
 */
export const medicalChoiceReads = <T,>(current: T, picked: T): boolean => current !== picked;

// ── A member's row ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface MedicalMemberRowView {
    title: string;
    /** "U11 · Istekla 1. 11. 2026. · unio roditelj · privola roditelja nije predana" (the old card's two lines, in one). */
    line: string;
    /** The status in words, in its tone: the dot's word. */
    value: string;
    valueTone: ToneKind;
    /** VoiceOver's: the name, the status, the line. */
    said: string;
}

/**
 * A member as a row. `status` is the old card's second line's status word (MEDICAL_STATUS_KEY), `dateLine` its third line's
 * date text (utils/medical.ts medicalLine); the marks after it as before.
 */
export function medicalMemberRow(m: Pick<MedicalListRow, 'Name' | 'Surname' | 'Groups' | 'Icon' | 'Unconfirmed' | 'ConsentMissing'>, status: string, dateLine: string, t: Tr): MedicalMemberRowView {
    const title = `${m.Surname} ${m.Name}`.trim();
    const line = [
        m.Groups || t('app:medical.noGroup'),
        dateLine,
        Number(m.Unconfirmed) === 1 ? t('app:medical.enteredBy.guardian') : '',
        Number(m.ConsentMissing) === 1 ? t('app:medical.consentNo') : '',
    ].filter(Boolean).join(' · ');
    return { title, line, value: status, valueTone: MEDICAL_ICON_TONE[m.Icon] ?? 'bad', said: [title, status, line].join(', ') };
}

/** Što je ovo?: the old footnote (the exam is recorded on the member's page, every opening is logged, the Excel is the console's). */
export const MEDICAL_LIST_WHAT_IS: readonly string[] = ['app:medical.listHint'];
