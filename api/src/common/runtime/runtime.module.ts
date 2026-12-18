import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { RuntimeFlagsService } from './runtimeFlags.service';
import { MaintenanceGuard } from './maintenance.guard';

/**
 * Imported BEFORE AuthModule in app.module.ts, and the order matters: global guards run
 * in registration order, so MaintenanceGuard comes first — refusing traffic during a
 * maintenance window must not need a valid token.
 */
@Global()
@Module({
    providers: [
        RuntimeFlagsService,
        { provide: APP_GUARD, useClass: MaintenanceGuard },
    ],
    exports: [RuntimeFlagsService],
})
export default class RuntimeModule { }
