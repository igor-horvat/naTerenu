import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { StatementsController } from './statements.controller';
import { StatementsService } from './statements.service';

/**
 * Bank statements, matching, payments and cash (PLAN §4.5, §5.5, §5.12; task 14): the camt.053 reader (camt053.ts over the
 * safe XML event reader xmlEvents.ts), the bank CSV / Excel reader with a remembered mapping (statementCsv.ts), our HR01
 * reference found wherever it is typed and the lines' keys (statementRules.ts), matching as one proc per line
 * (BankLineMatch), the payments with their allocations and the member's credit (PaymentMake, MemberCreditApply), undo,
 * and cash with the numbered confirmation PDF (paymentConfirmation.ts) mailed to the payers. Task 22 fills the treasury's
 * hook (TreasuryPaymentHook) and makes the entries of "not a fee" and outgoing lines.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [StatementsController],
    providers: [StatementsService, Logger],
    exports: [StatementsService],
})
export class CoreStatementsModule { }
