/**
 * MEMBERS in one readable place (PLAN §4.0-§4.2, §5.4, §5.7, §5.12; task 08). THE PROCEDURES DECIDE (ClubMemberSave,
 * ClubMembersList, ClubMemberGet, ClubMembersRegisterGet, MemberAccessCheck ...); these constants say the same thing for
 * the DTOs, the screens and the specs (members.spec.ts holds the procs to this file).
 */

/** ClubMembers.Category (PLAN §6): redovni, podupirući, počasni, član tijela. */
export const MEMBER_CATEGORIES = ['active', 'supporting', 'honorary', 'executive'] as const;
export type MemberCategory = (typeof MEMBER_CATEGORIES)[number];
const CATEGORY_LABEL: Record<MemberCategory, { hr: string; en: string }> = {
    active: { hr: 'redovni', en: 'full' },
    supporting: { hr: 'podupirući', en: 'supporting' },
    honorary: { hr: 'počasni', en: 'honorary' },
    executive: { hr: 'član tijela', en: 'board member' },
};
export const categoryLabel = (c: string, lang: 'hr' | 'en'): string => CATEGORY_LABEL[c as MemberCategory]?.[lang] ?? c;

/** A contact as the club has it (MemberContacts.Relation): a guardian's relation, or the adult member themself. */
export const CONTACT_RELATIONS = ['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other', 'self'] as const;
export const MAX_CONTACTS = 6;

/** The list's filters (ClubMembersList). */
export const MEMBER_STATUSES = ['active', 'left', 'all'] as const;
export const MISSING_KINDS = ['oib', 'birthDate', 'joined', 'address', 'group', 'contact'] as const;

/**
 * THE STATUTORY FIELDS (Zakon o udrugama čl. 12; PLAN §4.2 step 1): name, OIB, date of birth, joining date, category,
 * end date -- EXACTLY what the members list carries, and what MemberChanges logs (the name is two columns).
 */
export const STATUTORY_FIELDS = ['Name', 'Surname', 'Oib', 'BirthDate', 'JoinedDate', 'Category', 'LeftDate'] as const;
/** The six columns of the statutory list, in the order it prints them (after the member number). */
export const REGISTER_FIELDS = ['name', 'oib', 'birthDate', 'joinedDate', 'category', 'leftDate'] as const;

/**
 * WHO SEES WHICH FIELD OF A MEMBER RECORD (PLAN §2.1, §4.1 "Who", §5.12). The procs send a role exactly these columns
 * and no others ("the API does not send what the screen does not show"); members.spec.ts compares them with the SQL.
 *   wide       the president and the secretary: the whole record
 *   treasurer  names, groups and payer contacts
 *   coach      a coach and a team manager, for members now in their groups: no OIB, no address
 */
export type MemberView = 'wide' | 'treasurer' | 'coach';
export const MEMBER_PAGE_FIELDS: Readonly<Record<MemberView, readonly string[]>> = {
    wide: ['MemberID', 'ClubID', 'MemberNo', 'Name', 'Surname', 'OibEnc', 'HasOib', 'BirthDate', 'Sex', 'Address', 'PostalCode', 'City',
        'JoinedDate', 'Category', 'LeftDate', 'LeftReason', 'Note', 'IsMinor', 'Claimed', 'ClaimState', 'ClaimCodeExpiresAt', 'CreatedAt'],
    treasurer: ['MemberID', 'ClubID', 'MemberNo', 'Name', 'Surname', 'Category', 'LeftDate'],
    coach: ['MemberID', 'ClubID', 'MemberNo', 'Name', 'Surname', 'BirthDate', 'IsMinor'],
};
export const MEMBER_LIST_FIELDS: Readonly<Record<MemberView, readonly string[]>> = {
    // task 12, fees (the view MemberFeeState): `Owes` 0 | 1 is all the secretary may know ("owes / doesn't"); the treasurer
    // gets the state and the balance; a coach ONE ICON (`FeeState` ok | warn | bad), NEVER AN AMOUNT.
    wide: ['MemberID', 'MemberNo', 'Name', 'Surname', 'BirthDate', 'Sex', 'Category', 'JoinedDate', 'LeftDate', 'City', 'IsMinor', 'HasOib',
        'HasAddress', 'HasContact', 'Claimed', 'ClaimState', 'Guardians', 'Groups', 'GroupIDs', 'Owes'],
    treasurer: ['MemberID', 'MemberNo', 'Name', 'Surname', 'Category', 'LeftDate', 'Groups', 'GroupIDs', 'FeeState', 'BalanceCents'],
    coach: ['MemberID', 'MemberNo', 'Name', 'Surname', 'BirthDate', 'IsMinor', 'Groups', 'GroupIDs', 'FeeState'],
};
/** What no coach's or treasurer's row may ever carry. */
export const NEVER_FOR_COACH = ['OibEnc', 'Oib', 'HasOib', 'Address', 'PostalCode', 'City', 'Note', 'LeftReason'] as const;

