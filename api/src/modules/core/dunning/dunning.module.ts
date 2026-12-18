import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { DunningController } from './dunning.controller';
import { DunningMessageWorker } from './dunningMessage.worker';
import { DunningService } from './dunning.service';
import { DunningStep } from './dunning.step';

/**
 * Reminders and debtors (PLAN §4.6, §5.5, §5.11; task 15): the club's steps (DunningSteps; no row = the plan's
 * defaults), the daily step `dunning` with its stops (DunningRun over DunningCandidatesFill), the minute job
 * `dunning-messages` (one message per payer and child: the alert and push, the mail with the slips and the member card),
 * a member's pause, the debtors by role and their Excel, the preview and the list of what went out.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [DunningController],
    providers: [DunningService, DunningStep, DunningMessageWorker, Logger],
    exports: [DunningService],
})
export class CoreDunningModule { }
