import { cellText } from '../../../common/database/resultSets';
import { ConsentRow, consentStates, missingConsents, parsePurposes } from '../members/signupRules';

/**
 * HOME, THE CHILD'S PAGE AND DANAS, AS PURE FUNCTIONS (PLAN §2.3, §4.16 "Home per role, built from the flows above: no new data";
 * task 25). The API reads each part through ITS OWN PROC -- and so its own access check -- (home.service.ts) and these functions
 * only SHAPE what the procs gave: they never widen it.
 *
 *   PART       PROC (its check)                                   A HELPER (pratnja) GETS IT?
 *   people     PersonsMine (my person, my links)                  yes (the child, as pratnja)
 *   members    MembersMine (MemberAccessCheck on a list)          yes (name, club, groups)
 *   events     EventsMine (EventMyMembersFill)                    yes -- and may answer (PLAN §2.1)
 *   fees       MemberFeesMine (MemberFeesAccessCheck on a list)   only as the NAMED PAYER (the proc decides)
 *   ann.       ClubAnnouncementsMine (my recipient rows)          yes, of the child's groups (the audience rule decides)
 *   polls      PollsMine (my PollRecipients rows)                 no (PollAudienceFill leaves pratnja out)
 *   medical    MedicalMine (own / FULL guardian only; exempt)     no
 *   consents   MemberConsentsMine (own / full only)               no
 *
 * AND, BELT AND BRACES, these functions tag a row of polls / medical / consents with a person ONLY where my link is not a helper's
 * (helperSafe): if a proc ever widened, Home still would not show it under a child I only help with.
 * Every row carries PersonIDs: the people it concerns (the app's "Svi · Luka · Ema · Ja" filter).
 */

export type Row = Record<string, unknown>;
export type Level = 'own' | 'full' | 'helper';

export interface HomePerson { Key: 'me' | number; PersonID: number; Name: string; Surname: string; Level: Level }

const num = (r: Row, k: string): number => Number(r[k] ?? 0);
const json = (v: unknown): unknown => {
    if (typeof v !== 'string') return v ?? null;
    try { return JSON.parse(v) as unknown; } catch { return null; }
};
/** A Via column (announcements, polls): [{ MemberID, PersonID, Name, Relation }]. */
export const viaOf = (v: unknown): { MemberID: number; PersonID: number; Name: string; Relation: string }[] => {
    const x = json(v);
    return Array.isArray(x) ? x.map((e) => {
        const o = (e ?? {}) as Row;
        return { MemberID: num(o, 'MemberID'), PersonID: num(o, 'PersonID'), Name: cellText(o['Name']), Relation: cellText(o['Relation']) };
    }) : [];
};

/** PersonsMine's sets -> the row of people (me first in the app's chips: here as data, the app orders). */
export function homePeople(me: Row | undefined, children: readonly Row[]): HomePerson[] {
    const out: HomePerson[] = [];
    if (me && num(me, 'PersonID') > 0) out.push({ Key: 'me', PersonID: num(me, 'PersonID'), Name: cellText(me['Name']), Surname: cellText(me['Surname']), Level: 'own' });
    for (const c of children) {
        const lvl = cellText(c['Level']) === 'helper' ? 'helper' : 'full';
        out.push({ Key: num(c, 'PersonID'), PersonID: num(c, 'PersonID'), Name: cellText(c['Name']), Surname: cellText(c['Surname']), Level: lvl });
    }
    return out;
}

/** My level towards each person (own / full / helper); a person not mine is absent. */
export const levelsOf = (people: readonly HomePerson[]): Map<number, Level> => new Map(people.map((p) => [p.PersonID, p.Level]));

/** The people a Via-tagged row concerns: its children; me when it reached me as myself (no child, 'self', a player / coach / board kind). */
export function viaPersons(via: unknown, kinds: unknown, myPersonID: number): number[] {
    const v = viaOf(via);
    const ids = new Set<number>(v.map((x) => x.PersonID).filter((x) => x > 0));
    if (myPersonID > 0 && (v.length === 0 || v.some((x) => x.Relation === 'self') || /player|coach|board/.test(cellText(kinds)))) ids.add(myPersonID);
    return [...ids];
}

/** Drop the people I am only a helper of (polls, medical, consents never show under them). */
export const helperSafe = (ids: readonly number[], levels: Map<number, Level>): number[] => ids.filter((id) => levels.get(id) !== undefined && levels.get(id) !== 'helper');

