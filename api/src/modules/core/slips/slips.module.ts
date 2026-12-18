import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { SlipMailWorker } from './slipMail.worker';
import { SlipsController } from './slips.controller';
import { SlipsPublicController } from './slipsPublic.controller';
import { SlipsService } from './slips.service';

/**
 * HUB-3A slips (PLAN §4.4, §5.5; task 13): the HUB3 payload (hub3.ts) and the PDF417 symbol (common/pdf/pdf417.ts) to
 * HUB's v6 specification, the slip PDF and the batch PDF (slipPdf.ts), the mail with the PDF and the link (the minute job
 * slip-mails: slipMail.worker.ts), "Plati" for who pays, the slip by link with no account (slipsPublic.controller.ts),
 * and the treasurer's "Uplatnice". The slips are MADE by the fee procs when charges are issued (SlipsMakeForCharge); the
 * fees controller kicks the worker (CoreFeesModule imports this module for it).
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [SlipsPublicController, SlipsController],
    providers: [SlipsService, SlipMailWorker, Logger],
    exports: [SlipsService, SlipMailWorker],
})
export class CoreSlipsModule { }
