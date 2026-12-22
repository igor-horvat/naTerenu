import { HttpException, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { pickRow, pickSet } from '../../../common/database/resultSets';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { addDays } from '../obligations/obligationRules';
import { ChildInput, HomeAnswer, Level, Row, childOf, homeOf, todayOf } from './homeRules';

/**
 * WHAT HOME, THE CHILD'S PAGE AND DANAS CALL (task 25): EXISTING PROCS ONLY, each with ITS OWN ACCESS CHECK (PLAN §4.16 "Home per
 * role, built from the flows above: no new data"; the task's "one API call, each part through its own access check"). The lists
 * below are THE ONLY procs these routes run -- home.spec.ts holds them to bin/CheckSensitiveProcs.sh: of everything here the only
 * one that touches health data is MedicalMine (own records and FULL guardians' children only, which PLAN §5.8 does not log), and
 * nothing here touches criminal-record data.
 */
export const HOME_PROCS = ['PersonsMine', 'MembersMine', 'EventsMine', 'MemberFeesMine', 'ClubAnnouncementsMine', 'PollsMine', 'MedicalMine', 'MemberConsentsMine', 'BookingsMine', 'TournamentsMine'] as const;
export const CHILD_PROCS = ['PersonGet', 'MembersMine', 'EventsMine', 'MemberAttendanceGet', 'MemberFeesMine', 'MedicalMine', 'MemberConsentsMine'] as const;
export const TODAY_PROCS = ['ClubTodayGet', 'ClubEventsList'] as const;
type HomeProc = typeof HOME_PROCS[number] | typeof CHILD_PROCS[number] | typeof TODAY_PROCS[number];

/** How far ahead Home and the child's page read the schedule (Zagreb's days). */
export const HOME_DAYS_AHEAD = 14;

@Injectable()
export class HomeService {
    private readonly logger = new Logger(HomeService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: HomeProc, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    /** A part whose proc REFUSES (a 403 / 406: e.g. a helper asking for a member's numbers) is absent, not an error of the page. */
    private async part(requestID: string, proc: HomeProc, params: unknown[]): Promise<unknown> {
        try {
            return (await this.call(requestID, proc, params))['data'];
        } catch (err) {
            if (err instanceof HttpException) return null;
            throw err;
        }
    }

    /** HOME ("Moje" mode): every part of all my people, in one answer. */
    async mine(requestID: string, userID: number): Promise<HomeAnswer> {
        const today = zagrebToday();
        const [persons, members, events, fees, ann, polls, medical, consents, bookings, tournaments] = await Promise.all([
            this.call(requestID, 'PersonsMine', [userID]),
            this.call(requestID, 'MembersMine', [userID]),
            this.call(requestID, 'EventsMine', [userID, today, addDays(today, HOME_DAYS_AHEAD)]),
            this.call(requestID, 'MemberFeesMine', [userID]),
            this.call(requestID, 'ClubAnnouncementsMine', [userID, 0]),
            this.call(requestID, 'PollsMine', [userID, 0]),
            this.call(requestID, 'MedicalMine', [userID]),
            this.call(requestID, 'MemberConsentsMine', [userID, 0]),
            // task 70: today's court bookings (Početna's tile)
            this.call(requestID, 'BookingsMine', [userID, today, today]),
            // task 74: my people's tournament matches (Početna's "Meč danas" on the day)
            this.call(requestID, 'TournamentsMine', [userID]),
        ]);
        return homeOf({
            today, nowIso: new Date().toISOString().slice(0, 19) + 'Z',
            me: pickRow(persons['data'], 'me') ?? undefined, children: pickSet(persons['data'], 'children'),
            members: pickSet(members['data'], 'members'), events: pickSet(events['data'], 'events'), fees: pickSet(fees['data'], 'members'),
            announcements: pickSet(ann['data'], 'announcements'), polls: pickSet(polls['data'], 'polls'), medical: pickSet(medical['data'], 'members'),
            consentMembers: pickSet(consents['data'], 'members'), consentCurrent: pickSet(consents['data'], 'current'),
            bookings: pickSet(bookings['data'], 'bookings'),
            tournamentMatches: pickSet(tournaments['data'], 'matches'),
        });
    }

    /** THE CHILD'S PAGE: PersonGet decides first (117301 for a person not mine); a helper gets the schedule and the attendance only. */
    async child(requestID: string, userID: number, personID: number): Promise<Row> {
        const today = zagrebToday();
        const p = (await this.call(requestID, 'PersonGet', [userID, personID]))['data'];
        const person = pickRow(p, 'person') ?? {};
        const lvl = String(person['MyLevel'] ?? '');
        const level: Level = lvl === 'own' ? 'own' : lvl === 'helper' ? 'helper' : 'full';
        const [members, events] = await Promise.all([
            this.call(requestID, 'MembersMine', [userID]),
            this.call(requestID, 'EventsMine', [userID, today, addDays(today, HOME_DAYS_AHEAD)]),
        ]);
        const mine = pickSet(members['data'], 'members').filter((m) => Number(m['PersonID']) === personID && Number(m['HasLeft']) !== 1);
        const attendance = new Map<number, Row | null>();
        await Promise.all(mine.map(async (m) => {
            const d = await this.part(requestID, 'MemberAttendanceGet', [userID, Number(m['MemberID'])]);
            attendance.set(Number(m['MemberID']), d ? { season: pickRow(d, 'season'), totals: pickSet(d, 'totals'), kinds: pickSet(d, 'kinds') } : null);
        }));
        const input: ChildInput = {
            today, nowIso: new Date().toISOString().slice(0, 19) + 'Z', level, person, adults: pickSet(p, 'adults'),
            members: pickSet(members['data'], 'members'), events: pickSet(events['data'], 'events'), attendance,
            fees: [], medical: [], consentMembers: [], consentCurrent: [],
        };
        if (level !== 'helper') {
            // the guardian's parts (a helper's call never reads them)
            const [fees, medical, consents] = await Promise.all([
                this.call(requestID, 'MemberFeesMine', [userID]),
                this.call(requestID, 'MedicalMine', [userID]),
                this.call(requestID, 'MemberConsentsMine', [userID, 0]),
            ]);
            input.fees = pickSet(fees['data'], 'members');
            input.medical = pickSet(medical['data'], 'members');
            input.consentMembers = pickSet(consents['data'], 'members');
            input.consentCurrent = pickSet(consents['data'], 'current');
        }
        return childOf(input);
    }

    /** DANAS / PREGLED: ClubTodayGet (117001 without a role there) and, for the console, the club's occurrences of today. */
    async today(requestID: string, userID: number, clubID: number, withEvents: boolean): Promise<Row> {
        const today = zagrebToday();
        const [t, ev] = await Promise.all([
            this.call(requestID, 'ClubTodayGet', [userID, clubID]),
            withEvents ? this.call(requestID, 'ClubEventsList', [userID, clubID, today, today, 0, 0, 0]) : Promise.resolve(null),
        ]);
        return todayOf(t['data'], pickSet, ev ? pickSet(ev['data'], 'events') : null);
    }
}
