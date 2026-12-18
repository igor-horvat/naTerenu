import { Controller, Get, Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Public, RequestID } from '../../../common/decorators';
import { apiPackageVersion } from '../../../_globals/globals.controller';
import { HealthService } from './health.service';
import { HealthEntity } from './health.entity';

/**
 * GET /health (task 30, weAndMe's modules/core/health/): public, for monitoring and for "is
 * the server there at all, which version, which schema". Open in maintenance mode too
 * (MaintenanceGuard.ALWAYS_OPEN): a window is exactly when someone asks. Says nothing about
 * users, clubs or secrets. Always 200 while the process answers; `db` says whether the
 * database does. The uptime check's address stays GET /check/health (503 when the database,
 * the jobs worker or the daily steps fail; check.controller.ts).
 */
@ApiTags('health')
@Controller('health')
export class HealthController {

    private readonly config: string;
    /** package.json's version (= APPVERSION.txt), read once at start: a deploy restarts the process. */
    private readonly version: string = apiPackageVersion();

    constructor(
        @Inject(ConfigService) configService: ConfigService,
        private readonly healthService: HealthService,
    ) {
        this.config = configService.get<string>('config') ?? '';
    }
    private readonly logger = new Logger(HealthController.name);

    /** 200 whenever the process answers; `db` says whether the database does too. */
    @Get()
    @Public()
    @ApiOkResponse({ description: 'The API answers; db = the database too (CALL VersionDBGet() within 3 s), schema = VersionDB', type: HealthEntity })
    public async health(@RequestID() requestID: string): Promise<HealthEntity> {
        this.logger.log({ requestID, message: '|router GET health' });
        const db = await this.healthService.database(requestID);
        return {
            ok: true,
            config: this.config,
            version: this.version,
            db: db.ok,
            schema: db.schema,
            time: new Date().toISOString(),
        };
    }
}
