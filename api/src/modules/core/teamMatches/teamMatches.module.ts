import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { TeamMatchesController } from './teamMatches.controller';
import { TeamMatchesService } from './teamMatches.service';

/**
 * A team's matches (PLAN §4.24; task 79): the feature 'matches' of a club with a team sport (task 69's mechanism). A match is an event
 * of the calendar (kind 'match', task 16) keyed by its occurrence as its RSVP and its sheet; the squad from those who answered
 * "Dolazim" with the medical block (task 20's status), the lineup by sport, the taps of the match as it is played (the app's outbox:
 * no signal needed), the season's numbers. The rules by sport in teamMatchRules.ts (pure; the app imports it too). KEPT APART from the
 * racket clubs' results (../matchResults, ../tournaments).
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [TeamMatchesController],
    providers: [TeamMatchesService, Logger],
    exports: [TeamMatchesService],
})
export class CoreTeamMatchesModule { }
