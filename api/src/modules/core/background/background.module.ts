import { Logger, Module } from '@nestjs/common';

import { CoreChatModule } from '../chat/chat.module';
import { CoreClubsModule } from '../clubs/clubs.module';
import { BackgroundController } from './background.controller';
import { BackgroundService } from './background.service';
import { BackgroundStep } from './background.step';
import { CoachesController } from './coaches.controller';

/**
 * The coach register and criminal-record certificates (PLAN §4.12, §4.13, §5.8; task 21): coach profiles and the four
 * warnings (CoachesController), the posebna uvjerenja -- dates and "clear" only --, the child-work ban that takes a person out
 * of every group with minors and its conversations in the same call, the three dated steps, the president's list, a
 * person's own record and who looked (BackgroundController), and the daily step `background` (BackgroundStep). The
 * sensitive-data log is WRITTEN BY THE PROCS (task 20's rule).
 */
@Module({
    imports: [CoreClubsModule, CoreChatModule],
    controllers: [CoachesController, BackgroundController],
    providers: [BackgroundService, BackgroundStep, Logger],
    exports: [BackgroundService],
})
export class CoreBackgroundModule { }
