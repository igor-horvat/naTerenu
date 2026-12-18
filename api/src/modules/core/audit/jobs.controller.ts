import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Matches } from 'class-validator';

import { RequestID, Roles } from '../../../common/decorators';
import { JobsService } from '../../../common/jobs/jobs.service';
import { asOfDay, zagrebToday } from '../../../common/jobs/zagrebDay';
import { AuditService } from './audit.service';

/** "Run now" of one job: a daily step or a minute job. */
export class JobRunDto {
    @IsString({ message: '43201' })
    @Matches(/^[a-z0-9][a-z0-9.-]{0,39}$/, { message: '43201' })
    Step!: string;

    /** A daily step only: another day than today (YYYY-MM-DD), the code profile only (118602). */
    @IsOptional()
    @IsString({ message: '43202' })
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '43202' })
    AsOf?: string;
}

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * The console's jobs page (ported from iZgrada's daily job): every job of the jobs worker (common/jobs/) -- the minute
 * jobs with their lock and last run, the daily steps with their last runs and the next one; "run now" runs one now,
 * forced and audited (jobs.run) -- every job is idempotent, so it does nothing twice. Staff only (the decorator, and
 * AdminJobRunsGet / the audit check again).
 *   GET  /admin/jobs        { today, timer, runBy, asOfAllowed, steps [...], minuteJobs [{ name, label, lock }] }
 *   POST /admin/jobs/run    { Step, AsOf? } -> { Step, Day, Claimed, Reason, Status, Summary, Error }
 */
@ApiTags('admin')
@Controller('admin')
export class JobsController {
    private readonly logger = new Logger(JobsController.name);

    constructor(private readonly jobs: JobsService, private readonly audit: AuditService) { }

    @Get('/jobs')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The jobs worker: { today (Zagreb), timer (on here), runBy (this process), asOfAllowed (code profile), steps [{ name, group, label, hour, nextRunAt, due, runs [...] }], minuteJobs [{ name, label, lock }] }' })
    async status(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/jobs' });
        res.json(await this.jobs.status(requestID, uid(res)));
    }

    @Post('/jobs/run')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Step, Day, Claimed 1|0, Reason, Status done|failed|null, Summary, Error } -- the job now, forced (a day already done runs again; every job is idempotent).' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115203 from the audit), no such job (118601), AsOf outside the code profile (118602), the job is running (118603), a bad name (43201) or day (43202).' })
    async run(@RequestID() requestID: string, @Body() body: JobRunDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: `|router POST admin/jobs/run ${body.Step} => validationOK` });
        const today = zagrebToday();
        const asOf = body.AsOf === undefined ? null : asOfDay(body.AsOf);
        if (body.AsOf !== undefined && !asOf) throw new HttpException('43202', HttpStatus.NOT_ACCEPTABLE);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: uid(res), action: 'jobs.run', targetType: 'system', targetID: 0 },
            async () => {
                if (this.jobs.hasMinute(body.Step)) {
                    const m = await this.jobs.runMinuteNow(requestID, body.Step);
                    if (!m.claimed) throw new HttpException('118603', HttpStatus.NOT_ACCEPTABLE);
                    return { step: m.job, day: today, claimed: m.claimed, reason: '', status: m.status, summary: m.summary, error: m.error };
                }
                if (!this.jobs.has(body.Step)) throw new HttpException('118601', HttpStatus.NOT_ACCEPTABLE);
                if (asOf && asOf !== today && !this.jobs.isCodeProfile()) throw new HttpException('118602', HttpStatus.NOT_ACCEPTABLE);
                const r = await this.jobs.runNow(requestID, body.Step, asOf ?? today);
                if (!r.claimed && r.reason === 'running') throw new HttpException('118603', HttpStatus.NOT_ACCEPTABLE);
                return r;
            },
            (r) => ({ summary: `Ran the job ${r.step} as of ${r.day}: ${r.status ?? r.reason}`, details: { step: r.step, day: r.day, status: r.status, reason: r.reason } }));
        res.json({ Step: out.step, Day: out.day, Claimed: out.claimed ? 1 : 0, Reason: out.reason, Status: out.status, Summary: out.summary, Error: out.error ?? null });
    }
}
