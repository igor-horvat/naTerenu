import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { LadderController } from './ladder.controller';
import { LadderService } from './ladder.service';
import { LadderStep } from './ladder.step';

/**
 * The ladder and challenges (PLAN §4.20; task 73): the feature 'ladder' of a club with a racket sport (task 69's mechanism); a court
 * from a challenge is task 70's booking. The rules in ladderRules.ts and the result's form in ../matchResults/matchResultRules.ts
 * (kept apart: task 74's tournaments read it), both pure, the procs' twins (the app imports them too). The deadlines run by
 * themselves: the daily step `ladder` and the hourly 48 hours (ladder.step.ts).
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [LadderController],
    providers: [LadderService, LadderStep, Logger],
    exports: [LadderService],
})
export class CoreLadderModule { }
