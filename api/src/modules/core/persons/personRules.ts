/**
 * Persons and guardian links: the rules both sides know (PLAN §1.7, §2.1, §3.2 step 4; 121_Guardians.sql). The procs
 * are the authority (GuardianAttach, GuardianRemove, GuardianLevelSet, GuardianInviteCreate); these are the same
 * rules as pure functions, for the DTOs, the mails and the tests.
 */
export const RELATIONS = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other'] as const;
export type Relation = (typeof RELATIONS)[number];

export const LEVELS = ['full', 'helper'] as const;
/** full = GUARDIAN (roditelj, skrbnik); helper = PRATNJA. */
export type Level = (typeof LEVELS)[number];

/** What PersonAccessCheck answers: the person is mine, I am its guardian, its helper, or nothing. */
export type AccessLevel = 'own' | Level | '';

/** The relations a guardian has: only these may add a child (whoever adds a child is its first guardian). */
export const GUARDIAN_RELATIONS: readonly Relation[] = ['mother', 'father', 'legal_guardian'];

/** At most this many active adults per child. */
export const MAX_ADULTS_PER_CHILD = 6;

/** A child gets an own account only from this age (Zakon o provedbi GDPR čl. 19; PLAN §3.2 step 5). */
export const OWN_ACCOUNT_MIN_AGE = 16;

/** Mother, father and legal guardian default to full (guardian); grandmother, grandfather and other to helper. */
export const defaultLevel = (relation: Relation): Level => (GUARDIAN_RELATIONS.includes(relation) ? 'full' : 'helper');

/** Full years on a day (the day itself counts). `today` and `birth` as 'YYYY-MM-DD'. */
export function ageOn(birth: string, today: string): number {
    const [by, bm, bd] = birth.split('-').map(Number);
    const [ty, tm, td] = today.split('-').map(Number);
    return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** May this child be invited to an own account today? No birth date = not proven = no. */
export const mayHaveOwnAccount = (birth: string | null | undefined, today: string): boolean =>
    typeof birth === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(birth) && ageOn(birth, today) >= OWN_ACCOUNT_MIN_AGE;

/**
 * What a level may do for the child (PLAN §2.1 table; §9 question 9's recommendation). The later tasks ask this
 * in their procs through MemberAccessCheck's level; here it is written once, for the docs and the tests.
 */
export const LEVEL_CAN: Record<Level, Record<'schedule' | 'rsvp' | 'attendance' | 'announcements' | 'fees' | 'consents' | 'medical' | 'chat' | 'polls' | 'invite', boolean>> = {
    full:   { schedule: true, rsvp: true, attendance: true, announcements: true, fees: true,  consents: true,  medical: true,  chat: true,  polls: true,  invite: true },
    helper: { schedule: true, rsvp: true, attendance: true, announcements: true, fees: false, consents: false, medical: false, chat: false, polls: false, invite: false },
};

/** May `actor` (their level for the child) invite another adult? Only a guardian. */
export const mayInvite = (actor: AccessLevel): boolean => actor === 'full';

/**
 * May `actor` end `target`'s link to the same child (GuardianRemove's rule)?
 *   anybody removes themself; a guardian removes a helper; a guardian cannot remove another guardian (our admin can,
 *   and the secretary on a written request -- task 10); a helper removes nobody else.
 */
export function mayRemove(actor: AccessLevel, target: Level, isSelf: boolean): 'ok' | 'not_yours' | 'helper' | 'guardian' {
    if (actor !== 'full' && actor !== 'helper') return 'not_yours';
    if (isSelf) return 'ok';
    if (actor !== 'full') return 'helper';
    return target === 'full' ? 'guardian' : 'ok';
}

/** May `actor` change `target`'s level (GuardianLevelSet's rule)? Only a guardian, only a helper's, never their own. */
export function mayChangeLevel(actor: AccessLevel, target: Level, isSelf: boolean): 'ok' | 'not_yours' | 'helper' | 'guardian' {
    if (actor !== 'full' && actor !== 'helper') return 'not_yours';
    if (actor !== 'full') return 'helper';
    return target === 'full' || isSelf ? 'guardian' : 'ok';
}

/** May one more adult be tied to a child that has `active` adults now? */
export const hasRoomForAdult = (active: number): boolean => active < MAX_ADULTS_PER_CHILD;

/**
 * What one adult sees of a child's OTHER adult: the name, the relation, the level -- and nothing else. The API's
 * answer is built by PersonGet's 'adults' set; this is the list of the only columns it may carry (the spec holds the
 * proc to it).
 */
export const ADULT_VISIBLE_FIELDS = ['GuardianID', 'Name', 'Surname', 'Relation', 'Level', 'IsMe'] as const;

const RELATION_LABEL: Record<Relation, { hr: string; en: string }> = {
    mother: { hr: 'mama', en: 'mother' },
    father: { hr: 'tata', en: 'father' },
    legal_guardian: { hr: 'skrbnik', en: 'legal guardian' },
    grandmother: { hr: 'baka', en: 'grandmother' },
    grandfather: { hr: 'djed', en: 'grandfather' },
    other: { hr: 'druga odrasla osoba', en: 'another adult' },
};
export const relationLabel = (relation: string, lang: 'hr' | 'en'): string =>
    RELATION_LABEL[relation as Relation]?.[lang] ?? relation;

export const levelLabel = (level: string, lang: 'hr' | 'en'): string =>
    level === 'full' ? (lang === 'hr' ? 'roditelj / skrbnik' : 'guardian') : (lang === 'hr' ? 'pratnja' : 'helper');
