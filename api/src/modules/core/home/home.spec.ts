import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

import { pickSet } from '../../../common/database/resultSets';
import { versionFor } from '../members/signupRules';
import { CHILD_PROCS, HOME_PROCS, TODAY_PROCS } from './home.service';
import { HOME_EVENTS_MAX, childOf, homeOf, todayOf, todayParts, type HomeInput, type Row } from './homeRules';

/**
 * HOME, THE CHILD'S PAGE AND DANAS (task 25): what each role's answer holds, a HELPER's Home, and the procs these routes run held
 * to the sensitive-data rule. home.db.spec.ts runs the same on the demo club.
 */
const API = join(__dirname, '../../../..');
const NOW = '2026-11-13T12:00:00Z';
const TODAY = '2026-11-13';
const via = (xs: Array<[number, number, string]>): string => JSON.stringify(xs.map(([MemberID, PersonID, Relation]) => ({ MemberID, PersonID, Name: 'X', Relation })));

/** Ana (person 100): Luka (200) is her child (full), Mia (300) a neighbour's she only accompanies (helper). */
const base = (): HomeInput => ({
    today: TODAY, nowIso: NOW,
    me: { PersonID: 100, Name: 'Ana', Surname: 'Horvat' },
    children: [{ PersonID: 200, Name: 'Luka', Surname: 'Horvat', Level: 'full' }, { PersonID: 300, Name: 'Mia', Surname: 'Perić', Level: 'helper' }],
    members: [
        { MemberID: 1, PersonID: 200, ClubID: 1, ClubName: 'NK', ClubStatus: 'active', Name: 'Luka', Surname: 'Horvat', Level: 'full', Groups: 'U11', HasLeft: 0 },
        { MemberID: 2, PersonID: 300, ClubID: 1, ClubName: 'NK', ClubStatus: 'active', Name: 'Mia', Surname: 'Perić', Level: 'helper', Groups: 'U9', HasLeft: 0 },
        { MemberID: 3, PersonID: 200, ClubID: 2, ClubName: 'KK', ClubStatus: 'active', Name: 'Luka', Surname: 'Horvat', Level: 'full', Groups: '', HasLeft: 1 },
    ],
    events: [
        { EventID: 1, OccurDate: '2026-11-12', MemberID: 1, PersonID: 200, Title: 'Trening', EndUtc: '2026-11-12T18:00:00Z' },   // over
        { EventID: 1, OccurDate: '2026-11-13', MemberID: 1, PersonID: 200, Title: 'Trening', EndUtc: '2026-11-13T12:30:00Z' },   // still on
        { EventID: 2, OccurDate: '2026-11-14', MemberID: 2, PersonID: 300, Title: 'Trening U9', EndUtc: '2026-11-14T10:00:00Z' },
    ],
    fees: [
        { MemberID: 1, ClubID: 1, Name: 'Luka', OpenCount: 2, OpenCents: 6000, Level: 'full' },
        { MemberID: 3, ClubID: 2, Name: 'Luka', OpenCount: 0, OpenCents: 0, Level: 'full' },
    ],
    announcements: [
        { AnnouncementID: 1, IsRecipient: 1, SeenAt: null, WithdrawnAt: null, IsImportant: 0, Via: via([[1, 200, 'mother']]), Kinds: 'parent' },
        { AnnouncementID: 2, IsRecipient: 1, SeenAt: null, WithdrawnAt: null, IsImportant: 1, Via: via([[2, 300, 'neighbour']]), Kinds: 'pratnja' },
        { AnnouncementID: 3, IsRecipient: 1, SeenAt: '2026-11-12 10:00:00', WithdrawnAt: null, IsImportant: 1, Via: null, Kinds: 'parent' },
        { AnnouncementID: 4, IsRecipient: 1, SeenAt: null, WithdrawnAt: '2026-11-12 10:00:00', IsImportant: 0, Via: null, Kinds: 'parent' },
        { AnnouncementID: 5, IsRecipient: 0, SeenAt: null, WithdrawnAt: null, IsImportant: 0, Via: null, Kinds: '' },   // I wrote it
    ],
    polls: [
        { PollID: 1, IsRecipient: 1, IsClosed: 0, AnsweredAt: null, Via: via([[1, 200, 'mother']]), Kinds: 'parent' },
        { PollID: 2, IsRecipient: 1, IsClosed: 1, AnsweredAt: null, Via: via([[1, 200, 'mother']]), Kinds: 'parent' },
        { PollID: 3, IsRecipient: 1, IsClosed: 0, AnsweredAt: '2026-11-12T10:00:00Z', Via: via([[1, 200, 'mother']]), Kinds: 'parent' },
        { PollID: 4, IsRecipient: 1, IsClosed: 0, AnsweredAt: null, Via: via([[2, 300, 'neighbour']]), Kinds: 'parent' },   // a proc that widened
    ],
    medical: [
        { MemberID: 1, PersonID: 200, ClubID: 1, ClubName: 'NK', Name: 'Luka', Surname: 'Horvat', Status: 'expiring', Icon: 'warn', FitUntil: '2026-11-27', DaysLeft: 14, Unconfirmed: 1 },
        { MemberID: 2, PersonID: 300, ClubID: 1, ClubName: 'NK', Name: 'Mia', Surname: 'Perić', Status: 'expired', Icon: 'bad', FitUntil: '2026-10-01', DaysLeft: -43, Unconfirmed: 0 },
    ],
    consentMembers: [
        { MemberID: 1, ClubID: 1, ClubName: 'NK', Name: 'Luka', Surname: 'Horvat', Level: 'full', CanSign: 1, Purposes: 'photos_internal,social_media', RulesVersion: 'r1' },
        { MemberID: 2, ClubID: 1, ClubName: 'NK', Name: 'Mia', Surname: 'Perić', Level: 'helper', CanSign: 0, Purposes: 'photos_internal', RulesVersion: 'r1' },
    ],
    consentCurrent: [
        { MemberID: 1, Purpose: 'photos_internal', Given: 1, TextVersion: versionFor('photos_internal', 'r1') },
    ],
});

