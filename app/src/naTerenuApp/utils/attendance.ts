import type { AttendanceStatus } from '@library/services/attendanceService';

/**
 * Attendance's words and marks in the app (task 17). The keys are spelled out so the i18n scan sees them; the API decides
 * every status, count and percent -- these only name them.
 */
export const STATUS_KEY: Record<AttendanceStatus, string> = {
    present: 'app:attendance.status.present',
    late: 'app:attendance.status.late',
    excused: 'app:attendance.status.excused',
    absent: 'app:attendance.status.absent',
};
/** The one-tap buttons on a row, in the order a coach reads them. */
export const STATUS_BUTTONS: AttendanceStatus[] = ['present', 'late', 'excused', 'absent'];
export const STATUS_SHORT_KEY: Record<AttendanceStatus, string> = {
    present: 'app:attendance.short.present',
    late: 'app:attendance.short.late',
    excused: 'app:attendance.short.excused',
    absent: 'app:attendance.short.absent',
};
export const STATUS_ICON: Record<AttendanceStatus, string> = { present: '✓', late: '⏱', excused: '✉', absent: '✗' };
export const EVENT_KIND_PLURAL_KEY: Record<string, string> = {
    training: 'app:attendance.kind.training',
    match: 'app:attendance.kind.match',
    tournament: 'app:attendance.kind.tournament',
    camp: 'app:attendance.kind.camp',
    meeting: 'app:attendance.kind.meeting',
    other: 'app:attendance.kind.other',
};
/** Why the sheet may not be changed now: the API's WriteCode, as the app says it. */
export const WRITE_CODE_KEY: Record<number, string> = {
    117722: 'app:attendance.why.cancelled',
    117723: 'app:attendance.why.notYet',
    117724: 'app:attendance.why.managers',
    117725: 'app:attendance.why.late',
    117003: 'app:attendance.why.closed',
    117004: 'app:attendance.why.paused',
};
/** "8 / 9 · 89 %" -- came of counted, and the percent; '—' when nothing counts. */
export const percentText = (p: number | null | undefined): string => (p === null || p === undefined ? '—' : `${String(p)} %`);
/** The sheet's key in the outbox and the cache. */
export const sheetKey = (eventID: number, date: string): string => `${String(eventID)}|${date}`;
/** 'dd.mm.' of 'YYYY-MM-DD…'. */
export const dayShort = (day: string): string => `${day.slice(8, 10)}.${day.slice(5, 7)}.`;
/** 'dd.mm.yyyy.' of 'YYYY-MM-DD…' (a period that may span a year). */
export const dayFull = (day: string): string => `${day.slice(8, 10)}.${day.slice(5, 7)}.${day.slice(0, 4)}.`;
