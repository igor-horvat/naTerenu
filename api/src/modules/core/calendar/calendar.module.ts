import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CalendarController } from './calendar.controller';
import { CalendarService } from './calendar.service';
import { EventNoticesService } from './eventNotices.service';
import { RsvpRemindersStep } from './rsvpReminders.step';

/**
 * The calendar and RSVP (PLAN §4.7, §5.6, §5.11; task 16), on weAndMe's calendar (docs/reference/) hung on the club and
 * its groups: events and weekly series in Zagreb's wall-clock time (EventOccurrencesFill: the one place a series becomes
 * occurrences), one occurrence or "this and the following" changed, cancel with one tap, the clash warning, "Dolazim /
 * Ne dolazim" per member by the member, a guardian, a helper or the coach, the parents' Raspored, the coach's Danas, the
 * console's month; the notices (EventNoticesService) and the hourly RSVP reminders (RsvpRemindersStep -> the queue).
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [CalendarController],
    providers: [CalendarService, EventNoticesService, RsvpRemindersStep, Logger],
    exports: [CalendarService],
})
export class CoreCalendarModule { }
