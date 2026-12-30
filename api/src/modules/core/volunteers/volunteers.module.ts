import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { VolunteersController } from './volunteers.controller';
import { VolunteersService } from './volunteers.service';
import { VolunteersStep } from './volunteers.step';

/**
 * Volunteers (task 83; PLAN §4.28, Phase 3; Zakon o volonterstvu NN 58/07, 22/13, 84/21; Pravilnik NN 109/2021): the club's actions and
 * who signs up, the age rule (čl. 12, 13), the criminal-record check for work with children (čl. 10; PLAN §4.13's), the written contract
 * when the law asks for one (čl. 26) and its signed scan, the hours entered by the leader and confirmed by the volunteer, the costs paid
 * back through Blagajna (čl. 15: never a reward), the confirmation (čl. 34) and the yearly report's numbers (čl. 33) with the daily
 * step `volunteers` that reminds the secretary from 1 March. The app never sends the report.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [VolunteersController],
    providers: [VolunteersService, VolunteersStep, Logger],
    exports: [VolunteersService],
})
export class CoreVolunteersModule { }