describe('Home (Moje mode): what a guardian\'s answer holds', () => {
    const h = homeOf(base());
    it('the people: me, then my children with my level', () => {
        expect(h.people.map((p) => `${String(p.Key)}:${p.Level}`)).toEqual(['me:own', '200:full', '300:helper']);
    });
    it('the next events (not over), each tagged with its person; the memberships of a member who left are gone', () => {
        expect(h.events.map((e) => `${String(e['OccurDate'])}:${String(e['PersonIDs'])}`)).toEqual(['2026-11-13:200', '2026-11-14:300']);
        expect(h.memberships.map((m) => m['MemberID'])).toEqual([1, 2]);
    });
    it('open fees only, with the person ("Plati")', () => {
        expect(h.fees.map((f) => [f['MemberID'], f['PersonIDs']])).toEqual([[1, [200]]]);
    });
    it('unread announcements that reached me, important first; a seen, a withdrawn and my own are not news', () => {
        expect(h.announcements.map((a) => a['AnnouncementID'])).toEqual([2, 1]);
        expect(h.announcements.map((a) => a['PersonIDs'])).toEqual([[300], [200]]);
        expect(h.counts.important).toBe(1);
    });
    it('open polls not answered; a poll under a child I only accompany is dropped (belt and braces)', () => {
        expect(h.polls.map((p) => p['PollID'])).toEqual([1]);
    });
    it('the warnings: Luka\'s certificate runs out, Luka\'s consents missing; NOTHING about the child I only accompany', () => {
        expect(h.warnings.map((w) => `${String(w['Kind'])}:${String(w['MemberID'])}:${String(w['Status'] ?? w['Count'])}`)).toEqual(['medical:1:expiring', 'consent:1:3']);
        const consent = h.warnings.find((w) => w['Kind'] === 'consent');
        expect(consent?.['Missing']).toEqual(['notice', 'rules', 'social_media']);
        expect(h.counts).toEqual({ events: 2, fees: 1, announcements: 2, important: 1, polls: 1, warnings: 2 });
    });
    it('the worst warning first: expired / missing, then running out, then consents', () => {
        const x = base();
        x.children = [{ PersonID: 200, Name: 'Luka', Surname: 'Horvat', Level: 'full' }, { PersonID: 300, Name: 'Mia', Surname: 'Perić', Level: 'full' }];
        expect(homeOf(x).warnings.map((w) => `${String(w['Kind'])}:${String(w['MemberID'])}`)).toEqual(['medical:2', 'medical:1', 'consent:1']);
    });
    it('at most HOME_EVENTS_MAX occurrences', () => {
        const x = base();
        x.events = Array.from({ length: HOME_EVENTS_MAX + 5 }, (_, i) => ({ EventID: i, MemberID: 1, PersonID: 200, EndUtc: '2026-12-01T10:00:00Z' }));
        expect(homeOf(x).events).toHaveLength(HOME_EVENTS_MAX);
    });
});

