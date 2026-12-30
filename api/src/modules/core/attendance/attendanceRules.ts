/**
 * ATTENDANCE'S RULES AS PURE FUNCTIONS (PLAN §4.8, §5.6; task 17): the twins of the procs in mysql/proc/Attendance/. THE
 * PROCS DECIDE; these say the same thing in TypeScript so jest can hold them to it without a database
 * (attendance.spec.ts reads the SQL; attendance.db.spec.ts runs both against the local database).
 *
 *   sheetAccess          <-> AttendanceAccessCheck   who reads / writes a sheet, the 7-day rule
 *   markOutcome          <-> AttendanceMarkApply     new | changed (logged) | same | stale (logged 'lost' once, task 78):
 *                                                    A RESEND CHANGES NOTHING
 *   applyMarks           <-> AttendanceSave          "Svi prisutni" fills what is missing, then each tap in order
 *   attendancePercent    <-> every `Percent` column  (present + late) / (present + late + absent), half up
 *   countRows            <-> the stats' sums         excused shown, never against; a guest counted apart
 *   statsScope           <-> ClubAttendanceStats     who may read whose numbers (staff)
 *   memberAttendanceView <-> MemberAttendanceGet     a player's numbers: staff, or the player's own adults only
 *
 * THE OCCURRENCE is (EventID, OccurDate = its original day), as for RSVP (EventReplies); its DAY for the rules is the day
 * it is held (a moved training counts from its new day), Zagreb's.
 */

export const ATTENDANCE_STATUSES = ['present', 'absent', 'excused', 'late'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];
/** A coach is ticked present, or unticked (absent): the base for coach hours, later. */
export const COACH_STATUSES = ['present', 'absent'] as const;
/** "The coach can change a sheet for 7 days; after that the secretary" (PLAN §4.8 step 3): until the 7th day after its day. */
export const COACH_EDIT_DAYS = 7;
/** At most this many taps in one request (a phone's whole offline queue for one sheet). */
export const MAX_MARKS = 300;
/** The numbers cover at most a year. */
export const MAX_STATS_DAYS = 366;
/** The guest picker wants at least two characters and answers at most 20 members. */
export const GUEST_QUERY_MIN = 2;
export const MAX_GUESTS = 20;

/** The Excel's cell per mark (the legend is printed under the title): a guest who came is G. */
export const CELL_LETTER: Record<AttendanceStatus, string> = { present: 'P', late: 'K', excused: 'I', absent: 'O' };
export const GUEST_LETTER = 'G';

export const addDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/**
 * A tap's instant as the client sends it ('2026-11-12T17:05:03.123Z', the 'Z' required) -> the procs' UTC
 * 'YYYY-MM-DD HH:MM:SS.mmm'; null for nothing or a value that is not one (the proc then takes its now).
 */
