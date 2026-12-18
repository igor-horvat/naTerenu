import { CONSENT_PURPOSES, CONSENT_VERSIONS, ConsentPurpose, isConsentPurpose } from '../../../common/legal/consentTexts';
import { FULL_AGE, ageOf } from './claimRules';

/**
 * THE SIGN-UP FORM AND CONSENTS in one readable place (PLAN §3.3, §5.12; task 11). THE PROCEDURES DECIDE
 * (SignupRequestCreate, ClubSignupRequestDecide, MemberConsentSet, MemberConsentCheck ...); these are the same rules as
 * constants and pure functions, for the DTOs, the controllers, the export and the specs (signup.spec.ts holds the procs
 * to this file).
 */

// ---- the club's form ----------------------------------------------------------------------------------------------

export const QUESTION_KINDS = ['text', 'choice', 'yesno'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export const MAX_QUESTIONS = 20;
export const MAX_OPTIONS = 20;
/** The other guardians typed on the form (the sender is the first contact by themself). */
export const MAX_SIGNUP_CONTACTS = 3;
export const SIGNUP_CONTACT_RELATIONS = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other'] as const;

/** 'photos_internal,public_web' as the purposes we know, IN OUR ORDER (never the stored order, never an unknown word). */
export function parsePurposes(csv: unknown): ConsentPurpose[] {
    const have = new Set((typeof csv === 'string' ? csv : '').split(',').map((s) => s.trim()).filter(isConsentPurpose));
    return CONSENT_PURPOSES.filter((p) => have.has(p));
}

// ---- who signs up, and the age filter of the groups ----------------------------------------------------------------

export const SIGNUP_WHO = ['child', 'self'] as const;
export type SignupWho = (typeof SIGNUP_WHO)[number];

/**
 * MAY THIS PERSON BE SIGNED UP THIS WAY (SignupRequestCreate's age rules):
 *   child  a date of birth, under 18: the sender signs as the guardian
 *   self   a date of birth, 18 or over: a 16-17-year-old with an own account does not sign up alone (PLAN §3.3)
 */
export function signupWhoAllowed(who: SignupWho, birth: string | null | undefined, today: string): 'ok' | 'noBirthDate' | 'adult' | 'minor' {
    const age = ageOf(birth, today);
    if (age === null || (birth ?? '') > today) return 'noBirthDate';
    if (who === 'child') return age >= FULL_AGE ? 'adult' : 'ok';
    return age < FULL_AGE ? 'minor' : 'ok';
}

export interface AgeGroup { BornFrom: string | null; BornTo: string | null }
const day = (v: string | null | undefined): string | null => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);
/**
 * THE AGE FILTER (SignupRequestCreate applies the same rule in SQL): a group fits a date of birth when
 * BornFrom <= birth <= BornTo; a missing limit is open; a group with no limits fits everybody. No date = nothing to
 * filter by: every group is offered until the date is typed.
 */
export function groupFitsBirth(g: AgeGroup, birth: string | null | undefined): boolean {
    const b = day(birth);
    if (!b) return true;
    const from = day(g.BornFrom); const to = day(g.BornTo);
    return (!from || b >= from) && (!to || b <= to);
}
export const groupsForBirth = <T extends AgeGroup>(groups: readonly T[], birth: string | null | undefined): T[] => groups.filter((g) => groupFitsBirth(g, birth));

// ---- the request's states -------------------------------------------------------------------------------------------

export const SIGNUP_STATUSES = ['open', 'approved', 'refused', 'withdrawn'] as const;
export type SignupStatus = (typeof SIGNUP_STATUSES)[number];
/** What the secretary does (ClubSignupRequestDecide) and what the sender does (SignupRequestWithdraw / Answer). */
export const SIGNUP_ACTIONS = ['approve', 'refuse', 'question'] as const;
export type SignupAction = (typeof SIGNUP_ACTIONS)[number] | 'withdraw' | 'answer';
/**
 * THE REQUEST'S STATES: only an OPEN request moves. approve -> approved, refuse -> refused, withdraw -> withdrawn;
 * a question back and its answer LEAVE IT OPEN. null = not allowed (a decided request is final).
 */
export function nextSignupStatus(status: SignupStatus, action: SignupAction): SignupStatus | null {
    if (status !== 'open') return null;
    return action === 'approve' ? 'approved' : action === 'refuse' ? 'refused' : action === 'withdraw' ? 'withdrawn' : 'open';
}
/** A refusal and a question need their text. */
export const actionNeedsText = (action: SignupAction): boolean => action === 'refuse' || action === 'question' || action === 'answer';

// ---- the club's questions and their answers -------------------------------------------------------------------------