describe('Home: today\'s court bookings (task 70, PLAN §4.18 step 6)', () => {
    // BookingsMine's rows for today: mine (own record), Luka's (a guardian's), one I booked as staff for a non-member (PersonID 0).
    const row = (BookingID: number, extra: Record<string, unknown>): Row => ({
        BookingID, ClubID: 30, ClubName: 'TK', Court: 'Teren 1', Day: TODAY, StartLocal: `${TODAY} 18:00`, EndLocal: `${TODAY} 19:00`,
        EndUtc: '2026-11-13T18:00:00Z', ForName: 'Ana Horvat', Status: 'booked', Level: 'own', PersonID: 100, BookedByMe: 1, ...extra,
    });
    const withBookings = (bookings: Row[]): HomeInput => ({ ...base(), bookings });
    it('the person each is for: my own record, my child, or me when I booked it for somebody without a record; in time order', () => {
        const h = homeOf(withBookings([
            row(3, { StartLocal: `${TODAY} 20:00`, EndLocal: `${TODAY} 21:00`, EndUtc: '2026-11-13T20:00:00Z', PersonID: 0, ForName: 'Gost', Level: '' }),
            row(1, {}),
            row(2, { StartLocal: `${TODAY} 17:00`, EndUtc: '2026-11-13T17:00:00Z', PersonID: 200, ForName: 'Luka Horvat', Level: 'full', BookedByMe: 0 }),
        ]));
        expect(h.bookings.map((b) => [b['BookingID'], b['PersonIDs']])).toEqual([[2, [200]], [1, [100]], [3, [100]]]);
    });
    it('a cancelled one, one already over and another day\'s are not on Početna; nobody\'s when I did not book it and it has no person', () => {
        const h = homeOf(withBookings([
            row(1, { Status: 'cancelled' }),
            row(2, { EndUtc: '2026-11-13T09:00:00Z' }),
            row(3, { Day: '2026-11-14' }),
            row(4, { PersonID: 0, BookedByMe: 0 }),
        ]));
        expect(h.bookings.map((b) => [b['BookingID'], b['PersonIDs']])).toEqual([[4, []]]);
    });
    it('the answer before task 70 had none: an empty list', () => {
        expect(homeOf(base()).bookings).toEqual([]);
    });
});

