import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { TreasuryController } from './treasury.controller';
import { TreasuryService } from './treasury.service';

/**
 * The treasury (Blagajna; PLAN §4.14 steps 1-5 and 7, §5.9; task 22): the accounts and their opening balances, the entries with
 * their types (treasuryRules.ts = the procs' twins), the cash documents' numbers and PDF (cashDocument.ts), storno, month
 * closing, the attachments, the accountant's CSV / Excel / ZIP (treasuryExport.ts). The entries of payments and statement lines
 * are made by the procs themselves (TreasuryPaymentHook, TreasuryLineEntryMake), in the same transaction as the payment / line.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [TreasuryController],
    providers: [TreasuryService, Logger],
    exports: [TreasuryService],
})
export class CoreTreasuryModule { }
