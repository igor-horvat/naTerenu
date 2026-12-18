import { Logger, Module } from '@nestjs/common';

import { ObligationsController } from './obligations.controller';
import { ObligationsService } from './obligations.service';
import { ObligationsStep } from './obligations.step';

/**
 * THE OBLIGATIONS LIST (PLAN §4.16, §5.10, §5.11; task 25): what the law still wants from a club -- from its data (medical
 * certificates, the coach register, criminal-record checks and a conviction's steps, the members list's data, the bank statement)
 * and from the calendar of the law (the annual report, the volunteers' report, the assembly's minutes, the Registar udruga and the
 * RNO after a change, the AED duty) -- raised by the daily step `obligations` (ObligationsFill, idempotent) and decided by the
 * board. The rules are obligationRules.ts, the twins of mysql/proc/Obligations/. ObligationsService.today feeds Danas / Pregled
 * (home/).
 */
@Module({
    controllers: [ObligationsController],
    providers: [ObligationsService, ObligationsStep, Logger],
    exports: [ObligationsService],
})
export class CoreObligationsModule { }