describe('Home: my match today (task 74, PLAN §4.21 step 6)', () => {
    // TournamentsMine's matches: the next 14 days of my people's, PersonIDs a comma list (a guardian of both sides gets both)
    const row = (MatchID: number, extra: Record<string, unknown>): Row => ({
        MatchID, TournamentID: 7, TournamentName: 'Zimski turnir', TournamentEventID: 9, EventName: 'Muški singl', ClubID: 30, ClubName: 'TK',
        Stage: 'knockout', GroupNo: 0, Round: 1, StartLocal: `${TODAY} 09:00`, Day: TODAY, NotBefore: 0, Court: 'Teren 1', Name1: 'Ana Horvat',
        Name2: 'Iva Kovač', Status: 'ready', MySides: 1, PersonIDs: '100', ...extra,
    });
    it('only today\'s, by their time, with whose they are', () => {
        const h = homeOf({ ...base(), tournamentMatches: [
            row(2, { StartLocal: `${TODAY} 11:00`, PersonIDs: '100,200', MySides: 3 }),
            row(1, {}),
            row(3, { Day: '2026-11-14', StartLocal: '2026-11-14 09:00' }),
        ] });
        expect(h.tournamentMatches.map((m) => [m['MatchID'], m['PersonIDs']])).toEqual([[1, [100]], [2, [100, 200]]]);
        expect(h.tournamentMatches[0]).toMatchObject({ Court: 'Teren 1', EventName: 'Muški singl', Name2: 'Iva Kovač', MySides: 1 });
    });
    it('none: an empty list', () => {
        expect(homeOf(base()).tournamentMatches).toEqual([]);
    });
});

describe('A HELPER\'s Home (baka): only what a helper may see', () => {
    // What the procs give a grandmother (helper of Luka): the person, the member (name, club, groups), the events -- and nothing of
    // fees (not the named payer), polls (pratnja are not asked), medical (own / full only), consents (own / full only).
    const helper = (): HomeInput => ({
        ...base(),
        me: { PersonID: 400, Name: 'Marija', Surname: 'Horvat' },
        children: [{ PersonID: 200, Name: 'Luka', Surname: 'Horvat', Level: 'helper' }],
        members: [{ MemberID: 1, PersonID: 200, ClubID: 1, ClubName: 'NK', ClubStatus: 'active', Name: 'Luka', Surname: 'Horvat', Level: 'helper', Groups: 'U11', HasLeft: 0 }],
        events: [{ EventID: 1, OccurDate: '2026-11-14', MemberID: 1, PersonID: 200, Title: 'Trening', EndUtc: '2026-11-14T18:00:00Z', CanAnswer: 1 }],
        fees: [], polls: [], medical: [], consentMembers: [], consentCurrent: [],
        announcements: [{ AnnouncementID: 2, IsRecipient: 1, SeenAt: null, WithdrawnAt: null, IsImportant: 0, Via: via([[1, 200, 'grandmother']]), Kinds: 'pratnja' }],
    });
    it('the training (and the RSVP buttons: CanAnswer as the proc said), the announcements of the child\'s groups; no fee, no warning, no poll', () => {
        const h = homeOf(helper());
        expect(h.events.map((e) => [e['Title'], e['CanAnswer'], e['PersonIDs']])).toEqual([['Trening', 1, [200]]]);
        expect([h.fees, h.polls, h.warnings]).toEqual([[], [], []]);
        expect(h.announcements.map((a) => a['PersonIDs'])).toEqual([[200]]);
        expect(h.people.map((p) => p.Level)).toEqual(['own', 'helper']);
    });
    it('EVEN IF a proc widened: a medical row, a consent or a poll under a child she only accompanies never shows', () => {
        const x = helper();
        x.medical = [{ MemberID: 1, PersonID: 200, Status: 'expired', Name: 'Luka' }];
        x.consentMembers = [{ MemberID: 1, CanSign: 1, Purposes: 'photos_internal', RulesVersion: 'r1' }];
        x.polls = [{ PollID: 9, IsRecipient: 1, IsClosed: 0, AnsweredAt: null, Via: via([[1, 200, 'grandmother']]), Kinds: 'parent' }];
        const h = homeOf(x);
        expect([h.warnings, h.polls]).toEqual([[], []]);
    });
});

