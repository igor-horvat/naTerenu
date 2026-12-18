import { Logger, Module } from '@nestjs/common';

import { DecisionsController } from './decisions.controller';
import { GlasNotifyService } from './glasNotify.service';
import { GlasService } from './glas.service';
import { PollsController } from './polls.controller';

/**
 * Glas kluba, first step (PLAN §4.15, §5.10; task 24): POLLS to an audience -- always advisory ("Anketa: savjetodavno, nije odluka
 * kluba"), one answer per account, named or anonymous (an anonymous poll stores no link from an account to its choice) -- and THE
 * REGISTER OF DECISIONS, numbered per year with no gaps from a locked counter and never edited (a correction or a repeal is a new
 * decision naming the old one); scans under decisions/<ClubID>/. The rules are pollRules.ts and decisionRules.ts, the twins of
 * mysql/proc/Glas/. Binding votes are Phase 3 (not here).
 */
@Module({
    controllers: [PollsController, DecisionsController],
    providers: [GlasService, GlasNotifyService, Logger],
})
export class CoreGlasModule { }
