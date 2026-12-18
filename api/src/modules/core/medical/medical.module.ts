import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { MedicalController } from './medical.controller';
import { MedicalService } from './medical.service';
import { MedicalStep } from './medical.step';

/**
 * Medical certificates and the sensitive-data log (PLAN §4.11, §5.8; task 20): intervals per sport, the grace month, an
 * exam recorded by staff or by a guardian ("unio roditelj" until confirmed), the statuses and icons on rosters, RSVP lists
 * and attendance sheets, the reminders and the weekly digest (the daily step `medical`), the list and its Excel; the
 * sensitive-data log WRITTEN BY THE PROCS, read by the president, by each person ("who looked at mine") and as counts by
 * our admin.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [MedicalController],
    providers: [MedicalService, MedicalStep, Logger],
    exports: [MedicalService],
})
export class CoreMedicalModule { }
