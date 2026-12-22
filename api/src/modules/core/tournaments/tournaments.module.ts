import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CoreCourtsModule } from '../courts/courts.module';
import { CoreSlipsModule } from '../slips/slips.module';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';
import { TournamentsStep } from './tournaments.step';

/**
 * Club tournaments (PLAN §4.21; task 74): the feature 'tournaments' of a club with a racket sport (task 69's mechanism). A match on a
 * court is task 70's block (and its bookings are cancelled through CoreCourtsModule's BookingCancel on the board's yes); the entry fee
 * is a charge on the member's account (its slip: CoreSlipsModule); the result is task 73's form (../matchResults). The draw, the
 * groups' tables and the knockout after the groups in tournamentRules.ts (pure; the app imports it too). The 48 hours run by
 * themselves (tournaments.step.ts, hourly).
 */
@Module({
    imports: [CoreClubsModule, CoreCourtsModule, CoreSlipsModule],
    controllers: [TournamentsController],
    providers: [TournamentsService, TournamentsStep, Logger],
    exports: [TournamentsService],
})
export class CoreTournamentsModule { }
