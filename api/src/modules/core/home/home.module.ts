import { Logger, Module } from '@nestjs/common';

import { HomeController } from './home.controller';
import { HomeService } from './home.service';

/**
 * Home ("Moje" mode's Početna), the child's page and Danas / Pregled (PLAN §2.3, §2.5, §4.16; task 25): one call each, composed
 * from the existing procs with their own access checks (home.service.ts lists them); homeRules.ts shapes the answers.
 */
@Module({
    controllers: [HomeController],
    providers: [HomeService, Logger],
})
export class CoreHomeModule { }