export function normTappedAt(v: string | null | undefined): string | null {
    if (!v) return null;
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(v);
    if (!m) return null;
    const t = Date.parse(v);
    if (!Number.isFinite(t)) return null;
    return `${m[1]} ${m[2]}.${(m[3] ?? '0').padEnd(3, '0')}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// THE PERCENT
// ---------------------------------------------------------------------------------------------------------------------

/**
 * THE ONE PERCENT (every `Percent` the procs answer): (present + late) / (present + late + absent) x 100, rounded HALF UP
 * in integers -- (200 x came + counted) DIV (2 x counted) -- so SQL and TypeScript cannot differ by a float. EXCUSED never
 * counts against a player (it is neither came nor counted); A GUEST'S APPEARANCE (at another group's session) is counted
 * apart and never in a percent (else a player could go over 100 %). null when nothing counts.
 */
export function attendancePercent(c: { present: number; late: number; absent: number }): number | null {
    const came = c.present + c.late;
    const counted = came + c.absent;
    if (counted === 0) return null;
    return Math.floor((200 * came + counted) / (2 * counted));
}

export interface CountedRow { Status: AttendanceStatus; Guest: number }
export interface AttendanceCounts { Present: number; Late: number; Excused: number; Absent: number; Guest: number; Percent: number | null }

/** The sums every set answers: a player's own-list rows by status, the guest appearances (present or late) apart. */
export function countRows(rows: readonly CountedRow[]): AttendanceCounts {
    const own = rows.filter((r) => Number(r.Guest) === 0);
    const n = (s: AttendanceStatus) => own.filter((r) => r.Status === s).length;
    const c = { Present: n('present'), Late: n('late'), Excused: n('excused'), Absent: n('absent'),
        Guest: rows.filter((r) => Number(r.Guest) === 1 && (r.Status === 'present' || r.Status === 'late')).length };
    return { ...c, Percent: attendancePercent({ present: c.Present, late: c.Late, absent: c.Absent }) };
}

// ---------------------------------------------------------------------------------------------------------------------
// WHO READS AND WRITES A SHEET
// ---------------------------------------------------------------------------------------------------------------------

export interface SheetAccessInput {
    /** Any active club role in the event's club. */
    hasRole: boolean;
    /** The president or the secretary. */
    isBoard: boolean;
    /** A coach of ONE of the event's groups. */
    coachOf: boolean;
    /** A team manager of one of the event's groups. */
    managerOf: boolean;
    /** Clubs.ManagersTakeAttendance (PLAN §2.1: off by default). */
    managersTakeAttendance: boolean;
    /** The occurrence exists on that day. */
    occurs: boolean;
    cancelled: boolean;
    /** ClubWriteCheck: 0 | 117003 closed | 117004 paused. */
    clubWriteCode: number;
    /** Zagreb's today and the day the occurrence is held. */
    today: string;
    day: string;
}

/**
 * AttendanceAccessCheck's twin, in its order. READ: the board, a coach or a team manager of one of its groups (else
 * 117721); WRITE: the club writable, not cancelled (117722), its day come (117723), then the board any time; a team
 * manager only while the club allows it (117724); a coach (or that manager) until the 7th day after (117725).
 */
export function sheetAccess(i: SheetAccessInput): { code: 0 | 117721 | 117707; writeCode: number; until: string | null } {
    if (!i.hasRole || (!i.isBoard && !i.coachOf && !i.managerOf)) return { code: 117721, writeCode: 0, until: null };
    if (!i.occurs) return { code: 117707, writeCode: 0, until: null };
    const until = addDays(i.day, COACH_EDIT_DAYS);
    let writeCode = 0;
    if (i.clubWriteCode !== 0) writeCode = i.clubWriteCode;
    else if (i.cancelled) writeCode = 117722;
    else if (i.today < i.day) writeCode = 117723;
    else if (i.isBoard) writeCode = 0;
    else if (!i.coachOf && !i.managersTakeAttendance) writeCode = 117724;
    else if (i.today > until) writeCode = 117725;
    return { code: 0, writeCode, until };
}

// ---------------------------------------------------------------------------------------------------------------------
// ONE MARK, AND A BATCH OF THEM
// ---------------------------------------------------------------------------------------------------------------------

export type MarkOutcome = 'new' | 'changed' | 'same' | 'stale';
export interface SheetRow { Status: AttendanceStatus; Reason: string; MarkedAt: string; Guest: number }
export interface Mark { key: string; Status: AttendanceStatus; Reason?: string; TappedAt: string; Guest?: number }

/**
 * AttendanceMarkApply's twin: no row -> 'new'; a tap OLDER than the row's newest one -> 'stale' (a phone that was offline
 * loses to a newer tap already saved); the same status and reason -> 'same' (A RESEND CHANGES NOTHING; a newer tap that
 * agrees only moves the row's time on); else 'changed' (and only then a change is logged). Times compare as UTC
 * 'YYYY-MM-DD HH:MM:SS.mmm' strings.
 */
export function markOutcome(row: SheetRow | null, mark: Pick<Mark, 'Status' | 'Reason' | 'TappedAt'>): MarkOutcome {
    if (!row) return 'new';
    if (mark.TappedAt < row.MarkedAt) return 'stale';
    if (row.Status === mark.Status && row.Reason === (mark.Reason ?? '').trim().slice(0, 300)) return 'same';
    return 'changed';
}

export interface AttendanceChangeLog { key: string; OldStatus: AttendanceStatus; NewStatus: AttendanceStatus; OldReason: string; NewReason: string; TappedAt: string }

/** A row of the change log as AttendanceMarkApply wrote it (task 78: the outcome, and the mark the row held before). */
export interface LoggedChange extends AttendanceChangeLog { Outcome: 'changed' | 'lost'; PrevMarkedAt: string }

/**
 * DOES THE LOG ALREADY KNOW THIS MARK? (AttendanceMarkApply's NOT EXISTS before it logs a lost tap): logged before -- lost, or
 * applied as a change (its tap time and new values) -- or the row's state when a change replaced it (applied as new or same:
 * PrevMarkedAt and the old values). Then a resend of it writes nothing.
 */
export function logKnows(log: readonly LoggedChange[], key: string, m: { Status: string; Reason: string; TappedAt: string }): boolean {
    return log.some((x) => x.key === key && ((x.TappedAt === m.TappedAt && x.NewStatus === m.Status && x.NewReason === m.Reason)
        || (x.PrevMarkedAt === m.TappedAt && x.OldStatus === m.Status && x.OldReason === m.Reason)));
}

/**
 * AttendanceSave's twin on a sheet held in memory (key = 'm:<MemberID>' | 'c:<UserID>'): "Svi prisutni" first -- each
 * listed member WITHOUT a row becomes present, or excused with the reason when their RSVP was "Ne dolazim" -- then each
 * mark in order through markOutcome; a tap from the future counts as `now`. Returns the outcomes and the change log rows
 * the batch wrote; the sheet is changed in place.
 * TWO COACHES ON ONE CHILD (task 78; PLAN §4.23 step 6): THE LATER TAP WINS, and an older tap that said something else is
 * `lost` -- logged once (`log`: the change log so far, kept across batches and appended to; logKnows), with the row it
 * lost to (Prev*: in the proc, who holds the row and since when).
 */
export function applyMarks(sheet: Map<string, SheetRow>, batch: {
    allPresentAt?: string | null; listed?: string[]; noReplies?: Record<string, string>; marks: Mark[]; now: string; log?: LoggedChange[];
}): { outcomes: MarkOutcome[]; changes: AttendanceChangeLog[]; lost: Array<AttendanceChangeLog & { PrevMarkedAt: string }>; allPresentNew: number } {
    let allPresentNew = 0;
    if (batch.allPresentAt) {
        const at = batch.allPresentAt > batch.now ? batch.now : batch.allPresentAt;
        for (const key of batch.listed ?? []) {
            if (sheet.has(key)) continue;
            const no = batch.noReplies?.[key];
            sheet.set(key, { Status: no !== undefined ? 'excused' : 'present', Reason: no ?? '', MarkedAt: at, Guest: 0 });
            allPresentNew++;
        }
    }
    const outcomes: MarkOutcome[] = [];
    const changes: AttendanceChangeLog[] = [];
    const lost: Array<AttendanceChangeLog & { PrevMarkedAt: string }> = [];
    const log = batch.log ?? [];
    for (const m of batch.marks) {
        const tapped = m.TappedAt > batch.now ? batch.now : m.TappedAt;
        const reason = (m.Reason ?? '').trim().slice(0, 300);
        const row = sheet.get(m.key) ?? null;
        const out = markOutcome(row, { Status: m.Status, Reason: reason, TappedAt: tapped });
        outcomes.push(out);
        if (out === 'new') sheet.set(m.key, { Status: m.Status, Reason: reason, MarkedAt: tapped, Guest: m.Guest ?? 0 });
        if (out === 'stale' && row && !(row.Status === m.Status && row.Reason === reason) && !logKnows(log, m.key, { Status: m.Status, Reason: reason, TappedAt: tapped })) {
            const l = { key: m.key, OldStatus: row.Status, NewStatus: m.Status, OldReason: row.Reason, NewReason: reason, TappedAt: tapped, PrevMarkedAt: row.MarkedAt };
            lost.push(l);
            log.push({ ...l, Outcome: 'lost' });
        }
        // a newer tap that agrees moves the row's time on (nothing logged), so an older one still on its way stays older
        if (out === 'same' && row && tapped > row.MarkedAt) sheet.set(m.key, { ...row, MarkedAt: tapped });
        if (out === 'changed' && row) {
            changes.push({ key: m.key, OldStatus: row.Status, NewStatus: m.Status, OldReason: row.Reason, NewReason: reason, TappedAt: tapped });
            log.push({ key: m.key, OldStatus: row.Status, NewStatus: m.Status, OldReason: row.Reason, NewReason: reason, TappedAt: tapped, Outcome: 'changed', PrevMarkedAt: row.MarkedAt });
            sheet.set(m.key, { ...row, Status: m.Status, Reason: reason, MarkedAt: tapped });
        }
    }
    return { outcomes, changes, lost, allPresentNew };
}

// ---------------------------------------------------------------------------------------------------------------------
// WHO READS WHOSE NUMBERS
// ---------------------------------------------------------------------------------------------------------------------

/**
 * ClubAttendanceStats' (and ClubAttendanceExport's) scope: the board every group; a coach / team manager only their own
 * groups (117728 for another, or with no group at all); anybody without a club role 117001.
 */
export function statsScope(i: { hasRole: boolean; isBoard: boolean; myGroupIDs: readonly number[]; groupID: number }): 0 | 117001 | 117728 {
    if (!i.hasRole) return 117001;
    if (!i.isBoard && i.myGroupIDs.length === 0) return 117728;
    if (i.groupID > 0 && !i.isBoard && !i.myGroupIDs.includes(i.groupID)) return 117728;
    return 0;
}

/**
 * MemberAttendanceGet's view: 'staff' for the board, or a coach / team manager of a group the member is NOW in; else the
 * member's own adults through MemberAccessCheck -- own, full (a guardian) or helper (pratnja: PLAN §2.1 lists attendance)
 * -- in a club past setup: 'parent'. Anybody else null (117501: not found). A parent never sees another child.
 */
export function memberAttendanceView(i: {
    isBoard: boolean; coachOfMembersGroup: boolean; level: '' | 'own' | 'full' | 'helper'; clubStatus: string;
}): 'staff' | 'parent' | null {
    if (i.isBoard || i.coachOfMembersGroup) return 'staff';
    if (i.level !== '' && ['active', 'paused'].includes(i.clubStatus)) return 'parent';
    return null;
}

// ---------------------------------------------------------------------------------------------------------------------
// THE EXCEL'S CELLS
// ---------------------------------------------------------------------------------------------------------------------

/** One mark as the Excel prints it: P / K / I / O, a guest who came G; '' = no row (not on that sheet). */
export function cellLetter(status: string | null | undefined, guest: number | null | undefined): string {
    if (!status || !(ATTENDANCE_STATUSES as readonly string[]).includes(status)) return '';
    if (Number(guest) === 1 && (status === 'present' || status === 'late')) return GUEST_LETTER;
    return CELL_LETTER[status as AttendanceStatus];
}