describe('the child\'s page', () => {
    const input = (level: 'full' | 'helper') => ({
        today: TODAY, nowIso: NOW, level,
        person: { PersonID: 200, Name: 'Luka', Surname: 'Horvat', BirthDate: '2016-04-02' },
        adults: [{ Name: 'Ivan', Surname: 'Horvat', Relation: 'father', Level: 'full', Email: 'never@x' }, { Name: 'Marija', Surname: 'Horvat', Relation: 'grandmother', Level: 'helper' }],
        members: base().members,
        events: base().events,
        attendance: new Map<number, Row | null>([[1, { season: { Percent: 92 }, totals: [], kinds: [] }]]),
        fees: base().fees, medical: base().medical, consentMembers: base().consentMembers, consentCurrent: base().consentCurrent,
    });
    it('a guardian: per club the schedule, the attendance, fees, medical dates, consents; the other adults (names, relation, level -- no contact)', () => {
        const c = childOf(input('full'));
        const clubs = c['clubs'] as Row[];
        expect(clubs.map((x) => x['MemberID'])).toEqual([1]);
        expect((clubs[0]['events'] as Row[]).map((e) => e['OccurDate'])).toEqual(['2026-11-13']);
        expect(clubs[0]['attendance']).toEqual({ season: { Percent: 92 }, totals: [], kinds: [] });
        expect((clubs[0]['fees'] as Row)['OpenCount']).toBe(2);
        expect((clubs[0]['medical'] as Row)['Status']).toBe('expiring');
        expect((clubs[0]['consents'] as Row)['Missing']).toEqual(['notice', 'rules', 'social_media']);
        expect(c['adults']).toEqual([{ Name: 'Ivan', Surname: 'Horvat', Relation: 'father', Level: 'full' }, { Name: 'Marija', Surname: 'Horvat', Relation: 'grandmother', Level: 'helper' }]);
    });
    it('A HELPER: the schedule and the attendance only -- fees, medical, consents and the adults ABSENT (null)', () => {
        const c = childOf(input('helper'));
        const club = (c['clubs'] as Row[])[0];
        expect([club['fees'], club['medical'], club['consents'], c['adults']]).toEqual([null, null, null, null]);
        expect((club['events'] as Row[]).length).toBe(1);
        expect(club['attendance']).not.toBeNull();
    });
});