export interface HomeInput {
    today: string;
    nowIso: string;
    me?: Row;
    children: readonly Row[];
    members: readonly Row[];
    events: readonly Row[];
    fees: readonly Row[];
    announcements: readonly Row[];
    polls: readonly Row[];
    medical: readonly Row[];
    consentMembers: readonly Row[];
    consentCurrent: readonly Row[];
    /** Task 70: BookingsMine's rows for today (Početna's tile while a booking is today). */
    bookings?: readonly Row[];
    /** Task 74: TournamentsMine's matches (the next 14 days; Početna shows the day's). */
    tournamentMatches?: readonly Row[];
}

export interface HomeAnswer {
    today: string;
    people: HomePerson[];
    memberships: Row[];
    events: Row[];
    fees: Row[];
    announcements: Row[];
    polls: Row[];
    warnings: Row[];
    /** Task 70: today's court bookings still to end (mine and my people's), by their start. */
    bookings: Row[];
    /** Task 74: my people's tournament matches today (Meč danas), by their time; PersonIDs = whose. */
    tournamentMatches: Row[];
    counts: { events: number; fees: number; announcements: number; important: number; polls: number; warnings: number };
}

/** How many of the next occurrences Home carries (the app shows three of the pick's). */
export const HOME_EVENTS_MAX = 60;
/** A certificate "runs out" within this many days (medicalRules' expiring). */
export const HOME_MEDICAL_DAYS = 30;