export interface FormQuestion { QuestionID: number; Kind: string; Label: string; Options: unknown; Required: number }
export interface AnswerIn { QuestionID: number; Value: string }
export interface AnswerOut { QuestionID: number; Label: string; Kind: string; Value: string }
export const optionsOf = (q: Pick<FormQuestion, 'Options'>): string[] => {
    let o: unknown = q.Options;
    if (typeof o === 'string') { try { o = JSON.parse(o); } catch { o = []; } }
    return Array.isArray(o) ? o.filter((x): x is string => typeof x === 'string') : [];
};
/**
 * The answers against THE FORM AS IT IS NOW: every required question answered, a choice among its options, yes / no as
 * 'yes' | 'no', a text at most 500. Answers to questions that are not on the form are dropped. The result is what the
 * request keeps: each answer WITH THE QUESTION'S LABEL AS IT WAS ASKED.
 */
export function checkAnswers(questions: readonly FormQuestion[], answers: readonly AnswerIn[]): { ok: true; answers: AnswerOut[] } | { ok: false; reason: 'required' | 'value' } {
    const given = new Map(answers.map((a) => [Number(a.QuestionID), String(a.Value ?? '').trim()]));
    const out: AnswerOut[] = [];
    for (const q of questions) {
        const v = given.get(Number(q.QuestionID)) ?? '';
        if (v === '') {
            if (Number(q.Required) === 1) return { ok: false, reason: 'required' };
            continue;
        }
        if (q.Kind === 'yesno' && v !== 'yes' && v !== 'no') return { ok: false, reason: 'value' };
        if (q.Kind === 'choice' && !optionsOf(q).includes(v)) return { ok: false, reason: 'value' };
        if (v.length > 500) return { ok: false, reason: 'value' };
        out.push({ QuestionID: Number(q.QuestionID), Label: q.Label, Kind: q.Kind, Value: v });
    }
    return { ok: true, answers: out };
}

// ---- consents ---------------------------------------------------------------------------------------------------------

export interface SignedConsent { Purpose: string; Given: 0 | 1; Version: string }
/**
 * WHAT THE FORM'S SENDER SIGNS, with the versions stamped HERE (never by the client): the notice and the rules must
 * both be accepted (null otherwise); every optional purpose THE FORM ASKS gets a row, yes or no -- a switch left off
 * is a "no" on record. A purpose the form does not ask is not recorded.
 */
export function signedOnForm(asked: readonly ConsentPurpose[], input: { Notice: number; Rules: number; Purposes?: Record<string, unknown> }, rulesVersion: string): SignedConsent[] | null {
    if (Number(input.Notice) !== 1 || Number(input.Rules) !== 1) return null;
    const yes = (p: string): 0 | 1 => { const v = input.Purposes?.[p]; return v === 1 || v === true || v === '1' ? 1 : 0; };
    return [
        { Purpose: 'notice', Given: 1, Version: CONSENT_VERSIONS.notice },
        { Purpose: 'rules', Given: 1, Version: rulesVersion },
        ...asked.map((p) => ({ Purpose: p, Given: yes(p), Version: CONSENT_VERSIONS[p] })),
    ];
}
/** The version the API stamps for a purpose signed now ('rules': the club's own). */
export const versionFor = (purpose: string, rulesVersion: string): string =>
    purpose === 'rules' ? rulesVersion : (CONSENT_VERSIONS as Record<string, string>)[purpose] ?? '';

/**
 * WHO MAY SIGN A MEMBER'S CONSENT (MemberConsentSet applies the same rule in SQL; PLAN §2.1, §3.3, §9 question 10):
 *   full    a GUARDIAN of a member under 18: ok. Of a member of full age (kept on after 18): 'adult' -- the member signs
 *   helper  pratnja: never
 *   own     the member: only of full age; 16-17 with an own account: 'minor' -- the guardian signs
 * A record with no date of birth: a guardian's child is a child; an own account is an adult member.
 */
export function maySignConsent(level: 'own' | 'full' | 'helper' | '', birth: string | null | undefined, today: string): 'ok' | 'none' | 'helper' | 'minor' | 'adult' {
    if (level === '') return 'none';
    if (level === 'helper') return 'helper';
    const age = ageOf(birth, today);
    const adult = age === null ? level === 'own' : age >= FULL_AGE;
    if (level === 'own') return adult ? 'ok' : 'minor';
    return adult ? 'adult' : 'ok';
}

export interface ConsentRow { ConsentID?: number; MemberID?: number; Purpose: string; Given: number; TextVersion?: string; SignedAt?: unknown; SignedByName?: string }
/**
 * THE CURRENT STATE PER PURPOSE: the NEWEST row of each (the highest ConsentID; rows without an id count in the order
 * given, last wins). The table is append-only, so this is the only way a state is ever read.
 */
