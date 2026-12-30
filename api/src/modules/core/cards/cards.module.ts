import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { CardsController } from './cards.controller';
import { CardsService } from './cards.service';

/**
 * The membership card, check-in by its QR code and attendance with no signal (task 78; PLAN §4.23): the card in the app
 * (its code changes every 30 seconds, made on the phone with the card's key), the printed card for a child without a phone
 * (a fixed code; cancelled and printed again), and a coach's check-in list (the keys of the sheet's members, so the phone
 * checks a code with no signal). The marks a scan makes go through attendance's own PUT (Via 'scan').
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [CardsController],
    providers: [CardsService, Logger],
    exports: [CardsService],
})
export class CoreCardsModule { }