/** HOME ("Moje" mode's Početna): every part for all my people; the app filters by the pick with each row's PersonIDs. */
export function homeOf(x: HomeInput): HomeAnswer {
    const people = homePeople(x.me, x.children);
    const levels = levelsOf(people);
    const myPersonID = x.me ? num(x.me, 'PersonID') : 0;
    const memberPerson = new Map<number, number>(x.members.map((m) => [num(m, 'MemberID'), num(m, 'PersonID')]));

    const memberships = x.members.filter((m) => num(m, 'HasLeft') !== 1).map((m) => ({
        MemberID: num(m, 'MemberID'), PersonID: num(m, 'PersonID'), ClubID: num(m, 'ClubID'), ClubName: cellText(m['ClubName']),
        ClubStatus: cellText(m['ClubStatus']), Name: cellText(m['Name']), Surname: cellText(m['Surname']), Level: cellText(m['Level']),
        Groups: cellText(m['Groups']), PersonIDs: [num(m, 'PersonID')],
    }));

    // the next occurrences, not over yet (EventsMine's rows: one per occurrence and member)
    const events = x.events
        .filter((e) => cellText(e['EndUtc']) > x.nowIso)
        .slice(0, HOME_EVENTS_MAX)
        .map((e) => ({ ...e, PersonIDs: [num(e, 'PersonID')] }));

    // what is open (the proc sent a row only where I may see the fees: never a child I only help with, unless I am the payer)
    const fees = x.fees.filter((f) => num(f, 'OpenCount') > 0).map((f) => {
        const pid = memberPerson.get(num(f, 'MemberID')) ?? 0;
        return { ...f, PersonID: pid, PersonIDs: pid > 0 ? [pid] : [] };
    });

    // the announcements that reached me and I have not opened (a withdrawn one is no news); important first
    const announcements = x.announcements
        .filter((a) => num(a, 'IsRecipient') === 1 && !a['SeenAt'] && !a['WithdrawnAt'])
        .map((a) => ({ ...a, Via: viaOf(a['Via']), PersonIDs: viaPersons(a['Via'], a['Kinds'], myPersonID) }))
        .sort((a, b) => num(b, 'IsImportant') - num(a, 'IsImportant'));

    // the polls asked of me, open, not answered -- one per account; never under a child I only help with
    const polls = x.polls
        .filter((p) => num(p, 'IsRecipient') === 1 && num(p, 'IsClosed') === 0 && !p['AnsweredAt'])
        .map((p) => ({ ...p, Via: viaOf(p['Via']), PersonIDs: helperSafe(viaPersons(p['Via'], p['Kinds'], myPersonID), levels) }))
        .filter((p) => p.PersonIDs.length > 0);

    // the warnings: a medical certificate that runs out, ran out or is missing; consents nobody answered
    const warnings: Row[] = [];
    for (const m of x.medical) {
        const st = cellText(m['Status']);
        if (!['expiring', 'expired', 'missing'].includes(st)) continue;
        const ids = helperSafe([num(m, 'PersonID')], levels);
        if (ids.length === 0) continue;
        warnings.push({ Kind: 'medical', MemberID: num(m, 'MemberID'), PersonID: num(m, 'PersonID'), ClubID: num(m, 'ClubID'), ClubName: cellText(m['ClubName']),
            Name: cellText(m['Name']), Surname: cellText(m['Surname']), Status: st, Icon: cellText(m['Icon']), FitUntil: m['FitUntil'] ?? null,
            DueBy: m['DueBy'] ?? null, DaysLeft: m['DaysLeft'] ?? null, Unconfirmed: num(m, 'Unconfirmed'), PersonIDs: ids });
    }
    for (const m of x.consentMembers) {
        if (num(m, 'CanSign') !== 1) continue;
        const rows = x.consentCurrent.filter((c) => num(c, 'MemberID') === num(m, 'MemberID')) as unknown as ConsentRow[];
        const missing = missingConsents(consentStates(parsePurposes(m['Purposes']), rows, cellText(m['RulesVersion'])));
        if (missing.length === 0) continue;
        const pid = memberPerson.get(num(m, 'MemberID')) ?? 0;
        const ids = helperSafe(pid > 0 ? [pid] : [], levels);
        if (ids.length === 0) continue;
        warnings.push({ Kind: 'consent', MemberID: num(m, 'MemberID'), PersonID: pid, ClubID: num(m, 'ClubID'), ClubName: cellText(m['ClubName']),
            Name: cellText(m['Name']), Surname: cellText(m['Surname']), Missing: missing, Count: missing.length, PersonIDs: ids });
    }
    // the worst first: expired / missing medical, then running out, then consents
    const rank = (w: Row): number => (w['Kind'] === 'medical' ? (w['Status'] === 'expiring' ? 1 : 0) : 2);
    warnings.sort((a, b) => rank(a) - rank(b));

    // task 70: today's bookings, not cancelled, not over (BookingsMine already says whose); the person the booking is for, or me
    // when I booked it for somebody who is not a member (staff)
    const bookings = (x.bookings ?? [])
        .filter((b) => cellText(b['Status']) === 'booked' && cellText(b['Day']) === x.today && cellText(b['EndUtc']) > x.nowIso)
        .map((b) => {
            const pid = num(b, 'PersonID');
            const ids = pid > 0 ? [pid] : num(b, 'BookedByMe') === 1 && myPersonID > 0 ? [myPersonID] : [];
            return {
                BookingID: num(b, 'BookingID'), ClubID: num(b, 'ClubID'), ClubName: cellText(b['ClubName']), Court: cellText(b['Court']),
                StartLocal: cellText(b['StartLocal']), EndLocal: cellText(b['EndLocal']), ForName: cellText(b['ForName']), Level: cellText(b['Level']),
                PersonIDs: ids,
            };
        })
        .sort((a, b) => (a.StartLocal < b.StartLocal ? -1 : a.StartLocal > b.StartLocal ? 1 : a.BookingID - b.BookingID));

    // task 74: today's tournament matches of my people (TournamentsMine already says whose: PersonIDs, a comma list)
    const tournamentMatches = (x.tournamentMatches ?? [])
        .filter((m) => cellText(m['Day']) === x.today)
        .map((m) => ({
            MatchID: num(m, 'MatchID'), TournamentID: num(m, 'TournamentID'), TournamentName: cellText(m['TournamentName']),
            TournamentEventID: num(m, 'TournamentEventID'), EventName: cellText(m['EventName']), ClubID: num(m, 'ClubID'), ClubName: cellText(m['ClubName']),
            Stage: cellText(m['Stage']), GroupNo: num(m, 'GroupNo'), Round: num(m, 'Round'), StartLocal: cellText(m['StartLocal']), NotBefore: num(m, 'NotBefore'),
            Court: cellText(m['Court']), Name1: cellText(m['Name1']), Name2: cellText(m['Name2']), MySides: num(m, 'MySides'),
            PersonIDs: cellText(m['PersonIDs']).split(',').map(Number).filter((n) => n > 0),
        }))
        .sort((a, b) => (a.StartLocal < b.StartLocal ? -1 : a.StartLocal > b.StartLocal ? 1 : a.MatchID - b.MatchID));

    return {
        today: x.today, people, memberships, events, fees, announcements, polls, warnings, bookings, tournamentMatches,
        counts: {
            events: events.length, fees: fees.length, announcements: announcements.length,
            important: announcements.filter((a) => num(a, 'IsImportant') === 1).length, polls: polls.length, warnings: warnings.length,
        },
    };
}

// ---- the child's page -------------------------------------------------------------------------------------------------------

export interface ChildInput {
    today: string;
    nowIso: string;
    level: Level;
    person: Row;
    adults: readonly Row[];
    members: readonly Row[];
    events: readonly Row[];
    attendance: ReadonlyMap<number, Row | null>;
    fees: readonly Row[];
    medical: readonly Row[];
    consentMembers: readonly Row[];
    consentCurrent: readonly Row[];
}