export interface RoleFlags { isPresident: boolean; isTreasurer: boolean; isSecretary: boolean; isCoach: boolean; isTeamManager: boolean }
/** The view a caller's roles give (the widest wins), or null with no role. */
export function memberView(r: RoleFlags): MemberView | null {
    if (r.isPresident || r.isSecretary) return 'wide';
    if (r.isTreasurer) return 'treasurer';
    if (r.isCoach || r.isTeamManager) return 'coach';
    return null;
}
/** The OIB is returned only to the president and the secretary (PLAN §4.1 "Rule"). */
export const maySeeOib = (r: RoleFlags): boolean => r.isPresident || r.isSecretary;
/** Member records are written by the president and the secretary. */
export const mayWriteMembers = (r: RoleFlags): boolean => r.isPresident || r.isSecretary;

/**
 * Where a member's OIB lives, for the field encryption (common/crypto/fieldCrypto.ts): the CONTEXT of the ciphertext and
 * the SCOPE of the keyed hash are the club's, so a value copied to another club's row does not open and two clubs'
 * hashes cannot be joined (a club never learns a child's other clubs).
 */
export const memberOibScope = (clubID: number): string => `member-oib:${String(clubID)}`;

/** Of full age on a day (the members' view of the list: PLAN §4.2 step 3). No birth date = not known = no. */
export function isOfFullAge(birthDate: string | null | undefined, on: Date = new Date()): boolean {
    if (!birthDate) return false;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate);
    if (!m) return false;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    let age = on.getFullYear() - y;
    if (on.getMonth() + 1 < mo || (on.getMonth() + 1 === mo && on.getDate() < d)) age -= 1;
    return age >= 18;
}

/**
 * THE LIST FOR A DAY ("stanje na dan"; ClubMembersRegisterGet applies the same rule in SQL): a member is on it when they
 * had joined by that day (no joining date: listed -- missing data blocks nothing) and had not left by it; with former
 * members, also who had left by it. An end date after the day is not shown.
 */
export interface RegisterMember { JoinedDate: string | null; LeftDate: string | null }
export function onRegister(m: RegisterMember, day: string, withFormer: boolean): boolean {
    if (m.JoinedDate && m.JoinedDate > day) return false;
    const left = !!m.LeftDate && m.LeftDate <= day;
    return withFormer || !left;
}
export const leftDateOn = (m: RegisterMember, day: string): string | null => (m.LeftDate && m.LeftDate <= day ? m.LeftDate : null);

/**
 * "NOVA SEZONA" (ClubSeasonNew applies the same rule in SQL): the age limits move by the years between the two seasons'
 * starts, and with "by age" a member of a group with limits goes to the group of the same sport whose NEW limits hold
 * the birth date -- their own group when it still fits; nobody fits or no birth date = stays.
 */
export interface SeasonGroup { GroupID: number; SectionID: number; BornFrom: string | null; BornTo: string | null }
export const shiftYears = (day: string | null, years: number): string | null =>
    day ? `${String(Number(day.slice(0, 4)) + years)}${day.slice(4)}` : null;
export function nextSeasonGroup(groups: readonly SeasonGroup[], current: number, birthDate: string | null, years: number, byAge: boolean): number {
    const own = groups.find((g) => g.GroupID === current);
    if (!byAge || !own || !birthDate || (!own.BornFrom && !own.BornTo)) return current;
    const fits = (g: SeasonGroup): boolean => {
        const from = shiftYears(g.BornFrom, years); const to = shiftYears(g.BornTo, years);
        return (!!from || !!to) && (!from || birthDate >= from) && (!to || birthDate <= to);
    };
    if (fits(own)) return current;
    const others = groups.filter((g) => g.SectionID === own.SectionID && fits(g))
        .sort((a, b) => (b.BornFrom ?? '').localeCompare(a.BornFrom ?? '') || a.GroupID - b.GroupID);
    return others[0]?.GroupID ?? current;
}

/**
 * A cell for an Excel or CSV file (PLAN §5.12): a text that starts with = + - or @ (or a tab / CR) would be read as a
 * formula, so it gets a leading apostrophe.
 */
export const safeCell = (v: string): string => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

/** 'YYYY-MM-DD' -> 'dd.mm.gggg.' (the Croatian way; '' for nothing). */
export function hrDate(day: string | null | undefined): string {
    const m = day ? /^(\d{4})-(\d{2})-(\d{2})/.exec(day) : null;
    return m ? `${m[3]}.${m[2]}.${m[1]}.` : '';
}

/** A DATE cell from mysql2 as 'YYYY-MM-DD' (it arrives as a string with dateStrings, or as a Date). */
export function dayOf(v: unknown): string | null {
    if (typeof v === 'string') return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
    if (v instanceof Date && !Number.isNaN(v.getTime())) {
        return `${String(v.getFullYear())}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
    }
    return null;
}
