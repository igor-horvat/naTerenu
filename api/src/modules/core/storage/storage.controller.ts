import { Response } from 'express';
import { Body, Controller, Logger, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';

import { RequestID, Roles } from '../../../common/decorators';
import { S3SweepService } from './s3Sweep.service';
import { AuditService } from '../audit/audit.service';
import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';

export class SweepDto {
    // 1 deletes. Anything else, or nothing, is a dry run that only reports.
    @IsOptional()
    @Type(() => Number)
    @IsIn([0, 1], { message: '41860' })
    Apply?: number;
}

@ApiTags('storage')
@Controller('storage')
export class StorageController {

    constructor(private readonly sweep: S3SweepService, private readonly audit: AuditService) { }
    private readonly logger = new Logger('StorageController');

    /**
     * The S3 orphan sweep, by hand. A DRY RUN unless `Apply: 1`: it lists what would
     * be deleted and deletes nothing. Works whether or not S3_SWEEP_ENABLED is set.
     */
    @Post('/admin/sweep')
    @Roles('admin')
    // Deleting wants the password (S3 has no trash); the dry run does not.
    @RequireReauth({ action: 'storage.sweep.apply', targetType: 'system', when: (b) => Number(b.Apply) === 1 })
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The sweep report: scanned, referenced, orphans (first 200), deleted, refused.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async runSweep(@RequestID() requestID: string, @Body() body: SweepDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: `|router POST storage/admin/sweep apply=${Number(body.Apply ?? 0)}` });
        const apply = Number(body.Apply ?? 0) === 1;
        // Audited (13.10): an applied sweep DELETES files. The report itself stays out of
        // the row (it lists keys); the counts go in.
        const report = await this.audit.runAudited(requestID,
            { actorUserID: Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0), action: apply ? 'storage.sweep.apply' : 'storage.sweep.dry_run', targetType: 'system', targetID: 0 },
            () => this.sweep.run(requestID, apply),
            (r) => {
                const c = r as unknown as Record<string, unknown>;
                const n = (k: string): unknown => (Array.isArray(c[k]) ? (c[k] as unknown[]).length : c[k]);
                return { summary: `${apply ? 'Applied' : 'Dry-ran'} the S3 orphan sweep`, details: { scanned: n('scanned'), orphans: n('orphans'), deleted: n('deleted'), refused: n('refused') } };
            });
        res.json(report);
    }
}
