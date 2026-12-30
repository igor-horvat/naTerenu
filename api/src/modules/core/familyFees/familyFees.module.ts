import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CoreSlipsModule } from '../slips/slips.module';
import { FamilyFeesController } from './familyFees.controller';
import { FamilyFeesService } from './familyFees.service';

/**
 * One payment for several children, instalments and credits (task 77; PLAN §4.22): the family slip (one amount, one reference,
 * one HUB-3A barcode over several children's charges), the family line's split and cash for a family (PaymentGroupMake: one
 * payment per child, one confirmation), instalments (a charge split into parts that add up to the cent; the payer's request),
 * the credit (a charge cancelled into it, paid back by cash or bank, moved to a brother or sister with the payer's consent).
 * REGISTERED BEFORE CoreFeesModule (core.module.ts): `/fees/mine/family-slips` must not be read as `/fees/mine/:MemberID`.
 */
@Module({
    imports: [CoreClubsModule, CoreSlipsModule],
    controllers: [FamilyFeesController],
    providers: [FamilyFeesService, Logger],
    exports: [FamilyFeesService],
})
export class CoreFamilyFeesModule { }
