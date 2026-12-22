/* The hourly run's name, PURE (tournaments.step.ts registers it; tournaments.spec.ts tests it without Nest). */

/** The hourly run: a result nobody answered is confirmed 48 hours after it was entered, and the bracket moves. */
export const TOURNAMENT_CONFIRM_JOB = 'tournament-confirm';
export const TOURNAMENT_CONFIRM_EVERY_SECONDS = 3600;
