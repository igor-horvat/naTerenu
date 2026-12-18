import { Global, Module } from '@nestjs/common';

import { AuditService } from './audit.service';
import { AdminController } from './admin.controller';
import { AdminPlatformController } from './adminPlatform.controller';
import { JobsController } from './jobs.controller';
import { MailLogPruneWorker } from './mailLogPrune.worker';

// Global: every module with an admin route wraps it in AuditService.runAudited.
@Global()
@Module({
    controllers: [AdminController, AdminPlatformController, JobsController],
    providers: [AuditService, MailLogPruneWorker],
    exports: [AuditService],
})
export class CoreAuditModule { }
