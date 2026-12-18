import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CoreSlipsModule } from '../slips/slips.module';
import { ChargeRunWorker } from './chargeRun.worker';
import { FeesController } from './fees.controller';
import { FeesService } from './fees.service';

/**
 * Fee plans and charges (PLAN §4.3, §4.4 step 1, §5.5; task 12): plans with income types, a member's discounts and
 * exemptions, the charge run (draft -> issued; the daily job's step), charges with HR01 references (feeReference.ts and
 * the proc FeeReference: the same algorithm), opening balances, cancel and write-off, and the member card on the view
 * MemberLedger. Task 13's slips are made by the issuing procs (SlipsMakeForCharge) and mailed by CoreSlipsModule's
 * worker, kicked from here; task 14 the payments (it extends MemberLedger), task 15 the reminders.
 */
@Module({
    imports: [CoreClubsModule, CoreSlipsModule],
    controllers: [FeesController],
    providers: [FeesService, ChargeRunWorker, Logger],
    exports: [FeesService],
})
export class CoreFeesModule { }
