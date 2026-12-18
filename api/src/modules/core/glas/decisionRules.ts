/**
 * THE REGISTER OF DECISIONS -- GLAS KLUBA, FIRST STEP (PLAN §4.15 "The register of decisions", §6 `Decision`; task 24): THE PURE
 * TWINS of mysql/proc/Glas/Decision*.sql and ClubDecision*.sql, and the words the PDF / Excel print.
 *
 *   * A decision is ENTERED by the president or the secretary and gets the next number OF ITS YEAR (the year of the day it was
 *     made) from the locked counter: "7/2027", no gaps.
 *   * IT IS NEVER EDITED. A correction or a repeal is a NEW decision that names the old one; the old one then shows "zamijenjena
 *     odlukom 9/2027" (or "stavljena izvan snage odlukom 9/2027") -- read from the newer row, so no row ever changes.
 *   * Visibility: the board (president, treasurer, secretary) sees every decision; staff, a member and a member's full guardian
 *     the ones published to the members.
 */

export type DecisionBody = 'assembly' | 'board' | 'president';
export const DECISION_BODIES: readonly DecisionBody[] = ['assembly', 'board', 'president'];
export type DecisionVisibility = 'board' | 'members';
export const DECISION_VISIBILITIES: readonly DecisionVisibility[] = ['board', 'members'];
export type ReplaceKind = 'correction' | 'repeal';
export const REPLACE_KINDS: readonly ReplaceKind[] = ['correction', 'repeal'];

export const TITLE_MIN = 3;
export const TITLE_MAX = 200;
export const TEXT_MAX = 20000;
export const SESSION_MAX = 120;
export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** How far back a decision may be dated (entering an old register when a club starts). */
export const MAX_YEARS_BACK = 30;
export const FILE_MIMES: ReadonlySet<string> = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);

/** "7/2027" */
export const decisionLabel = (num: unknown, year: unknown): string => `${String(Number(num ?? 0))}/${String(Number(year ?? 0))}`;

export const BODY_WORDS: Record<'hr' | 'en', Record<DecisionBody, string>> = {
    hr: { assembly: 'Skupština', board: 'Upravni odbor', president: 'Predsjednik' },
    en: { assembly: 'Assembly', board: 'Board', president: 'President' },
};
export const VISIBILITY_WORDS: Record<'hr' | 'en', Record<DecisionVisibility, string>> = {
    hr: { board: 'Uprava', members: 'Svi članovi' },
    en: { board: 'The board', members: 'All members' },
};

/** What the OLD decision says once a newer one replaced it. */
export const replacedText = (kind: string, label: string, lang: 'hr' | 'en' = 'hr'): string => {
    if (!label) return '';
    if (lang === 'en') return kind === 'repeal' ? `repealed by decision ${label}` : `replaced by decision ${label}`;
    return kind === 'repeal' ? `stavljena izvan snage odlukom ${label}` : `zamijenjena odlukom ${label}`;
};
/** What the NEW decision says about the one it names. */
export const replacesText = (kind: string, label: string, lang: 'hr' | 'en' = 'hr'): string => {
    if (!label) return '';
    if (lang === 'en') return kind === 'repeal' ? `repeals decision ${label}` : `corrects decision ${label}`;
    return kind === 'repeal' ? `stavlja izvan snage odluku ${label}` : `ispravlja odluku ${label}`;
};

export interface ReaderFacts {
    /** Active roles of the caller in the club. */
    roles: ReadonlySet<string>;
    /** The caller's own member record there, not left. */
    ownMember: boolean;
    /** A FULL guardian link to a member there who has not left (a helper's link does not count). */
    fullGuardian: boolean;
    clubStatus: string;
}
/**
 * DecisionAccess's twin: { code, board, enter }. The board (president / treasurer / secretary) reads every decision; the president
 * and the secretary enter them; any other role, an own member record or a full guardian's link reads the published ones -- a
 * member's or a guardian's standing only in an active / paused club (task 26: a closed club is lost to its members). Nothing: 117001.
 */
export const decisionReader = (f: ReaderFacts): { code: number; board: boolean; enter: boolean } => {
    const board = f.roles.has('president') || f.roles.has('treasurer') || f.roles.has('secretary');
    const enter = f.roles.has('president') || f.roles.has('secretary');
    const memberSide = ['active', 'paused'].includes(f.clubStatus) && (f.ownMember || f.fullGuardian);
    if (f.roles.size === 0 && !memberSide) return { code: 117001, board: false, enter: false };
    return { code: 0, board, enter };
};
/** May a reader with these rights see a decision of this visibility? */
export const decisionVisible = (board: boolean, visibility: string): boolean => board || visibility === 'members';

/** The decision's day: not after today (Zagreb), not more than MAX_YEARS_BACK years back (117983). */
export const sessionDateOk = (day: unknown, today: string): boolean => {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const d = new Date(`${day}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== day) return false;
    const floor = `${String(Number(today.slice(0, 4)) - MAX_YEARS_BACK)}${today.slice(4)}`;
    return day <= today && day >= floor;
};

/** ClubDecisionCreate's 117988: a kind with a decision to replace, and only with one. */
export const replaceOk = (replacesID: number, kind: string): boolean =>
    (replacesID > 0) === (REPLACE_KINDS as readonly string[]).includes(kind) && (kind === '' || (REPLACE_KINDS as readonly string[]).includes(kind));

export const titleOk = (t: unknown): boolean => typeof t === 'string' && t.trim().length >= TITLE_MIN && t.trim().length <= TITLE_MAX && !/[\r\n]/.test(t);
export const textOk = (t: unknown): boolean => typeof t === 'string' && t.trim().length >= 1 && t.length <= TEXT_MAX;

/** decisions/<ClubID>/<uuid>.<ext> -- swept when no DecisionFiles row points at it (S3ReferencedKeysGet). */
export const decisionFileKey = (clubID: number, uuid: string, ext: string): string => `decisions/${String(clubID)}/${uuid}.${ext}`;

/** Gapless: the numbers of one year, sorted, are 1..n. */
export const gapless = (numbers: readonly number[]): boolean => {
    const s = [...numbers].sort((a, b) => a - b);
    return s.every((n, i) => n === i + 1);
};
