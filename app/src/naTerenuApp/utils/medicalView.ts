/**
 * One member's medical certificate for one hand (task 59; docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova" -- the
 * medical block, both variants --, §6 24 and 25, Appendix A.26 items 246–248 and A.11 item 120), worked out here so
 * components/MedicalBlock only draws it:
 *   * the status IN WORDS, its tone with its word (R10): "Vrijedi" good, "Uskoro istječe" warn, "Istekla" / "Nema svjedodžbe" bad;
 *   * the exams as rows ("Pregled 1. 9. 2026. → vrijedi do 31. 8. 2027. · skraćeno" · who · the consent), each → its page with
 *     today's two actions for exactly whom they showed: **Potvrdi s papira** (`my.CanConfirm`, a parent's entry not confirmed;
 *     it now asks on the page) and **Obriši** (staff who may write; a parent on their own unconfirmed entry; it asks as before);
 *   * **Upiši pregled / Upiši datum pregleda** (`my.CanWrite`) one question per screen: Datum pregleda (a DateStep in the API's
 *     range: not after today, at most five years back -- the typed dd.mm.gggg stays as a row) → Vrijedi do (from the exam day to the
 *     worked-out day: shorter only, as the API allows) → for a minor Privola predana (a switch row, on as before) → Spremi. IT
 *     SENDS TODAY'S BODY (`examInput`): ExamDate, FitUntil only when shorter than the worked-out day (a field left empty sent none),
 *     GuardianConsent only for a minor.
 * WHO SEES WHAT AND THE LOGGED READS ARE THE API'S AND THE BLOCK'S, AS BEFORE: nothing here reads. Tested in
 * utils/__tests__/medicalView.test.ts.
 */
import type { MedicalCheckInput, MedicalCheckRow, MedicalIcon, MemberMedical } from '@library/services/medicalService';
import { fitUntilFor } from '@library/services/medicalService';
import { addMonths } from './dateStep';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** The API's range for an exam day (medicalRules.ts examDateAllowed: not in the future, at most 5 years back; 117873). */
export const EXAM_MAX_YEARS = 5;

/** The status's tone (its word is MEDICAL_STATUS_KEY's): the API's icon. */
export const STATUS_TONE: Record<MedicalIcon, ToneKind> = { ok: 'good', warn: 'warn', bad: 'bad' };
export const statusTone = (s: { Icon: MedicalIcon } | null | undefined): ToneKind | null => (s ? STATUS_TONE[s.Icon] : null);

/** The exam's actions, for exactly whom they showed before (A 246, 120). */
export interface ExamActions { confirm: boolean; delete: boolean }
export const examActions = (c: Pick<MedicalCheckRow, 'EnteredBy' | 'ConfirmedAt' | 'Mine'>, my: MemberMedical['my']): ExamActions => ({
    confirm: Number(my.CanConfirm) === 1 && c.EnteredBy !== 'staff' && !c.ConfirmedAt,
    delete: (my.View === 'staff' && Number(my.CanWrite) === 1) || (my.View === 'parent' && Number(c.Mine) === 1 && !c.ConfirmedAt),
});

/** Upiši pregled / Upiši datum pregleda: who may write (A 246, 247). */
export const mayWrite = (my: MemberMedical['my']): boolean => Number(my.CanWrite) === 1;
/** A minor at the exam (no member row = a minor, as before): the consent step. */
export const isMinor = (d: Pick<MemberMedical, 'member'>): boolean => Number(d.member?.IsMinor ?? 1) === 1;

/** The form's steps: the exam day, "vrijedi do", and for a minor the consent. */
export type ExamStep = 'exam' | 'fit' | 'consent';
export const examSteps = (minor: boolean): ExamStep[] => (minor ? ['exam', 'fit', 'consent'] : ['exam', 'fit']);

/** The exam day's range: [today − 5 years, today]. */
export const examBounds = (today: string): { min: string; max: string } => ({ min: addMonths(today, -12 * EXAM_MAX_YEARS), max: today });
/** "Vrijedi do"'s range: [the exam day, the worked-out day] (the API's fitUntilAllowed). */
export const fitBounds = (exam: string, months: number): { min: string; max: string } => ({ min: exam, max: fitUntilFor(exam, months) });

export interface ExamDraft { exam: string; fit: string | null; consent: boolean }
/** A new form: the exam today, "vrijedi do" as worked out (none chosen), the consent on (as before). */
export const emptyExam = (today: string): ExamDraft => ({ exam: today, fit: null, consent: true });
/** The exam day changed: a shorter "vrijedi do" chosen before is dropped (the worked-out day moves with it). */
export const withExam = (d: ExamDraft, exam: string): ExamDraft => ({ ...d, exam, fit: null });

/** The day typed in the fallback row: a real day inside the range, else the reason (today's words). */
export function typedExam(text: string, today: string, parse: (s: string) => string | null): { day: string } | { error: string } {
    const day = parse(text);
    const b = examBounds(today);
    if (!day) return { error: 'app:medical.examInvalid' };
    if (day > b.max || day < b.min) return { error: 'app:medical.examRange' };
    return { day };
}

/** "vrijedi do" shown: the one chosen (shorter), else the worked-out day. */
export const fitShown = (d: ExamDraft, months: number): string => d.fit ?? fitUntilFor(d.exam, months);

/** EXACTLY TODAY'S BODY (POST /members/:id/medical): the exam; FitUntil only when shorter; the consent only for a minor. */
export const examInput = (d: ExamDraft, months: number, minor: boolean): MedicalCheckInput => {
    const worked = fitUntilFor(d.exam, months);
    const fit = d.fit && d.fit < worked ? d.fit : null;
    return { ExamDate: d.exam, ...(fit ? { FitUntil: fit } : {}), ...(minor ? { GuardianConsent: d.consent ? 1 : 0 } : {}) };
};

/** An exam's row: "Pregled … → vrijedi do … · skraćeno" and who entered / confirmed it, and the consent (A 246). */
export interface ExamWords {
    day: (d: string | null | undefined) => string;
    enteredBy: (kind: MedicalCheckRow['EnteredBy']) => string;
}
export function examRow(c: MedicalCheckRow, t: Tr, w: ExamWords): { title: string; line: string } {
    const by = c.EnteredBy === 'staff' ? t('app:medical.enteredByName', { name: c.EnteredByName }) : `${w.enteredBy(c.EnteredBy)} (${c.EnteredByName})`;
    const conf = c.ConfirmedAt ? (c.EnteredBy === 'staff' ? '' : t('app:medical.confirmedBy', { name: c.ConfirmedByName })) : t('app:medical.notConfirmed');
    const consent = c.GuardianConsent === 0 ? t('app:medical.consentNo') : c.GuardianConsent === 1 ? t('app:medical.consentYes') : '';
    return {
        title: `${t('app:medical.checkLine', { exam: w.day(c.ExamDate), fit: w.day(c.FitUntil) })}${Number(c.Shortened) === 1 ? ` · ${t('app:medical.shortened')}` : ''}`,
        line: [by, conf, consent].filter(Boolean).join(' · '),
    };
}

/** The block's Što je ovo?: the interval, the closed note (staff), what a parent's entry is, dates only (A 246, 247, 120). */
export const medicalWhatIs = (variant: 'staff' | 'parent', months: number | null): Array<string | { key: string; vars: Record<string, number> }> => [
    { key: 'app:medical.interval', vars: { n: months ?? 12 } },
    variant === 'staff' ? 'app:medical.closedNote' : 'app:medical.parentNote',
    'app:medical.datesOnly',
];
