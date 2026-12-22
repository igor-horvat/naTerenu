import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CoreSlipsModule } from '../slips/slips.module';
import { LessonsController } from './lessons.controller';
import { LessonsService } from './lessons.service';

/**
 * Private lessons with a coach (PLAN §4.19; task 72): the feature 'lessons' of a club with a racket sport (task 69's mechanism), on
 * the courts of task 70 (a slot on a court holds it) and with the money on the member's account of task 71 (a lesson, a pack, a
 * no-show: charges with their slips, CoreSlipsModule). The rules in lessonRules.ts (pure, the procs' twin; the app imports it too).
 */
@Module({
    imports: [CoreClubsModule, CoreSlipsModule],
    controllers: [LessonsController],
    providers: [LessonsService, Logger],
    exports: [LessonsService],
})
export class CoreLessonsModule { }