export function currentConsents<T extends ConsentRow>(rows: readonly T[]): Map<string, T> {
    const out = new Map<string, T>();
    rows.forEach((r, i) => {
        const have = out.get(r.Purpose);
        const id = (x: ConsentRow, at: number): number => (typeof x.ConsentID === 'number' ? x.ConsentID : at);
        if (!have || id(r, i) >= id(have, -1)) out.set(r.Purpose, r);
    });
    return out;
}
/** "HAS THIS MEMBER CONSENT X NOW?" (MemberConsentCheck's twin): the newest row of X says yes. No row = no. */
export const hasConsent = (rows: readonly ConsentRow[], purpose: string): boolean => Number(currentConsents(rows).get(purpose)?.Given ?? 0) === 1;

export type ConsentStateName = 'given' | 'refused' | 'none';
export interface ConsentState {
    Purpose: string; State: ConsentStateName; Required: 0 | 1;
    /** The newest row was signed under an older text than the one published now: ask again. */
    Outdated: 0 | 1;
    Version: string; SignedAt: unknown; SignedByName: string;
}
/**
 * What Privole and the board's overview show for one member: the notice, the rules, then the purposes the club asks --
 * each with its state and date. `current` = that member's newest rows.
 */
export function consentStates(asked: readonly ConsentPurpose[], current: readonly ConsentRow[], rulesVersion: string): ConsentState[] {
    const now = currentConsents(current);
    return (['notice', 'rules', ...asked] as string[]).map((p) => {
        const r = now.get(p);
        const version = versionFor(p, rulesVersion);
        return {
            Purpose: p,
            State: !r ? 'none' : Number(r.Given) === 1 ? 'given' : 'refused',
            Required: p === 'notice' || p === 'rules' ? 1 : 0,
            Outdated: r && version !== '' && (r.TextVersion ?? '') !== version ? 1 : 0,
            Version: r?.TextVersion ?? '', SignedAt: r?.SignedAt ?? null, SignedByName: r?.SignedByName ?? '',
        };
    });
}
/**
 * WHAT IS MISSING (the first run after a claim asks for these; the overview counts them): a purpose nobody answered
 * yet, or one answered under an older text. A "no" is an answer: it is not missing.
 */
export const missingConsents = (states: readonly ConsentState[]): string[] => states.filter((s) => s.State === 'none' || s.Outdated === 1).map((s) => s.Purpose);

// ---- the board's overview ---------------------------------------------------------------------------------------------

export interface OverviewMember { MemberID: number; MemberNo: number; Name: string; Surname: string; BirthDate: unknown; Groups: string; CanSign: number }
export interface OverviewRow extends OverviewMember { States: ConsentState[]; Missing: number }
/** The two sets of ClubConsentsOverview as one row per member, with what is missing counted. */
export function overviewRows(members: readonly OverviewMember[], current: readonly ConsentRow[], asked: readonly ConsentPurpose[], rulesVersion: string): OverviewRow[] {
    const byMember = new Map<number, ConsentRow[]>();
    for (const r of current) {
        const id = Number(r.MemberID ?? 0);
        byMember.set(id, [...(byMember.get(id) ?? []), r]);
    }
    return members.map((m) => {
        const states = consentStates(asked, byMember.get(Number(m.MemberID)) ?? [], rulesVersion);
        return { ...m, States: states, Missing: missingConsents(states).length };
    });
}
/** The overview's totals: per purpose how many said yes, no, nothing. */
export function overviewTotals(rows: readonly OverviewRow[]): Array<{ Purpose: string; Given: number; Refused: number; None: number }> {
    const out = new Map<string, { Purpose: string; Given: number; Refused: number; None: number }>();
    for (const r of rows) {
        for (const s of r.States) {
            const t = out.get(s.Purpose) ?? { Purpose: s.Purpose, Given: 0, Refused: 0, None: 0 };
            if (s.State === 'given') t.Given += 1; else if (s.State === 'refused') t.Refused += 1; else t.None += 1;
            out.set(s.Purpose, t);
        }
    }
    return [...out.values()];
}

/** The purposes' Croatian names for the export (a file the club keeps; the screens have their own i18n). */
export const PURPOSE_HR: Record<string, string> = {
    notice: 'Obavijest o obradi', rules: 'Pravila kluba', photos_internal: 'Fotografije unutar kluba', public_web: 'Mrežna stranica kluba',
    social_media: 'Društvene mreže', live_stream: 'Prijenos uživo', recording_archive: 'Arhiva snimki', results_names: 'Rezultati s imenom',
};
export const STATE_HR: Record<ConsentStateName, string> = { given: 'da', refused: 'ne', none: '' };
