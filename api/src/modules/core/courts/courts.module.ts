import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CoreSlipsModule } from '../slips/slips.module';
import { CourtsController } from './courts.controller';
import { CourtsService } from './courts.service';

/**
 * Courts and the booking calendar (PLAN §4.18; task 70): the features 'courts' and 'booking' of a club with a racket sport
 * (task 69's mechanism). The rules in bookingRules.ts (pure, the procs' twin; the app imports it too). Task 71: the feature
 * 'courtPrices' -- the prices in courtPriceRules.ts, a priced booking a charge on the member's account (its slip: CoreSlipsModule).
 */
@Module({
    imports: [CoreClubsModule, CoreSlipsModule],
    controllers: [CourtsController],
    providers: [CourtsService, Logger],
    exports: [CourtsService],
})
export class CoreCourtsModule { }
