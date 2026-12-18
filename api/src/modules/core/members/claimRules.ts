import { randomInt } from 'crypto';

/**
 * GUARDIANS, INVITATIONS AND CLAIMS in one readable place (PLAN §3.2, §4.1 steps 4-7, §9 questions 9 and 10; task 10).
 * THE PROCEDURES DECIDE (MemberClaimApply, MemberInviteQueue, MemberClaimByCode, MemberPayersGet, GuardiansAge18Run ...);
 * these are the same rules as constants and pure functions, for the DTOs, the letters, the screens and the specs
 * (claims.spec.ts holds the procs to this file).
 */

// ---- the claim code of the printed letter -------------------------------------------------------------------------

/** No 0 / O, 1 / I / L: a code is typed from paper by a parent. 31 symbols. */
export const CLAIM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** Ten symbols, printed as XXXXX-XXXXX: 31^10 = 8 * 10^14 codes, behind a throttle of a few wrong tries an hour. */
export const CLAIM_CODE_LENGTH = 10;
/** A letter travels in a school bag: the code lives this long. A used code is dead at once. */
export const CLAIM_CODE_DAYS = 90;
/** The keyed hash's scope (common/crypto: hashField): a database dump holds no working code. */
export const CLAIM_CODE_SCOPE = 'claim-code';

/** A new code, as stored nowhere: 'K7M2PXQ4RT'. */
export function newClaimCode(): string {
    let code = '';
    for (let i = 0; i < CLAIM_CODE_LENGTH; i++) code += CLAIM_CODE_ALPHABET[randomInt(CLAIM_CODE_ALPHABET.length)];
    return code;
}
/** As printed and as the link carries it: 'K7M2P-XQ4RT'. */
export const formatClaimCode = (code: string): string => `${code.slice(0, 5)}-${code.slice(5)}`;
/**
 * What somebody typed or scanned, as the code that is hashed: upper case, no spaces or dashes. null = not a code's
 * shape (the controller counts that as a wrong code too: a malformed try is a try).
 */
export function normaliseClaimCode(input: unknown): string | null {
    if (typeof input !== 'string') return null;
    const code = input.toUpperCase().replace(/[\s\-_.]/g, '');
    if (code.length !== CLAIM_CODE_LENGTH) return null;
    for (const ch of code) if (!CLAIM_CODE_ALPHABET.includes(ch)) return null;
    return code;
}

// ---- the wrong-code throttle (iZgrada's wrongCodeThrottle, per account AND per address) ----------------------------

/** Wrong codes an hour for one account, and for one IP address (a family behind one router shares it). */
export const WRONG_CODES_PER_ACCOUNT = 5;
export const WRONG_CODES_PER_IP = 20;
export const WRONG_CODE_WINDOW_MS = 3_600_000;

/**
 * In memory (the API runs as one instance; a restart forgets, which only ever helps the person). ONLY A WRONG CODE
 * COUNTS: a parent who types the right one is never slowed down. The clock is passed in for the spec.
 */
export class WrongCodeThrottle {
    private readonly tries = new Map<string, number[]>();

    constructor(private readonly limit: number, private readonly windowMs = WRONG_CODE_WINDOW_MS) { }

    private recent(key: string, now: number): number[] {
        const list = (this.tries.get(key) ?? []).filter((t) => now - t < this.windowMs);
        if (list.length === 0) this.tries.delete(key); else this.tries.set(key, list);
        return list;
    }
    /** true = this key has used up its wrong codes for the window. */
    public blocked(key: string, now = Date.now()): boolean { return this.recent(key, now).length >= this.limit; }
    public wrong(key: string, now = Date.now()): void {
        this.tries.set(key, [...this.recent(key, now), now]);
        if (this.tries.size > 20000) for (const k of this.tries.keys()) this.recent(k, now);
    }
}

// ---- who may claim what (MemberClaimApply, MemberInviteQueue) -----------------------------------------------------

