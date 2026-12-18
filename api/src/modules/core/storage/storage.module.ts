import { Logger, Module } from '@nestjs/common';

import { StorageController } from './storage.controller';
import { S3SweepService } from './s3Sweep.service';

// S3Service and DatabaseService come from @Global() modules. The attachments service
// for notes and inventory (devel-PLAN 9A.2 decision 5) belongs here too when it comes.
@Module({
    controllers: [StorageController],
    providers: [S3SweepService, Logger],
    exports: [S3SweepService],
})
export class CoreStorageModule { }