describe('Danas (Klub mode) and Pregled: each role its parts', () => {
    const sets = (my: Row): unknown[][] => [
        [{ _set: 'my', ...my }],
        [{ _set: 'groups', GroupID: 7, Name: 'U11', Members: 12 }],
        [{ _set: 'signups', Open: 2 }], [{ _set: 'requests', Open: 1 }], [{ _set: 'proposals', Open: 0 }],
        [{ _set: 'debtors', Count: 4, OverdueCents: my['IsSecretary'] === 1 && my['IsPresident'] !== 1 && my['IsTreasurer'] !== 1 ? null : 12000, OwesLong: 1 }],
        [{ _set: 'money', Accounts: 1, LastImport: '2026-11-12', LastImportDays: 1 }],
        [{ _set: 'lastRun', RunID: 3, Period: '2026-11', Status: 'issued' }],
        [{ _set: 'obligations', Kind: 'medical_expired', Open: 2, Overdue: 2 }],
    ];
    // what the proc selects for a role (its IFs): drop the sets the role does not get
    const asProc = (my: Row): unknown[][] => {
        const p = todayParts(my);
        const keep = new Set(['my', ...(p.groups ? ['groups'] : []), ...(p.paperwork ? ['signups', 'requests', 'proposals'] : []), ...(p.debtors ? ['debtors'] : []),
            ...(p.money ? ['money', 'lastRun'] : []), ...(p.obligations ? ['obligations'] : [])]);
        return sets(my).filter((s) => keep.has(String((s[0] as Row)['_set'])));
    };
    const keys = (my: Row): string[] => Object.keys(todayOf(asProc(my), pickSet)).sort();
    it('a coach: the groups (rosters) and nothing of the board', () => {
        expect(keys({ IsCoach: 1 })).toEqual(['groups', 'my']);
    });
    it('the secretary: sign-ups, requests, proposals, the COUNT of debtors (no amount) and the obligations; no money', () => {
        expect(keys({ IsSecretary: 1 })).toEqual(['debtors', 'my', 'obligations', 'proposals', 'requests', 'signups']);
        expect((todayOf(asProc({ IsSecretary: 1 }), pickSet)['debtors'] as Row)['OverdueCents']).toBeNull();
    });
    it('the treasurer: debtors with amounts, the money, the last run, the obligations; no paperwork', () => {
        expect(keys({ IsTreasurer: 1 })).toEqual(['debtors', 'lastRun', 'money', 'my', 'obligations']);
    });
    it('the president: everything of the board; a president who coaches also the groups', () => {
        expect(keys({ IsPresident: 1 })).toEqual(['debtors', 'lastRun', 'money', 'my', 'obligations', 'proposals', 'requests', 'signups']);
        expect(keys({ IsPresident: 1, IsCoach: 1 })).toContain('groups');
    });
    it('an EMPTY set (no obligations) is an empty list for the board, absent for a coach; the console\'s events ride along', () => {
        const d = asProc({ IsPresident: 1 }).filter((s) => (s[0] as Row)['_set'] !== 'obligations');
        expect(todayOf(d, pickSet)['obligations']).toEqual([]);
        expect(todayOf(asProc({ IsCoach: 1 }), pickSet)['obligations']).toBeUndefined();
        expect(todayOf(asProc({ IsCoach: 1 }), pickSet, [{ EventID: 1 }])['events']).toEqual([{ EventID: 1 }]);
    });
});

describe('the procs these routes run and the sensitive-data rule (bin/CheckSensitiveProcs.sh)', () => {
    const out = execFileSync('bash', ['bin/CheckSensitiveProcs.sh', '--verbose'], { cwd: API, encoding: 'utf8' });
    const touching = new Map<string, string>();
    for (const line of out.split('\n')) {
        const m = /^(\w+)\s+(log|source|exempt)\s+mysql\/proc\//.exec(line);
        if (m) touching.set(m[1], m[2]);
    }
    it('the check passes', () => {
        expect(out).toMatch(/CheckSensitiveProcs: OK/);
    });
    it('of Home / the child\'s page / Danas only MedicalMine (own and full guardians\' children: exempt) and ClubTodayGet (counts only: exempt) touch such data', () => {
        const ours = [...new Set<string>([...HOME_PROCS, ...CHILD_PROCS, ...TODAY_PROCS])];
        expect(ours.filter((p) => touching.has(p)).map((p) => `${p}:${touching.get(p) ?? ''}`).sort()).toEqual(['ClubTodayGet:exempt', 'MedicalMine:exempt']);
    });
    it('MedicalMine reads only the caller\'s own record and FULL guardians\' children (never a helper\'s)', () => {
        const sql = readFileSync(join(API, 'mysql/proc/Medical/MedicalMine.sql'), 'utf8');
        expect(sql).toMatch(/sensitive-exempt:/);
        expect(sql).toMatch(/`Level`\s*=\s*'full'|Level = 'full'|IN \('own', 'full'\)/);
    });
    it('the service calls nothing but those procs', () => {
        const svc = readFileSync(join(__dirname, 'home.service.ts'), 'utf8');
        const called = [...svc.matchAll(/this\.(?:call|part)\(requestID, '(\w+)'/g)].map((m) => m[1]);
        const ours = new Set<string>([...HOME_PROCS, ...CHILD_PROCS, ...TODAY_PROCS]);
        expect(called.filter((p) => !ours.has(p))).toEqual([]);
        expect(called.length).toBeGreaterThan(10);
    });
});