/** What a claimer says they are: a guardian's relation. The claim always gives level full. */
export const CLAIM_RELATIONS = ['mother', 'father', 'legal_guardian'] as const;
export type ClaimRelation = (typeof CLAIM_RELATIONS)[number];
/** What the club's record says an invited address is (MemberInvites.Relation). */
export const INVITE_RELATIONS = ['mother', 'father', 'legal_guardian', 'other', 'self'] as const;
export const CLAIM_AS = ['guardian', 'self'] as const;
export type ClaimAs = (typeof CLAIM_AS)[number];

/** 'self' -- an adult member, or a child's own account -- only from this age BY THE RECORD'S BIRTH DATE. */
export const SELF_CLAIM_MIN_AGE = 16;
/** From this age a guardian cannot claim the record: the member does. And the guardians' links end (the rule at 18). */
export const FULL_AGE = 18;
/** The notice goes out this many days before the 18th birthday. */
export const AGE18_NOTICE_DAYS = 30;

/** Why MemberInviteQueue did not queue an invitation (the batch's `Skip`). */
export const INVITE_SKIPS = ['noEmail', 'left', 'noBirthDate', 'under16', 'adult', 'claimed', 'tied'] as const;
export type InviteSkip = (typeof INVITE_SKIPS)[number];

/** A member's state for the console (ClubMembersList / ClubMemberGet `ClaimState`). 'letter' = a live claim code. */
export const CLAIM_STATES = ['none', 'invited', 'letter', 'claimed'] as const;
/** MemberInvites.Status, plus 'expired' as the lists show a pending one past its 14 days. */
export const INVITE_STATUSES = ['queued', 'pending', 'accepted', 'declined', 'revoked', 'failed', 'expired'] as const;

