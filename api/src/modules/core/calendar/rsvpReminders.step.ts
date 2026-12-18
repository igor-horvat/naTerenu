import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { pickRow } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { RSVP_REMINDERS_EVERY_SECONDS, RSVP_REMINDERS_JOB } from './calendarRules';
import { CalendarService } from './calendar.service';

export { RSVP_REMINDERS_JOB };

/**
 * THE RSVP REMINDERS, AN HOURLY STEP OF THE JOBS WORKER (PLAN §4.7 step 2, §5.11; task 16): a jobs-worker job with a
 * one-hour interval (`everySeconds`, decided in the database by JobLockClaim: once an hour whichever process ticks).
 * EventRsvpRemindersFeed queues, for every occurrence of an ACTIVE club whose reminder time falls in the coming hour
 * (and the past one, to catch up), one reminder per adult who has members on its list without an answer -- 48 hours
 * before the start and in the deadline's last hour (calendarRules.ts rsvpReminderTimes) -- as ReminderQueue rows of
 * kind 'rsvp' at their time. THE MINUTE JOB `reminders` SENDS THEM (a push, or a mail for an adult without the app) and
 * re-checks each at fire time (answered by now, cancelled, moved: withdrawn). Idempotent: once per (occurrence, step,
 * adult). The console's "run now" (POST /admin/jobs/run { Step: 'rsvp-reminders' }) runs it at once.
 */
@Injectable()
export class RsvpRemindersStep implements OnModuleInit {
    private readonly logger = new Logger('RsvpRemindersStep');

    constructor(
        private readonly calendar: CalendarService,
        private readonly jobs: JobsService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: RSVP_REMINDERS_JOB,
            label: 'Podsjetnici "Dolazim / Ne dolazim" onima koji nisu odgovorili (svaki sat: 48 h prije i pred rok)',
            everySeconds: RSVP_REMINDERS_EVERY_SECONDS,
            run: ({ requestID }) => this.run(requestID, null),
        });
    }

    /** One run as of an instant (UTC 'YYYY-MM-DD HH:MM:SS'; null = now). */
    async run(requestID: string, nowUtc: string | null): Promise<{ occurrences: number; reminders: number; push: number; email: number }> {
        const s = pickRow((await this.calendar.feed(requestID, nowUtc))['data'], 'summary') ?? {};
        const out = { occurrences: Number(s['Occurrences'] ?? 0), reminders: Number(s['Reminders'] ?? 0), push: Number(s['Push'] ?? 0), email: Number(s['Email'] ?? 0) };
        if (out.reminders > 0) {
            this.logger.log({ requestID, message: `|rsvp reminders: ${String(out.reminders)} queued (${String(out.push)} push, ${String(out.email)} e-mail) for ${String(out.occurrences)} occurrence(s)` });
        }
        return out;
    }
}