/**
 * THE CHILD'S PAGE (task 25): for a FULL guardian (or the member themself) -- per club: the schedule, the attendance numbers, the
 * fees (the card is one tap away), the medical dates, the consents -- and the child's other adults. FOR A HELPER: the schedule and
 * the attendance only (PLAN §2.1); the parts a helper may not see are ABSENT from the answer (null), not empty.
 */
export function childOf(x: ChildInput): Row {
    const full = x.level !== 'helper';
    const pid = num(x.person, 'PersonID');
    const mine = x.members.filter((m) => num(m, 'PersonID') === pid && num(m, 'HasLeft') !== 1);
    const ids = new Set(mine.map((m) => num(m, 'MemberID')));
    const clubs = mine.map((m) => {
        const id = num(m, 'MemberID');
        const att = x.attendance.get(id) ?? null;
        const club: Row = {
            MemberID: id, ClubID: num(m, 'ClubID'), ClubName: cellText(m['ClubName']), ClubStatus: cellText(m['ClubStatus']), Groups: cellText(m['Groups']),
            events: x.events.filter((e) => num(e, 'MemberID') === id && cellText(e['EndUtc']) > x.nowIso).slice(0, 10),
            attendance: att,
            fees: null, medical: null, consents: null,
        };
        if (full) {
            club['fees'] = x.fees.find((f) => num(f, 'MemberID') === id) ?? null;
            club['medical'] = x.medical.find((f) => num(f, 'MemberID') === id) ?? null;
            const cm = x.consentMembers.find((c) => num(c, 'MemberID') === id);
            if (cm) {
                const rows = x.consentCurrent.filter((c) => num(c, 'MemberID') === id) as unknown as ConsentRow[];
                const states = consentStates(parsePurposes(cm['Purposes']), rows, cellText(cm['RulesVersion']));
                club['consents'] = { CanSign: num(cm, 'CanSign'), States: states, Missing: missingConsents(states) };
            }
        }
        return club;
    });
    return {
        today: x.today, level: x.level,
        person: { PersonID: pid, Name: cellText(x.person['Name']), Surname: cellText(x.person['Surname']), BirthDate: x.person['BirthDate'] ?? null },
        clubs,
        adults: full ? x.adults.map((a) => ({ Name: cellText(a['Name']), Surname: cellText(a['Surname']), Relation: cellText(a['Relation']), Level: cellText(a['Level']) })) : null,
        memberIDs: [...ids],
    };
}

// ---- Danas / Pregled --------------------------------------------------------------------------------------------------------

/** Which parts of ClubTodayGet a role gets (the proc's IFs; an empty set has no name, so the API decides "absent" from the roles). */
export function todayParts(my: Row): { groups: boolean; paperwork: boolean; debtors: boolean; money: boolean; obligations: boolean } {
    const pres = num(my, 'IsPresident') === 1, treas = num(my, 'IsTreasurer') === 1, sec = num(my, 'IsSecretary') === 1;
    return {
        groups: num(my, 'IsCoach') === 1 || num(my, 'IsManager') === 1,
        paperwork: pres || sec,
        debtors: pres || treas || sec,
        money: pres || treas,
        obligations: pres || treas || sec,
    };
}

/**
 * ClubTodayGet's sets as one answer (Danas in "Klub" mode, the console's Pregled). A part the role may not see is ABSENT from the
 * answer (the proc did not select it), never an empty one: the secretary's `debtors` has a Count and OverdueCents null; a coach has
 * groups and no money.
 */
export function todayOf(data: unknown, pick: (d: unknown, name: string) => Row[], events?: readonly Row[] | null): Row {
    const my = pick(data, 'my')[0] ?? {};
    const parts = todayParts(my);
    const out: Row = { my };
    if (parts.groups) out['groups'] = pick(data, 'groups');
    if (parts.paperwork) {
        out['signups'] = pick(data, 'signups')[0] ?? { Open: 0 };
        out['requests'] = pick(data, 'requests')[0] ?? { Open: 0 };
        out['proposals'] = pick(data, 'proposals')[0] ?? { Open: 0 };
    }
    if (parts.debtors) out['debtors'] = pick(data, 'debtors')[0] ?? { Count: 0, OverdueCents: null, OwesLong: null };
    if (parts.money) {
        out['money'] = pick(data, 'money')[0] ?? {};
        out['lastRun'] = pick(data, 'lastRun')[0] ?? null;
    }
    if (parts.obligations) out['obligations'] = pick(data, 'obligations');
    if (events) out['events'] = events;
    return out;
}
