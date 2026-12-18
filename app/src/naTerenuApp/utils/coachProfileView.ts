import { COACH_PROFILE_KEYS, type CoachPage, type CoachProfileFields, type CoachProposal, type CoachWarning } from '@library/services/backgroundService';

import { addMonths, clampDate } from './dateStep';

/**
 * MOJ PROFIL TRENERA (task 21, rebuilt for one hand in task 53; docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil
 * trenera", Appendix A.14 items 135-140): screens/KlubCoachProfileScreen's rules.
 *   * the page: the name and my groups as the answer, the club's 13 fields as Facts (as before), Upozorenja and Moji prijedlozi
 *     as rows to their pages (MY warnings only, MY proposals with no withdraw: the API's `CoachProfileSets`), "Predložite
 *     izmjenu" the bottom button only with `my.CanPropose` (the API's, as before);
 *   * the proposal: Što mijenjate? with each field a row showing its value, each opening its own question -- a Stepper for
 *     Razina 1-5, Razina mentora 3-5 and the hours, a switch row for Registar, Pedagoške and Ugovor, a DateStep for the dates
 *     (no more GGGG-MM-DD typed), typed for Broj u Registru, Mentor, Licencija --, Pošalji prijedlog sending ONLY THE CHANGED
 *     FIELDS as before (`formOf`, `fieldsOf`, `proposalChanges` moved here unchanged from the screen); leaving with changes asks;
 *     a pull never resets an open proposal (the screen keeps the draft apart from the loaded page).
 * THE API DECIDES (C TM, 117904 for anybody else; `my.CanPropose`; `profileValuesCode`'s ranges, 117905 / 117911 / 117912): the
 * steppers' and the dates' ranges below are the API's, so a press cannot leave them; the API checks again. Pure: no React, no
 * i18n (the keys are written whole), tested in utils/__tests__/coachProfileView.test.ts.
 */

/** i18next's `t`, as far as this file uses it. */
type T = (key: string, vars?: Record<string, unknown>) => string;

export type CoachKey = (typeof COACH_PROFILE_KEYS)[number];

export const FIELD_KEY: Record<CoachKey, string> = {
    Level: 'app:coachProfile.field.Level', InRegister: 'app:coachProfile.field.InRegister', RegisterNumber: 'app:coachProfile.field.RegisterNumber',
    Pedagogical: 'app:coachProfile.field.Pedagogical', MentorName: 'app:coachProfile.field.MentorName', MentorLevel: 'app:coachProfile.field.MentorLevel',
    LicenceNumber: 'app:coachProfile.field.LicenceNumber', LicenceValidUntil: 'app:coachProfile.field.LicenceValidUntil',
    TrainingHours: 'app:coachProfile.field.TrainingHours', TrainingFrom: 'app:coachProfile.field.TrainingFrom', HasContract: 'app:coachProfile.field.HasContract',
    ContractFrom: 'app:coachProfile.field.ContractFrom', BirthDate: 'app:coachProfile.field.BirthDate',
};
const WARNING_KEY: Record<string, string> = {
    noCheck: 'app:coachProfile.warning.noCheck', level1Alone: 'app:coachProfile.warning.level1Alone',
    notInRegister: 'app:coachProfile.warning.notInRegister', licence: 'app:coachProfile.warning.licence',
};
const STATUS_KEY: Record<string, string> = {
    open: 'app:coachProfile.status.open', accepted: 'app:coachProfile.status.accepted', refused: 'app:coachProfile.status.refused', withdrawn: 'app:coachProfile.status.withdrawn',
};

// ── The words (as before) ──────────────────────────────────────────────────────────────────────────────────────────────

