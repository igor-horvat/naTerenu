import { Global, Module } from '@nestjs/common';

import { JobsService } from './jobs.service';

/**
 * The jobs worker (PLAN §5.1, §5.11): every scheduled piece of work of the API registers with JobsService (jobs.service.ts);
 * the console's routes are in modules/core/audit/jobs.controller.ts. Global, like the mail and the push.
 */
@Global()
@Module({
    providers: [JobsService],
    exports: [JobsService],
})
export class JobsModule { }
