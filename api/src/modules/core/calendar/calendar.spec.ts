import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { isDailyStepName } from '../../../common/jobs/jobs.service';
import { MAIL_KINDS } from '../../../common/mails/mailLog';
import { reminderAlertType } from '../reminders/remindersJob';
import {
    MAX_MOVE_DAYS, RSVP_FEED_AHEAD_MIN, RSVP_FEED_BACK_MIN, RSVP_FIRST_REMINDER_HOURS, RSVP_LAST_REMINDER_LEAD_MIN, RSVP_REMINDERS_EVERY_SECONDS, RSVP_REMINDERS_JOB,
    RSVP_REMINDER_MIN_GAP_MIN, type ExceptionInput, type ReplyInput, type SeriesInput, checkEventTimes, daysToMask, expandOccurrences, findClashes,
    inFeedWindow, localToUtc, mayWriteEvent, maskToDays, onList, overlaps, replyDecision, rsvpReminderTimes, samePlace, seriesDays, splitSeries,
    utcText, utcToLocal, weekdayOf, whenText,
} from './calendarRules';
import { EventCancelDto, EventDataDto, EventReplyDto, EventUpdateDto } from './dto';
import { giveMeMailTemplateEventNotice } from './templates/eventMail.template';

/**
 * THE CALENDAR AND RSVP (task 16; PLAN §4.7, §5.6, §5.11): the rules as pure functions -- the recurrence and its
 * exceptions ACROSS A CHANGE OF THE CLOCKS IN EUROPE/ZAGREB, "this and the following", who may answer for whom, the
 * reminders' timing, the clash -- and the procs HELD TO THEM by reading their SQL (no database here:
 * calendar.db.spec.ts runs EventOccurrencesFill against expandOccurrences on random series; bin/e2eTask16.sh the whole
 * flow through the API).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const ev = (name: string): string => proc('Events', name);
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .flatMap((dir) => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir, name: f.replace(/\.sql$/, ''), sql: proc(dir, f.replace(/\.sql$/, '')) })));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);

const MON_WED = daysToMask([0, 2]);
const series = (over: Partial<SeriesInput> = {}): SeriesInput => ({
    EventID: 1, StartLocal: '2027-03-15 17:00:00', EndLocal: '2027-03-15 18:30:00', RepeatDays: MON_WED, RepeatUntil: '2027-04-07', PlaceID: 6, PlaceText: '', Note: '', ...over,
});

describe('ZAGREB\'S WALL CLOCK: an occurrence keeps its local time, its instant moves with the clocks', () => {
    it('CET is UTC+1, CEST UTC+2; the spring gap is the moment the clocks jump, the autumn hour twice is the first one (MySQL\'s CONVERT_TZ)', () => {
        expect(utcText(localToUtc('2027-01-11 17:00:00'))).toBe('2027-01-11 16:00:00');
        expect(utcText(localToUtc('2027-07-05 17:00:00'))).toBe('2027-07-05 15:00:00');
        expect(utcText(localToUtc('2027-03-28 02:30:00'))).toBe('2027-03-28 01:00:00');
        expect(utcText(localToUtc('2027-03-28 03:00:00'))).toBe('2027-03-28 01:00:00');
        expect(utcText(localToUtc('2026-10-25 02:30:00'))).toBe('2026-10-25 00:30:00');
        expect(utcText(localToUtc('2026-10-25 03:30:00'))).toBe('2026-10-25 02:30:00');
        expect(utcToLocal(new Date('2026-11-16T16:00:00Z'))).toBe('2026-11-16 17:00:00');
    });
    it('weekdays are MySQL\'s WEEKDAY(): 0 Monday ... 6 Sunday; a series\' days are a 7-bit mask', () => {
        expect(weekdayOf('2026-11-16')).toBe(0);
        expect(weekdayOf('2026-11-22')).toBe(6);
        expect(daysToMask([0, 2, 4])).toBe(21);
        expect(maskToDays(21)).toEqual([0, 2, 4]);
    });
});

describe('THE RECURRENCE (EventOccurrencesFill\'s twin) across the spring change of 28 March 2027', () => {
    it('every Monday and Wednesday at 17:00 stays at 17:00 local: 16:00 UTC before the change, 15:00 UTC after it', () => {
        const occ = expandOccurrences(series(), [], '2027-03-15', '2027-04-07');
        expect(occ.map((o) => o.OccurDate)).toEqual(['2027-03-15', '2027-03-17', '2027-03-22', '2027-03-24', '2027-03-29', '2027-03-31', '2027-04-05', '2027-04-07']);
        expect(new Set(occ.map((o) => o.StartLocal.slice(11)))).toEqual(new Set(['17:00:00']));
        expect(occ.map((o) => o.StartUtc.slice(11, 16))).toEqual(['16:00', '16:00', '16:00', '16:00', '15:00', '15:00', '15:00', '15:00']);
        expect(new Set(occ.map((o) => o.EndLocal.slice(11)))).toEqual(new Set(['18:30:00']));
        // the length is the wall clock's: 90 minutes on each side of the change
        for (const o of occ) expect((Date.parse(`${o.EndUtc}Z`) - Date.parse(`${o.StartUtc}Z`)) / 60_000).toBe(90);
    });
    it('and across the autumn change of 25 October 2026 (a Sunday training at 10:00 the day the clocks go back)', () => {
        const occ = expandOccurrences(series({ StartLocal: '2026-10-18 10:00:00', EndLocal: '2026-10-18 11:30:00', RepeatDays: daysToMask([6]), RepeatUntil: '2026-11-01' }), [], '2026-10-01', '2026-11-30');
        expect(occ.map((o) => `${o.OccurDate} ${o.StartUtc.slice(11, 16)}`)).toEqual(['2026-10-18 08:00', '2026-10-25 09:00', '2026-11-01 09:00']);
    });
    it('a window cuts a series that began long before it; the last day counts; a single event is its own day only', () => {
        expect(seriesDays(series(), '2027-03-30', '2027-04-30')).toEqual(['2027-03-31', '2027-04-05', '2027-04-07']);
        expect(seriesDays(series({ RepeatDays: 0, RepeatUntil: null }), '2027-03-01', '2027-03-31')).toEqual(['2027-03-15']);
        expect(seriesDays(series({ RepeatDays: 0, RepeatUntil: null }), '2027-03-16', '2027-03-31')).toEqual([]);
        // a start day that is not one of the series' days: the first occurrence is the next chosen day
        expect(seriesDays(series({ StartLocal: '2027-03-16 17:00:00', EndLocal: '2027-03-16 18:30:00' }), '2027-03-01', '2027-03-23')).toEqual(['2027-03-17', '2027-03-22']);
    });
    it('a camp over several days keeps its length on the wall clock', () => {
        const occ = expandOccurrences(series({ StartLocal: '2027-03-26 09:00:00', EndLocal: '2027-03-29 12:00:00', RepeatDays: 0, RepeatUntil: null }), [], '2027-03-01', '2027-03-31');
        expect(occ).toHaveLength(1);
        expect(occ[0].EndLocal).toBe('2027-03-29 12:00:00');
        expect(occ[0].EndUtc).toBe('2027-03-29 10:00:00');
    });
});

describe('THE EXCEPTIONS: one occurrence moved, re-placed or cancelled; a cancelled event', () => {
    const x = (o: Partial<ExceptionInput> & { OccurDate: string }): ExceptionInput => ({ Cancelled: 0, ...o });
    it('a move across the change of the clocks takes the new day\'s offset; a cancelled day stays with its reason; a new place', () => {
        const occ = expandOccurrences(series(), [
            x({ OccurDate: '2027-03-24', StartLocal: '2027-03-29 19:00:00', EndLocal: '2027-03-29 20:00:00' }),
            x({ OccurDate: '2027-03-31', Cancelled: 1, CancelReason: 'Teren pod vodom' }),
            x({ OccurDate: '2027-04-05', PlaceSet: 1, PlaceID: null, PlaceText: 'Dvorana OŠ' }),
        ], '2027-03-22', '2027-04-07');
        const by = Object.fromEntries(occ.map((o) => [o.OccurDate, o]));
        expect(by['2027-03-24']).toMatchObject({ StartLocal: '2027-03-29 19:00:00', StartUtc: '2027-03-29 17:00:00', EndUtc: '2027-03-29 18:00:00', Changed: 1 });
        expect(by['2027-03-31']).toMatchObject({ Cancelled: 1, CancelReason: 'Teren pod vodom', Changed: 0, StartLocal: '2027-03-31 17:00:00' });
        expect(by['2027-04-05']).toMatchObject({ PlaceID: null, PlaceText: 'Dvorana OŠ', Changed: 1 });
        // sorted by the instant: the moved Wednesday comes after Monday the 29th's training
        expect(occ.map((o) => o.OccurDate)).toEqual(['2027-03-22', '2027-03-29', '2027-03-24', '2027-03-31', '2027-04-05', '2027-04-07']);
    });
    it('a moved occurrence is found by the day it NOW starts on (up to 7 days away), not by its original day', () => {
        const ex = [x({ OccurDate: '2027-03-17', StartLocal: '2027-03-23 17:00:00' })];
        expect(expandOccurrences(series(), ex, '2027-03-17', '2027-03-17')).toEqual([]);
        expect(expandOccurrences(series(), ex, '2027-03-23', '2027-03-23').map((o) => o.OccurDate)).toEqual(['2027-03-17']);
        expect(MAX_MOVE_DAYS).toBe(7);
    });
    it('a cancelled EVENT cancels every occurrence with its reason', () => {
        const occ = expandOccurrences(series({ CancelledAt: '2027-03-10 08:00:00', CancelReason: 'Sezona završena' }), [], '2027-03-15', '2027-03-22');
        expect(occ.every((o) => o.Cancelled === 1 && o.CancelReason === 'Sezona završena')).toBe(true);
    });
});

describe('"THIS AND THE FOLLOWING" (EventUpdate / EventCancel, scope following)', () => {
    it('the series ends the day before; a new one starts on the day at the same time; together they are the old one', () => {
        const e = series();
        const { before, after } = splitSeries(e, '2027-03-29');
        expect(before).toMatchObject({ RepeatUntil: '2027-03-28', StartLocal: '2027-03-15 17:00:00' });
        expect(after).toMatchObject({ EventID: 0, StartLocal: '2027-03-29 17:00:00', EndLocal: '2027-03-29 18:30:00', RepeatUntil: '2027-04-07', RepeatDays: MON_WED });
        const days = (s: SeriesInput) => seriesDays(s, '2027-01-01', '2027-12-31');
        expect([...days(before!), ...days(after)]).toEqual(days(e));
        // the clocks changed between the two parts: the instants of the second follow summer time
        expect(expandOccurrences({ ...after, EventID: 2 }, [], '2027-03-29', '2027-03-29')[0].StartUtc).toBe('2027-03-29 15:00:00');
    });
    it('from the first occurrence (or a single event) there is nothing before: it is the whole event', () => {
        expect(splitSeries(series(), '2027-03-15').before).toBeNull();
        expect(splitSeries(series({ RepeatDays: 0, RepeatUntil: null }), '2027-03-22').before).toBeNull();
    });
    it('the proc moves that day\'s and later exceptions and replies to the new event and ends the old one the day before', () => {
        for (const name of ['EventUpdate', 'EventCancel']) {
            const c = ev(name);
            expect(c).toMatch(/UPDATE `Events` SET `RepeatUntil` = _OccurDate - INTERVAL 1 DAY/);
            expect(c).toMatch(/UPDATE `EventExceptions` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;/);
            expect(c).toMatch(/UPDATE `EventReplies` SET `EventID` = mynew WHERE `EventID` = _EventID AND `OccurDate` >= _OccurDate;/);
            expect(c).toMatch(/`SplitFromEventID`/);
            // nothing of the series before that day: the whole event
            expect(c).toMatch(/IF myhas = 0 THEN\s+SET myscope = 'all';/);
        }
    });
});

describe('WHO WRITES (EventWriteCheck\'s twin) and WHO ANSWERS FOR WHOM (EventReplySet\'s twin)', () => {
    const coach = { president: false, secretary: false, coachGroups: [2], managerGroups: [], managersEdit: true };
    it('the board any group; a coach only events whose EVERY group is theirs; a team manager only while the club allows it; the treasurer none', () => {
        expect(mayWriteEvent({ ...coach, secretary: true, coachGroups: [] }, [3])).toBe(true);
        expect(mayWriteEvent(coach, [2])).toBe(true);
        expect(mayWriteEvent(coach, [3])).toBe(false);
        expect(mayWriteEvent(coach, [2, 3])).toBe(false);
        expect(mayWriteEvent({ ...coach, coachGroups: [], managerGroups: [2] }, [2])).toBe(true);
        expect(mayWriteEvent({ ...coach, coachGroups: [], managerGroups: [2], managersEdit: false }, [2])).toBe(false);
        expect(mayWriteEvent({ ...coach, coachGroups: [] }, [2])).toBe(false);
        const c = ev('EventWriteCheck');
        expect(c).toMatch(/IF mypres = 1 OR mysec = 1 THEN\s+LEAVE MyProc;/);
        expect(c).toMatch(/r\.`Role` = 'coach' OR \(r\.`Role` = 'team_manager' AND mymgrok = 1\)/);
        expect(c).toMatch(/SET _Code = 117701/);
    });
    const base: ReplyInput = {
        exists: true, level: 'full', staff: false, onList: true, cancelled: false, rsvpOn: true, answer: 'yes', reason: '', reasonNeeded: true,
        now: '2026-11-15 10:00:00', startUtc: '2026-11-16 16:00:00', endUtc: '2026-11-16 17:30:00', deadlineHours: 24,
    };
    it('a guardian, a HELPER (baka) and the member themself answer until the deadline; a stranger never (117712, a 403)', () => {
        expect(replyDecision(base)).toEqual({ code: 0, byLevel: 'full' });
        expect(replyDecision({ ...base, level: 'helper' })).toEqual({ code: 0, byLevel: 'helper' });
        expect(replyDecision({ ...base, level: 'own' })).toEqual({ code: 0, byLevel: 'own' });
        expect(replyDecision({ ...base, level: '' })).toEqual({ code: 117712, byLevel: null });
        expect(replyDecision({ ...base, level: '', exists: false })).toEqual({ code: 117712, byLevel: null });
        expect(FORBIDDEN_EXIT_CODES.has(117712)).toBe(true);
    });
    it('the coach answers for someone who phoned, after the deadline too, until the occurrence ends', () => {
        expect(replyDecision({ ...base, level: '', staff: true })).toEqual({ code: 0, byLevel: 'staff' });
        expect(replyDecision({ ...base, level: '', staff: true, now: '2026-11-16 16:30:00' })).toEqual({ code: 0, byLevel: 'staff' });
        expect(replyDecision({ ...base, level: '', staff: true, now: '2026-11-16 17:30:00' })).toEqual({ code: 117711, byLevel: null });
        // a coach who is also the child's parent answers as the parent before the deadline, as the coach after it
        expect(replyDecision({ ...base, staff: true })).toEqual({ code: 0, byLevel: 'full' });
        expect(replyDecision({ ...base, staff: true, now: '2026-11-16 12:00:00' })).toEqual({ code: 0, byLevel: 'staff' });
    });
    it('in its order: no such day, not on the list, cancelled, RSVP off, a reason needed, after the deadline', () => {
        expect(replyDecision({ ...base, exists: false }).code).toBe(117707);
        expect(replyDecision({ ...base, onList: false }).code).toBe(117712);
        expect(replyDecision({ ...base, cancelled: true }).code).toBe(117708);
        expect(replyDecision({ ...base, rsvpOn: false }).code).toBe(117709);
        expect(replyDecision({ ...base, answer: 'no', reason: '' }).code).toBe(117713);
        expect(replyDecision({ ...base, answer: 'no', reason: 'bolestan' })).toEqual({ code: 0, byLevel: 'full' });
        expect(replyDecision({ ...base, answer: 'no', reason: '', reasonNeeded: false }).code).toBe(0);
        expect(replyDecision({ ...base, now: '2026-11-15 16:00:00' }).code).toBe(117710);
        expect(replyDecision({ ...base, level: 'helper', now: '2026-11-15 16:00:00' }).code).toBe(117710);
    });
    it('the proc asks MemberAccessCheck (a helper counts) and EventWriteCheck, in the twin\'s order, and is THE ONE WRITER of EventReplies', () => {
        const c = ev('EventReplySet');
        expect(c).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, mymemberclub\);/);
        expect(c).toMatch(/CALL `EventWriteCheck`\(_UserID, myclub, mygroups, mycode\);/);
        const order = ['117712 AS exit_code', '117707 AS exit_code', 'IF myonlist = 0', '117708 AS exit_code', '117709 AS exit_code', '117713 AS exit_code', '117710, 117711'];
        const at = order.map((k) => c.indexOf(k));
        expect(at.every((v) => v > 0)).toBe(true);
        expect([...at].sort((a, b) => a - b)).toEqual(at);
        expect(c).not.toMatch(/mylevel IN \('own', 'full'\)/);
        const writers = allProcs().filter((p) => /INSERT INTO `EventReplies`|UPDATE `EventReplies` SET `Answer`/.test(p.sql)).map((p) => p.name);
        expect(writers).toEqual(['EventReplySet']);
        // replies are never deleted: history stays
        expect(allProcs().filter((p) => /DELETE\s+(\w+\s+)?FROM\s+`EventReplies`/i.test(p.sql)).map((p) => p.name)).toEqual([]);
    });
    it('THE LIST: a stay covering the day, not left by then -- a member who moves or leaves drops out of the future lists only', () => {
        const stays = [{ GroupID: 2, FromDate: '2026-09-01', ToDate: '2026-11-12' }, { GroupID: 3, FromDate: '2026-11-12', ToDate: null }];
        expect(onList(stays, null, [2], '2026-11-11')).toBe(true);
        expect(onList(stays, null, [2], '2026-11-12')).toBe(false);
        expect(onList(stays, null, [3], '2026-11-12')).toBe(true);
        expect(onList(stays, '2026-12-01', [3], '2026-11-30')).toBe(true);
        expect(onList(stays, '2026-12-01', [3], '2026-12-01')).toBe(false);
        const c = ev('EventOccMembersFill');
        expect(c).toMatch(/mg\.`FromDate` <= o\.`OccurDate`\s+AND \(mg\.`ToDate` IS NULL OR mg\.`ToDate` > o\.`OccurDate`\)/);
        expect(c).toMatch(/m\.`LeftDate` IS NULL OR m\.`LeftDate` > o\.`OccurDate`/);
    });
});

describe('THE REMINDERS\' TIMING (EventRsvpRemindersFeed\'s twin; the hourly step)', () => {
    const start = '2026-11-20 16:00:00';
    it('48 hours before the start, and in the deadline\'s last hour', () => {
        expect(rsvpReminderTimes(start, 24)).toEqual([{ step: '48h', at: '2026-11-18 16:00:00' }, { step: 'deadline', at: '2026-11-19 15:00:00' }]);
        expect(rsvpReminderTimes(start, 0)).toEqual([{ step: '48h', at: '2026-11-18 16:00:00' }, { step: 'deadline', at: '2026-11-20 15:00:00' }]);
    });
    it('a 48-hour reminder within 2 hours of the deadline\'s (or after it) is not made: one is enough', () => {
        expect(rsvpReminderTimes(start, 45)).toEqual([{ step: '48h', at: '2026-11-18 16:00:00' }, { step: 'deadline', at: '2026-11-18 18:00:00' }]);
        expect(rsvpReminderTimes(start, 46)).toEqual([{ step: 'deadline', at: '2026-11-18 17:00:00' }]);
        expect(rsvpReminderTimes(start, 72)).toEqual([{ step: 'deadline', at: '2026-11-17 15:00:00' }]);
        expect([RSVP_FIRST_REMINDER_HOURS, RSVP_LAST_REMINDER_LEAD_MIN, RSVP_REMINDER_MIN_GAP_MIN]).toEqual([48, 60, 120]);
    });
    it('the hourly run takes what falls in [now - 60 min, now + 75 min): a missed hour is caught up, nothing twice', () => {
        expect(inFeedWindow('2026-11-18 16:00:00', '2026-11-18 15:00:00')).toBe(true);
        expect(inFeedWindow('2026-11-18 16:00:00', '2026-11-18 16:59:00')).toBe(true);
        expect(inFeedWindow('2026-11-18 16:00:00', '2026-11-18 17:00:01')).toBe(false);
        expect(inFeedWindow('2026-11-18 16:15:00', '2026-11-18 15:00:00')).toBe(false);
        expect([RSVP_FEED_BACK_MIN, RSVP_FEED_AHEAD_MIN]).toEqual([60, 75]);
    });
    it('the SQL says the same: the window, 48 h, the deadline less 60 minutes, the 2-hour gap, only active clubs, only the unanswered', () => {
        const c = ev('EventRsvpRemindersFeed');
        expect(c).toMatch(/SET myfrom = mynow - INTERVAL 60 MINUTE, myto = mynow \+ INTERVAL 75 MINUTE;/);
        expect(c).toMatch(/'deadline', o\.`StartUtc` - INTERVAL e\.`RsvpDeadlineHours` HOUR - INTERVAL 60 MINUTE/);
        expect(c).toMatch(/'48h', o\.`StartUtc` - INTERVAL 48 HOUR/);
        expect(c).toMatch(/<= o\.`StartUtc` - INTERVAL e\.`RsvpDeadlineHours` HOUR - INTERVAL 60 MINUTE - INTERVAL 120 MINUTE/);
        expect(c).toMatch(/o\.`Cancelled` = 1 OR e\.`RsvpOn` = 0 OR c\.`Status` <> 'active' OR o\.`StartUtc` <= mynow/);
        expect(c).toMatch(/WHERE NOT EXISTS \(SELECT 1 FROM `EventReplies` r WHERE/);
        // push for an adult with the app, mail for one without
        expect(c).toMatch(/IF\(EXISTS \(SELECT 1 FROM `UserDeviceTokens` k WHERE k\.`UserID` = t\.`UserID`\), 'push', 'email'\)/);
        // queued at its time, as ReminderQueueAdd would (nothing an hour late)
        expect(c).toMatch(/INSERT IGNORE INTO `ReminderQueue`[\s\S]*?'rsvp', r\.`ReminderID`[\s\S]*?r\.`FireAt` >= UTC_TIMESTAMP\(\) - INTERVAL 1 HOUR/);
    });
    it('THE HOURLY STEP is a jobs-worker job with a one-hour interval; the queue re-checks an rsvp row at fire time', () => {
        expect(RSVP_REMINDERS_JOB).toBe('rsvp-reminders');
        expect(isDailyStepName(RSVP_REMINDERS_JOB)).toBe(true);
        expect(RSVP_REMINDERS_EVERY_SECONDS).toBe(3600);
        const step = readFileSync(join(__dirname, 'rsvpReminders.step.ts'), 'utf8');
        expect(step).toMatch(/registerMinute\(\{[\s\S]*?everySeconds: RSVP_REMINDERS_EVERY_SECONDS/);
        expect(proc('Reminders', 'ReminderQueueClaim')).toMatch(/CALL `EventRsvpReminderRecheck`\(\);\s+UPDATE `ReminderQueue` q/);
        const r = ev('EventRsvpReminderRecheck');
        expect(r).toMatch(/q\.`Kind` = 'rsvp' AND q\.`Status` = 0 AND q\.`FireAt` <= UTC_TIMESTAMP\(\)/);
        expect(r).toMatch(/r\.`ReminderID` IS NULL OR e\.`EventID` IS NULL OR e\.`DeletedAt` IS NOT NULL OR e\.`CancelledAt` IS NOT NULL OR e\.`RsvpOn` = 0/);
        expect(reminderAlertType('rsvp')).toBe('rsvp_reminder');
        expect(reminderAlertType('generic')).toBe('reminder');
        expect(MAIL_KINDS).toEqual(expect.arrayContaining(['event_notice', 'rsvp_reminder']));
    });
});

describe('THE CLASH WARNING (EventClashesSelect\'s twin): the same place, overlapping times; never a refusal', () => {
    const occ = (id: number, s: string, e: string, place: number | null, text = '', cancelled = 0) => ({
        EventID: id, OccurDate: s.slice(0, 10), StartLocal: s, EndLocal: e, StartUtc: utcText(localToUtc(s)), EndUtc: utcText(localToUtc(e)),
        Cancelled: cancelled, CancelReason: '', Changed: 0, PlaceID: place, PlaceText: text, Note: '',
    });
    it('touching ends are no clash; a place by its id, a typed place by its folded text; no place never clashes', () => {
        expect(overlaps('17:00', '18:30', '18:30', '20:00')).toBe(false);
        expect(overlaps('17:00', '18:30', '18:29', '20:00')).toBe(true);
        expect(samePlace({ PlaceID: 6, PlaceText: '' }, { PlaceID: 6, PlaceText: '' })).toBe(true);
        expect(samePlace({ PlaceID: 6, PlaceText: '' }, { PlaceID: 7, PlaceText: '' })).toBe(false);
        expect(samePlace({ PlaceID: null, PlaceText: '  Dvorana  OŠ ' }, { PlaceID: null, PlaceText: 'dvorana oš' })).toBe(true);
        expect(samePlace({ PlaceID: null, PlaceText: '' }, { PlaceID: null, PlaceText: '' })).toBe(false);
        expect(samePlace({ PlaceID: 6, PlaceText: '' }, { PlaceID: null, PlaceText: 'Glavni teren' })).toBe(false);
    });
    it('U13 at 17:30 on the main field clashes with U11 at 17:00 there; not with the other field, a cancelled one or itself', () => {
        const mine = [occ(2, '2026-11-16 17:30:00', '2026-11-16 19:00:00', 6)];
        const others = [occ(1, '2026-11-16 17:00:00', '2026-11-16 18:30:00', 6), occ(3, '2026-11-16 17:00:00', '2026-11-16 18:30:00', 7),
            occ(4, '2026-11-16 17:00:00', '2026-11-16 18:30:00', 6, '', 1), occ(2, '2026-11-16 17:30:00', '2026-11-16 19:00:00', 6)];
        expect(findClashes(mine, others)).toEqual([{ OccurDate: '2026-11-16', OtherEventID: 1, OtherOccurDate: '2026-11-16' }]);
    });
    it('the SQL compares the same way, after the save, and the create / update answer carries it (it never stops the save)', () => {
        const c = ev('EventClashesSelect');
        expect(c).toMatch(/a\.`StartUtc` < b\.`EndUtc` AND b\.`StartUtc` < a\.`EndUtc`/);
        expect(c).toMatch(/a\.`PlaceID` IS NOT NULL AND b\.`PlaceID` IS NOT NULL AND a\.`PlaceID` = b\.`PlaceID`/);
        expect(c).toMatch(/DELETE FROM `tmpEventOcc` WHERE `EventID` = _EventID OR `Cancelled` = 1;/);
        for (const name of ['ClubEventCreate', 'EventUpdate']) {
            const p = ev(name);
            expect(p).toMatch(/COMMIT;[\s\S]*CALL `EventClashesSelect`\(/);
            expect(p).not.toMatch(/clash[\s\S]{0,40}exit_code/i);
        }
    });
});

describe('THE ONE PLACE A SERIES BECOMES OCCURRENCES, and what the procs promise', () => {
    it('only EventOccurrencesFill expands a series: Zagreb\'s wall clock to UTC per day, the weekday mask, the exceptions', () => {
        const c = ev('EventOccurrencesFill');
        expect(c).toMatch(/CONVERT_TZ\(o\.`S`, 'Europe\/Zagreb', 'UTC'\), CONVERT_TZ\(o\.`E`, 'Europe\/Zagreb', 'UTC'\)/);
        expect(c).toMatch(/\(e\.`RepeatDays` & \(1 << WEEKDAY\(dd\.`d`\)\)\) <> 0/);
        expect(c).toMatch(/SET myfrom = _From - INTERVAL 7 DAY, myto = _To \+ INTERVAL 7 DAY;/);
        expect(c).toMatch(/WHERE DATE\(o\.`S`\) BETWEEN _From AND _To;/);
        const expanding = allProcs().filter((p) => /RepeatDays` & \(1 << WEEKDAY/.test(p.sql) && /INSERT INTO `tmpEventOcc`/.test(p.sql)).map((p) => p.name);
        expect(expanding).toEqual(['EventOccurrencesFill']);
    });
    it('every writer asks EventWriteCheck and ClubWriteCheck; a club role on another club is "no such event" (403)', () => {
        for (const name of ['ClubEventCreate', 'EventUpdate', 'EventCancel', 'EventRestore', 'EventDelete']) {
            const c = ev(name);
            expect({ name, write: /CALL `EventWriteCheck`\(/.test(c), club: /CALL `ClubWriteCheck`\(/.test(c) }).toEqual({ name, write: true, club: true });
        }
        for (const code of [117701, 117702, 117712]) expect(FORBIDDEN_EXIT_CODES.has(code)).toBe(true);
    });
    it('THE NOTICE (a changed time or place, a cancellation) asks ClubSendCheck first, tells only occurrences still to come, never the one who changed it', () => {
        const c = ev('EventNotify');
        expect(c).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);\s+IF myclub = 0 OR mycode <> 0 THEN\s+LEAVE MyProc;/);
        expect(c).toMatch(/WHERE `StartUtc` <= UTC_TIMESTAMP\(\)/);
        expect(c).toMatch(/WHERE n\.`UserID` = IFNULL\(_ActorUserID, 0\)/);
        // the mails: the adults WITHOUT a push token
        expect(c).toMatch(/SELECT 'mails' AS _set[\s\S]*?WHERE NOT EXISTS \(SELECT 1 FROM `UserDeviceTokens` t WHERE t\.`UserID` = n\.`UserID`\)/);
        const notifying = allProcs().filter((p) => /'event_cancelled'/.test(p.sql) && /INSERT INTO `Notifications`/.test(p.sql)).map((p) => p.name);
        expect(notifying).toEqual(['EventNotify']);
        // cancel, a changed time or place, and a restore tell the group; a new event and a delete tell nobody
        for (const name of ['EventCancel', 'EventRestore', 'EventUpdate']) expect(ev(name)).toMatch(/CALL `EventNotify`\(/);
        for (const name of ['ClubEventCreate', 'EventDelete', 'EventReplySet']) expect(ev(name)).not.toMatch(/EventNotify/);
    });
    it('the parents\' list is MemberAccessCheck\'s rule on a list (own wins, an ended link gives nothing, no club in setup)', () => {
        const c = ev('EventMyMembersFill');
        expect(c).toMatch(/c\.`Status` IN \('active', 'paused'\)/);
        expect(c).toMatch(/g\.`AdultUserID` = _UserID AND g\.`EndedAt` IS NULL/);
        expect(proc('Members', 'MembersMine')).toMatch(/c\.`Status` IN \('active', 'paused'\)/);
    });
    it('a change of a time or RSVP drops the reminders still owed; a cancellation and a delete too', () => {
        for (const name of ['EventUpdate', 'EventCancel', 'EventDelete']) expect(ev(name)).toMatch(/CALL `EventRemindersDrop`\(/);
        expect(ev('EventRemindersDrop')).toMatch(/q\.`Status` IN \(2, 3\)/);
    });
});

describe('the DTOs, the words', () => {
    const data = { Kind: 'training', GroupIDs: [2], PlaceID: 6, StartLocal: '2026-11-16 17:00', EndLocal: '2026-11-16 18:30', RepeatDays: 21, RepeatUntil: '2027-01-31' };
    it('an event: a kind, groups, wall-clock times, a series with its end; a scope with its day; a reason for a cancellation', () => {
        expect(codes(plainToInstance(EventDataDto, data))).toEqual([]);
        expect(codes(plainToInstance(EventDataDto, { ...data, Kind: 'party' }))).toContain('42131');
        expect(codes(plainToInstance(EventDataDto, { ...data, GroupIDs: [] }))).toContain('42131');
        expect(codes(plainToInstance(EventDataDto, { ...data, StartLocal: '2026-11-16T17:00:00Z' }))).toContain('42131');
        expect(codes(plainToInstance(EventDataDto, { ...data, RepeatUntil: undefined }))).toContain('42131');
        expect(codes(plainToInstance(EventDataDto, { ...data, RepeatDays: 0, RepeatUntil: undefined }))).toEqual([]);
        expect(codes(plainToInstance(EventUpdateDto, { ...data, Scope: 'one' }))).toContain('42133');
        expect(codes(plainToInstance(EventUpdateDto, { ...data, Scope: 'one', Date: '2026-11-16' }))).toEqual([]);
        expect(codes(plainToInstance(EventUpdateDto, { ...data, Scope: 'all' }))).toEqual([]);
        expect(codes(plainToInstance(EventCancelDto, { Scope: 'one', Date: '2026-11-16', Reason: 'x' }))).toContain('42135');
        expect(codes(plainToInstance(EventReplyDto, { Date: '2026-11-16', MemberID: 6, Answer: 'maybe' }))).toContain('42134');
        expect(checkEventTimes({ StartLocal: '2026-11-16 17:00', EndLocal: '2026-11-16 17:00', RepeatDays: 0, RepeatUntil: null })).toBe(117705);
        expect(checkEventTimes({ StartLocal: '2026-11-16 17:00', EndLocal: '2026-11-16 18:00', RepeatDays: 21, RepeatUntil: '2027-12-01' })).toBe(117706);
        expect(checkEventTimes({ StartLocal: '2026-11-16 17:00', EndLocal: '2026-11-16 18:00', RepeatDays: 21, RepeatUntil: '2026-11-15' })).toBe(117706);
    });
    it('"pet 14.11. 17:00" / "Fri 14 Nov 17:00", as the SQL writes it; the mail says what, when, where, why and links to Raspored', () => {
        expect(whenText('2026-11-13 17:00:00', 'hr')).toBe('pet 13.11. 17:00');
        expect(whenText('2026-11-13 17:00:00', 'en')).toBe('Fri 13 Nov 17:00');
        expect(ev('EventNotify')).toMatch(/ELT\(WEEKDAY\(myfirst\) \+ 1, 'pon', 'uto', 'sri', 'čet', 'pet', 'sub', 'ned'\), ' ', DATE_FORMAT\(myfirst, '%e\.%c\. %H:%i'\)/);
        const html = giveMeMailTemplateEventNotice({ kind: 'cancelled', series: false, clubName: 'NK Primjer', title: 'Trening U11', startLocal: '2026-11-16 17:00',
            endLocal: '2026-11-16 18:30', place: 'Glavni teren', reason: 'Teren <pod> vodom', message: 'Otkazano: Trening U11, pon 16.11. 17:00 (Teren <pod> vodom)',
            link: 'http://localhost:8095/raspored' }, 'hr');
        expect(html).toContain('pon 16.11. 17:00–18:30');
        expect(html).toContain('Teren &lt;pod&gt; vodom');
        expect(html).not.toContain('<pod>');
        expect(html).toContain('http://localhost:8095/raspored');
    });
});
