import { Logger, Module } from '@nestjs/common';

import { RemindersService } from './reminders.service';

/**
 * The reminder queue and its worker (PLAN §5.1; ported from weAndMe without its feeders and its test routes). No
 * controller: the queue is drained by the jobs worker's minute job, and the console sees it on the jobs page.
 */
@Module({
    providers: [RemindersService, Logger],
    exports: [RemindersService],
})
export class CoreRemindersModule { }