/** Full years on a day; null with no birth date. */
export function ageOf(birth: string | null | undefined, today: string): number | null {
    if (!birth || !/^\d{4}-\d{2}-\d{2}/.test(birth)) return null;
    const [by, bm, bd] = birth.slice(0, 10).split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/**
 * MAY THIS CLAIM BE MADE (MemberClaimApply's age rules; the proc also checks the club, the person and the link):
 *   self      only from 16 by the record's birth date; no birth date = not proven = no
 *   guardian  not for a member of full age; a record with no birth date may be claimed by a guardian
 */
export function claimAllowed(as: ClaimAs, birth: string | null | undefined, today: string): 'ok' | 'under16' | 'noBirthDate' | 'adult' {
    const age = ageOf(birth, today);
    if (as === 'self') return age === null ? 'noBirthDate' : age < SELF_CLAIM_MIN_AGE ? 'under16' : 'ok';
    return age !== null && age >= FULL_AGE ? 'adult' : 'ok';
}

/**
 * WHICH OF THE FOUR CASES a claim is (MemberClaimApply; PLAN §3.2 step 3):
 *   newPerson       a child, a record nobody claimed: a person is made and the claimer is its guardian
 *   matchedPerson   a child, a record nobody claimed, tied to a child the claimer already has (the parent's OK)
 *   samePerson      the record has a person: one more guardian of the SAME person (the second parent)
 *   self            the person is the claimer's own (or the claimer's account attaches to the record's person)
 */
export type ClaimCase = 'newPerson' | 'matchedPerson' | 'samePerson' | 'self';
export const claimCase = (as: ClaimAs, recordHasPerson: boolean, matchPersonID: number): ClaimCase =>
    as === 'self' ? 'self' : recordHasPerson ? 'samePerson' : matchPersonID > 0 ? 'matchedPerson' : 'newPerson';

// ---- payers (MemberPayersGet, MemberFeesAccessCheck) --------------------------------------------------------------

export interface PayerAdult { userID: number; level: 'full' | 'helper' }
/**
 * WHO GETS A MEMBER'S FEES: the member themself when they have an own account and are of full age; else the payer a
 * guardian named, while still tied to the member (may be a helper); else EVERY GUARDIAN. Never a minor's own account.
 */
export function payersOf(m: { ownUserID: number | null; ofFullAge: boolean; namedPayerUserID: number | null; adults: readonly PayerAdult[] }): number[] {
    if (m.ownUserID && m.ofFullAge) return [m.ownUserID];
    if (m.namedPayerUserID && m.adults.some((a) => a.userID === m.namedPayerUserID)) return [m.namedPayerUserID];
    return m.adults.filter((a) => a.level === 'full').map((a) => a.userID);
}
/** MAY THIS LEVEL SEE THE MEMBER'S FEES: own and full yes; a helper only as the named payer (PLAN §2.1). */
export const maySeeFees = (level: 'own' | 'full' | 'helper' | '', isNamedPayer: boolean): boolean =>
    level === 'own' || level === 'full' || (level === 'helper' && isNamedPayer);

/**
 * WHAT A HELPER GETS OF A MEMBER RECORD (MemberMineGet's helper row; PLAN §2.1): the name, the club, the groups -- and
 * whether a guardian named them the payer. Nothing else: no number, no birth date, no address, no OIB flag, no adults,
 * no contact, no requests. claims.spec.ts compares it with the proc.
 */
export const HELPER_MEMBER_FIELDS = ['MemberID', 'ClubID', 'ClubName', 'Name', 'Surname', 'Level', 'HasLeft', 'IsPayer'] as const;
/** The sets MemberMineGet gives only to own / full. */
export const GUARDIAN_ONLY_SETS = ['adults', 'myContact', 'requests'] as const;

// ---- the guardians' requests ---------------------------------------------------------------------------------------

/** The statutory fields a guardian may ask to have corrected (PLAN §4.1 step 6: name, OIB, date of birth). */
export const CORRECTION_FIELDS = ['Name', 'Surname', 'Oib', 'BirthDate'] as const;
export type CorrectionField = (typeof CORRECTION_FIELDS)[number];
export const REQUEST_KINDS = ['correction', 'leave'] as const;
export const MEMBER_REQUEST_STATUSES = ['open', 'accepted', 'refused', 'withdrawn'] as const;

// ---- the rule at 18 (GuardiansAge18Run) ----------------------------------------------------------------------------

/** The day somebody turns `years` ('YYYY-MM-DD'; a 29 February birthday counts on 28 February, as MySQL's DATE_ADD). */
export function birthdayAt(birth: string, years: number): string {
    const [y, m, d] = birth.slice(0, 10).split('-').map(Number);
    const leap = (n: number): boolean => (n % 4 === 0 && n % 100 !== 0) || n % 400 === 0;
    const day = m === 2 && d === 29 && !leap(y + years) ? 28 : d;
    return `${String(y + years)}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
const addDays = (day: string, n: number): string => {
    const t = new Date(`${day}T00:00:00Z`);
    t.setUTCDate(t.getUTCDate() + n);
    return t.toISOString().slice(0, 10);
};
/**
 * What the daily step does for one person today:
 *   end     of full age and did not say "keep them": the guardians' links end
 *   notice  turns 18 within 30 days, not noticed yet, did not say "keep them": the notice goes out
 *   none    otherwise (no birth date = never)
 */
export function age18Action(p: { birth: string | null; keepGuardians: boolean; noticed: boolean; hasAdults: boolean }, today: string): 'end' | 'notice' | 'none' {
    if (!p.birth || !p.hasAdults || p.keepGuardians) return 'none';
    const on = birthdayAt(p.birth, FULL_AGE);
    if (on <= today) return 'end';
    if (!p.noticed && on <= addDays(today, AGE18_NOTICE_DAYS)) return 'notice';
    return 'none';
}

const RELATION_HR: Record<string, string> = { mother: 'mama', father: 'tata', legal_guardian: 'skrbnik', other: 'roditelj / skrbnik', self: 'član osobno' };
const RELATION_EN: Record<string, string> = { mother: 'mother', father: 'father', legal_guardian: 'legal guardian', other: 'parent / guardian', self: 'the member' };
export const inviteRelationLabel = (r: string, lang: 'hr' | 'en'): string => (lang === 'hr' ? RELATION_HR : RELATION_EN)[r] ?? r;
