import { zagrebAt, zagrebToday } from '../../../common/jobs/zagrebDay';

/* The daily step's names and its instant, PURE (ladder.step.ts registers the step; ladder.spec.ts tests these without Nest). */

/** The jobs worker's daily step: the ladder's deadlines. */
export const LADDER_STEP = 'ladder';
/** 07:00 Zagreb, with the medical and background steps. */
export const LADDER_HOUR = 7;
/** The hourly run of the 48 hours only (a minute job with a one-hour interval). */
export const LADDER_CONFIRM_JOB = 'ladder-confirm';
export const LADDER_CONFIRM_EVERY_SECONDS = 3600;

/** 'YYYY-MM-DD HH:MM:SS' in UTC, as LadderDeadlinesRun takes its instant. */
export const utcText = (d: Date): string => d.toISOString().slice(0, 19).replace('T', ' ');

/**
 * The step's instant: NOW when the step runs for today (the timer, or the console's "run now"), else the step's hour on that day
 * (a test's "as of" day in the code profile: POST /admin/jobs/run { Step: 'ladder', AsOf }).
 */
export const ladderAsOf = (day: string, now: Date = new Date()): string => (day === zagrebToday(now) ? utcText(now) : utcText(zagrebAt(day, LADDER_HOUR)));
