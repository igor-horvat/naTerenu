import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';

import { CoreLoginModule } from './login/login.module';
import { CoreRefreshModule } from './refresh/refresh.module';
import { CoreUserModule } from './user/user.module';
import { CoreDefaultModule } from './default/default.module';
import { CoreCheckModule } from './check/check.module';
import { CoreHealthModule } from './health/health.module';
import { CoreNotificationsModule } from './notifications/notifications.module';
import { CoreStorageModule } from './storage/storage.module';
import { CorePushTokensModule } from './pushTokens/pushTokens.module';
import { CoreAuditModule } from './audit/audit.module';
import { CoreAnnouncementsModule } from './announcements/announcements.module';
import { CoreRemindersModule } from './reminders/reminders.module';
import { CorePersonsModule } from './persons/persons.module';
import { CoreClubsModule } from './clubs/clubs.module';
import { CoreSubscriptionsModule } from './subscriptions/subscriptions.module';
import { CoreMembersModule } from './members/members.module';
import { CoreFamilyFeesModule } from './familyFees/familyFees.module';
import { CoreFeesModule } from './fees/fees.module';
import { CoreSlipsModule } from './slips/slips.module';
import { CoreStatementsModule } from './statements/statements.module';
import { CoreDunningModule } from './dunning/dunning.module';
import { CoreCalendarModule } from './calendar/calendar.module';
import { CoreCourtsModule } from './courts/courts.module';
import { CoreLadderModule } from './ladder/ladder.module';
import { CoreTournamentsModule } from './tournaments/tournaments.module';
import { CoreLessonsModule } from './lessons/lessons.module';
import { CoreAttendanceModule } from './attendance/attendance.module';
import { CoreCardsModule } from './cards/cards.module';
import { CoreTeamMatchesModule } from './teamMatches/teamMatches.module';
import { CoreChatModule } from './chat/chat.module';
import { CoreClubAnnouncementsModule } from './clubAnnouncements/clubAnnouncements.module';
import { CoreMedicalModule } from './medical/medical.module';
import { CoreBackgroundModule } from './background/background.module';
import { CoreTreasuryModule } from './treasury/treasury.module';
import { CoreBooksModule } from './books/books.module';
import { CoreGlasModule } from './glas/glas.module';
import { CoreVotesModule } from './votes/votes.module';
import { CoreVolunteersModule } from './volunteers/volunteers.module';
import { CoreObligationsModule } from './obligations/obligations.module';
import { CoreHomeModule } from './home/home.module';
import { CoreClubExitModule } from './clubExit/clubExit.module';

@Module({
    imports: [
        // The public-link throttle (ported from weAndMe), ONE for the whole API (the module is
        // global): only the controllers that ask for it (@UseGuards(ThrottlerGuard)) are limited,
        // per address -- the invitation routes. In memory: one instance.
        ThrottlerModule.forRoot({
            throttlers: [{ name: 'default', ttl: 60_000, limit: 30 }],
            errorMessage: '117111',
        }),
        CoreAuditModule,
        CoreAnnouncementsModule,
        CoreLoginModule,
        CoreRefreshModule,
        CoreUserModule,
        CoreDefaultModule,
        CoreCheckModule,
        CoreHealthModule,
        CoreNotificationsModule,
        CoreStorageModule,
        CorePushTokensModule,
        CoreRemindersModule,
        CorePersonsModule,
        // task 84: before the clubs' routes (`/clubs/admin/subscriptions` is not a `/clubs/admin/:ClubID`)
        CoreSubscriptionsModule,
        CoreClubsModule,
        CoreMembersModule,
        // task 77: before the fees' routes (`/fees/mine/family-slips` is not a `/fees/mine/:MemberID`)
        CoreFamilyFeesModule,
        CoreFeesModule,
        CoreSlipsModule,
        CoreStatementsModule,
        CoreDunningModule,
        CoreCalendarModule,
        CoreCourtsModule,
        CoreLessonsModule,
        CoreLadderModule,
        CoreTournamentsModule,
        CoreAttendanceModule,
        CoreCardsModule,
        CoreTeamMatchesModule,
        CoreChatModule,
        CoreClubAnnouncementsModule,
        CoreMedicalModule,
        CoreBackgroundModule,
        CoreTreasuryModule,
        CoreBooksModule,
        CoreGlasModule,
        CoreVotesModule,
        CoreVolunteersModule,
        CoreObligationsModule,
        CoreHomeModule,
        CoreClubExitModule,
    ]
})
export class CoreModule { }