const hrDay = (d: string | null | undefined): string => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}.` : '—');
const isYesNo = (k: string) => k === 'InRegister' || k === 'Pedagogical' || k === 'HasContract';

/** A field's value in words (as before): "da" / "ne", a date "16.12.2026.", '—' for none. */
export function valueText(t: T, k: string, v: unknown): string {
    if (v === null || v === undefined || v === '') return '—';
    if (isYesNo(k)) return Number(v) === 1 || v === true ? t('app:coachProfile.yes') : t('app:coachProfile.no');
    if (/(Until|From|Date)$/.test(k)) return hrDay(String(v));
    return String(v);
}

/** A warning in words (as before), the group after it: "Licencija istječe za 20 dana · U11". */
export function warningText(t: T, w: CoachWarning): string {
    const words = w.Kind === 'licence' ? t('app:coachProfile.warning.licence', { n: w.DaysLeft ?? 0 })
        : w.Kind === 'notInRegister' && Number(w.Unknown) === 1 ? t('app:coachProfile.warning.notInRegisterUnknown')
            : t(WARNING_KEY[w.Kind] ?? 'app:coachProfile.warning.noCheck');
    return `${words}${w.GroupName ? ` · ${w.GroupName}` : ''}`;
}

/** A proposal's changes ("Sati usavršavanja (3 god.): 22; …") and its state ("čeka odluku · the reason"), as before. */
export function proposalLines(t: T, p: CoachProposal): { changes: string; state: string } {
    return {
        changes: Object.entries(p.Changes ?? {}).map(([k, v]) => `${FIELD_KEY[k as CoachKey] ? t(FIELD_KEY[k as CoachKey]) : k}: ${valueText(t, k, v)}`).join('; '),
        state: `${t(STATUS_KEY[p.Status ?? 'open'] ?? 'app:coachProfile.status.open')}${p.Reason ? ` · ${p.Reason}` : ''}`,
    };
}

// ── The page ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The 13 fields as the page's Facts, in their order (as before), '—' for none; the club entered nothing: all '—'. */
export function profileFacts(t: T, page: CoachPage): [string, string][] {
    const p = page.profile as unknown as Record<string, unknown> | null;
    return COACH_PROFILE_KEYS.map((k) => [t(FIELD_KEY[k]), valueText(t, k, p ? p[k] : null)]);
}

/** What the page shows beside the Facts: the two rows (with their counts) or "Nema upozorenja.", and the bottom button. */
export function profileView(page: CoachPage): { warnings: number; proposals: number; canPropose: boolean; nothingYet: boolean } {
    return {
        warnings: page.warnings.length,
        proposals: page.proposals.length,
        canPropose: Number(page.my.CanPropose) === 1,
        nothingYet: !page.profile,
    };
}

/** Što je ovo? on the page: the warnings' footnote (§2), then what a proposal does. */
export const PROFILE_WHAT_IS = ['app:coachProfile.warningsHint', 'app:coachProfile.formHint'] as const;

// ── The proposal (moved unchanged from the screen) ─────────────────────────────────────────────────────────────────────

/** The proposal's answers as the form holds them: numbers and dates as strings ('' = none), the three yes / no as booleans. */
export interface ProposalForm {
    Level: string; InRegister: boolean; RegisterNumber: string; Pedagogical: boolean; MentorName: string; MentorLevel: string;
    LicenceNumber: string; LicenceValidUntil: string; TrainingHours: string; TrainingFrom: string; HasContract: boolean; ContractFrom: string; BirthDate: string;
}

export const formOf = (p: CoachPage['profile']): ProposalForm => ({
    Level: p?.Level ? String(p.Level) : '', InRegister: Number(p?.InRegister ?? 0) === 1, RegisterNumber: p?.RegisterNumber ?? '', Pedagogical: Number(p?.Pedagogical ?? 0) === 1,
    MentorName: p?.MentorName ?? '', MentorLevel: p?.MentorLevel ? String(p.MentorLevel) : '', LicenceNumber: p?.LicenceNumber ?? '', LicenceValidUntil: p?.LicenceValidUntil ?? '',
    TrainingHours: p?.TrainingHours !== null && p?.TrainingHours !== undefined ? String(p.TrainingHours) : '', TrainingFrom: p?.TrainingFrom ?? '',
    HasContract: Number(p?.HasContract ?? 0) === 1, ContractFrom: p?.ContractFrom ?? '', BirthDate: p?.BirthDate ?? '',
});

export const fieldsOf = (f: ProposalForm): CoachProfileFields => ({
    Level: f.Level ? Number(f.Level) : null, InRegister: f.InRegister ? 1 : 0, RegisterNumber: f.RegisterNumber.trim() || null, Pedagogical: f.Pedagogical ? 1 : 0,
    MentorName: f.MentorName.trim() || null, MentorLevel: f.MentorLevel ? Number(f.MentorLevel) : null, LicenceNumber: f.LicenceNumber.trim() || null,
    LicenceValidUntil: f.LicenceValidUntil.trim() || null, TrainingHours: f.TrainingHours.trim() ? Number(f.TrainingHours) : null, TrainingFrom: f.TrainingFrom.trim() || null,
    HasContract: f.HasContract ? 1 : 0, ContractFrom: f.HasContract ? (f.ContractFrom.trim() || null) : null, BirthDate: f.BirthDate.trim() || null,
});

/** WHAT IS SENT (as before): only the fields whose value differs from the profile's, each with its new value (null empties). */
export function proposalChanges(profile: CoachPage['profile'], form: ProposalForm): Partial<Record<CoachKey, unknown>> {
    const before = fieldsOf(formOf(profile)) as Record<string, unknown>;
    const after = fieldsOf(form) as Record<string, unknown>;
    const changes: Partial<Record<CoachKey, unknown>> = {};
    for (const k of COACH_PROFILE_KEYS) if (String(after[k] ?? null) !== String(before[k] ?? null)) changes[k] = after[k] ?? null;
    return changes;
}

/** Whether leaving the proposal asks (§2: "leaving with changes asks"), and whether Pošalji prijedlog may send. */
export const proposalChanged = (changes: Partial<Record<CoachKey, unknown>>): boolean => Object.keys(changes).length > 0;

/** How each field is answered (§2): a Stepper, a switch row, a DateStep, or typed. */
export type FieldEditor =
    | { kind: 'stepper'; min: number; max: number }
    | { kind: 'switch' }
    | { kind: 'date' }
    | { kind: 'text'; max: number };

/**
 * The editors; the ranges are the API's (`profileValuesCode`: Razina 1-5, Razina mentora 3-5, hours 0-2000; the DTO's lengths 30, 101,
 * 40); a stepper's none is '' (its off end below the range, "Nije upisano").
 */
export const FIELD_EDITOR: Record<CoachKey, FieldEditor> = {
    Level: { kind: 'stepper', min: 1, max: 5 },
    InRegister: { kind: 'switch' },
    RegisterNumber: { kind: 'text', max: 30 },
    Pedagogical: { kind: 'switch' },
    MentorName: { kind: 'text', max: 101 },
    MentorLevel: { kind: 'stepper', min: 3, max: 5 },
    LicenceNumber: { kind: 'text', max: 40 },
    LicenceValidUntil: { kind: 'date' },
    TrainingHours: { kind: 'stepper', min: 0, max: 2000 },
    TrainingFrom: { kind: 'date' },
    HasContract: { kind: 'switch' },
    ContractFrom: { kind: 'date' },
    BirthDate: { kind: 'date' },
};

/** Što mijenjate?'s rows in the old form's order; Broj u Registru only "in the register", Ugovor od only with a contract (as before). */
export function proposalRows(f: ProposalForm): CoachKey[] {
    return COACH_PROFILE_KEYS.filter((k) => (k === 'RegisterNumber' ? f.InRegister : k === 'ContractFrom' ? f.HasContract : true));
}

/** A field's value as its row shows it (the draft's), and the profile's own when it was changed ("prije: …"). */
export function rowValue(t: T, f: ProposalForm, k: CoachKey): string {
    return valueText(t, k, (fieldsOf(f) as Record<string, unknown>)[k]);
}

/** `day` minus `n` years, as the API counts it (MySQL's INTERVAL: 29 Feb → 28 Feb). */
const yearsBefore = (day: string, n: number): string => addMonths(day, -12 * n);

/** A date field's range (the API's `profileValuesCode`): a press cannot leave it. */
export function dateBounds(k: CoachKey, today: string): { min: string; max: string } {
    switch (k) {
        case 'LicenceValidUntil': return { min: '1990-01-01', max: yearsBefore(today, -20) };
        case 'TrainingFrom': return { min: yearsBefore(today, 10), max: today };
        case 'ContractFrom': return { min: '1950-01-01', max: yearsBefore(today, -1) };
        default: return { min: yearsBefore(today, 100), max: yearsBefore(today, 14) };
    }
}

/** The date an empty date field starts on when one is chosen: today (a birth date 30 years back), inside its range. */
export function dateStart(k: CoachKey, today: string): string {
    const b = dateBounds(k, today);
    return clampDate(k === 'BirthDate' ? yearsBefore(today, 30) : today, b);
}

/** A stepper field's number (null = none: the Stepper's off end, "Nije upisano"), and back to the form's string. */
export const stepperOf = (s: string): number | null => (s.trim() === '' ? null : Number(s));
export const stepperText = (v: number | null): string => (v === null ? '' : String(v));
