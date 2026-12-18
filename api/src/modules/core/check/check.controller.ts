import { Response } from 'express';
import { Logger, Res, Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse, ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';

import { Public, RequestID } from '../../../common/decorators';
import { UserService } from '../user/user.service';
import { announcedVersion, resolveVersionGate, toAppConfigMap } from '../../../common/misc/appVersion';
import { RuntimeFlagsService } from '../../../common/runtime/runtimeFlags.service';
import { DatabaseService } from '../../../common/database';
import { JobsService } from '../../../common/jobs/jobs.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';

/**
 * THE DAILY STEPS as the health check sees them (task 27): `ok` while a step finished in the last DAILY_LATE_SECONDS (or the
 * process has not been up that long: a fresh start waits for its first 03:00 step), `late` when nothing finished for longer,
 * `failing` when a step's latest run of today or yesterday failed with no later day done, `unknown` while the database does
 * not answer or the steps' record cannot be read. A step that fails is retried after 30 minutes by the worker; a failing state that stays is what the uptime
 * check mails about (bin/uptimeCheck.sh).
 */
export type DailyState = 'ok' | 'late' | 'failing' | 'unknown';
/** A day and two hours: every day has at least one step (s3-sweep 03:00, chat-roster 04:00, charge-run 05:00 ...). */
export const DAILY_LATE_SECONDS = 26 * 3600;

export const dailyStateOf = (db: boolean, lastAgeSeconds: number | null, failing: number, upSeconds: number): DailyState => {
    if (!db) return 'unknown';
    if (failing > 0) return 'failing';
    if (lastAgeSeconds !== null && lastAgeSeconds <= DAILY_LATE_SECONDS) return 'ok';
    return upSeconds <= DAILY_LATE_SECONDS ? 'ok' : 'late';
};

/** What GET /check/health answers: 200 only when the database answers, the jobs worker ticks and the daily steps are not late or failing. */
export interface HealthAnswer { ok: boolean; db: 'ok' | 'down'; jobs: 'ok' | 'off' | 'stalled'; daily: DailyState }

export const healthOf = (db: boolean, jobs: 'ok' | 'off' | 'stalled', daily: DailyState = 'ok'): HealthAnswer => ({
    ok: db && jobs === 'ok' && daily === 'ok', db: db ? 'ok' : 'down', jobs, daily,
});

/** What GET /check answers (always 200: the API is there): the health, and the latest finished daily step. */
export interface CheckAnswer extends HealthAnswer {
    api: 'ok';
    lastDailyStep: { step: string; day: string; finishedAt: string; ageSeconds: number } | null;
    failingSteps: string[];
}

@ApiTags('check')
@Controller('check')
export class CheckController {

    constructor(
        private userService: UserService,
        private flags: RuntimeFlagsService,
        private db: DatabaseService,
        private jobs: JobsService,
    ) {}
    private readonly logger = new Logger(CheckController.name);

    /**
     * The API is reachable (always 200) and how it is (task 27): `db` answers a `SELECT 1`, `jobs` (the worker's heartbeat),
     * `daily` (dailyStateOf) with the LATEST FINISHED DAILY STEP (`lastDailyStep`: its name, its day, when it finished as a
     * UTC instant and how long ago) and the steps failing now. No version, no counts, no person, no club.
     */
    @Get()
    @Public()
    @ApiOkResponse({ description: '{ api: "ok", ok, db: "ok" | "down", jobs: "ok" | "off" | "stalled", daily: "ok" | "late" | "failing" | "unknown", lastDailyStep: { step, day, finishedAt, ageSeconds } | null, failingSteps: [] }' })
    public async ping(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        const answer = await this.look(requestID);
        res.set('Cache-Control', 'no-store').json(answer);
    }

    /**
     * THE UPTIME CHECK'S ADDRESS (docs/RUNBOOK-environments.md §7, bin/uptimeCheck.sh): 200 `{ ok: true, db: 'ok',
     * jobs: 'ok', daily: 'ok' }` only when the database answers a `SELECT 1` within 1.5 s, the jobs worker started a tick in
     * the last 5 minutes (the reminder queue and the daily steps run there) and the daily steps are neither late nor failing;
     * else 503 with which part failed. Nothing else is said. Not access-logged while it is 200 (the checkers ask every few seconds).
     */
    @Get('/health')
    @Public()
    @ApiOkResponse({ description: '{ ok: true, db: "ok", jobs: "ok", daily: "ok" }' })
    @ApiServiceUnavailableResponse({ description: '{ ok: false, db: "ok" | "down", jobs: "ok" | "off" | "stalled", daily: "ok" | "late" | "failing" | "unknown" }' })
    public async health(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        const { ok, db, jobs, daily } = await this.look(requestID);
        res.status(ok ? 200 : 503).set('Cache-Control', 'no-store').json({ ok, db, jobs, daily });
    }

    /** One look for both routes: the database (a ping), the worker, the daily steps (JobRunsHealthGet). Never throws. */
    private async look(requestID: string): Promise<CheckAnswer> {
        const db = await this.db.ping();
        const jobs = this.jobs.heartbeat();
        let last: CheckAnswer['lastDailyStep'] = null;
        let failing: string[] = [];
        // The database answered but the steps' record could not be read (a procedure missing after a deploy that skipped
        // saveProceduresInDB.sh, say): the database is not "down", the daily steps are "unknown" -- still a 503.
        let known = db;
        if (db) {
            try {
                const sets = (await this.db.procedureExecute(requestID, 'CALL JobRunsHealthGet()', []))['data'];
                const row = pickRow(sets, 'last');
                if (row) {
                    last = { step: cellText(row.JobKey), day: cellText(row.RunDate), finishedAt: cellText(row.FinishedAtUtc), ageSeconds: Number(row.AgeSeconds) };
                }
                failing = [...new Set(pickSet(sets, 'failing').map((r) => cellText(r.JobKey)))];
            } catch {
                known = false;
            }
        }
        const daily = dailyStateOf(known, last ? last.ageSeconds : null, failing.length, Math.floor(process.uptime()));
        return { api: 'ok', ...healthOf(db, jobs, daily), lastDailyStep: last, failingSteps: failing };
    }

    @Get('/token')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Successfully checked token', type: Boolean })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    public token(@RequestID() requestID: string, @Res() res: Response): void {
        this.logger.log({ requestID, message: '|router GET check/token' });

        const returnData = true;

        res.json(returnData);
    }

    /**
     * Public version-check endpoint. The client passes its current marketing version
     * via ?v=<version> and which app it is via ?app=<app|srv|find|web>, and we report
     * whether that version is >= the minimum configured for THAT app.
     *
     * Response:
     *   { ok: boolean, minVersion: string, expireWarning: boolean, expireDate: string | null,
     *     app: string | null, latestVersion: string | null,
     *     maintenance: { enabled, message }, storeUrl: { ios: string | null, android: string | null } }
     *
     * ok=false ⇒ client must update before they can use the app.
     * expireWarning=true ⇒ the app's min_required_version_expire is within 30 days,
     *                      so the client should hint to the user that an update will be required soon.
     * app=null ⇒ no per-app row matched, the global min_required_version answered.
     * expireDate ⇒ that expire row as a calendar day, 'YYYY-MM-DD', whatever the distance,
     *              or null (busLine 2026-10-26). A DAY, not an instant: the app counts its
     *              own local days to it and puts a deadline on Home's update card.
     * latestVersion ⇒ the version announced for THIS app (`app_version_<app>`), or null
     *                 when none is, ?app is absent, or `announce_from_<app>` is still in
     *                 the future (busLine 2026-10-14 / 10-22, see announcedVersion).
     *                 Refuses nothing: the app shows "New version available" on Home
     *                 while it is below it. An older build ignores the field.
     *
     * Omitting ?app keeps the old behaviour (global row), so released builds that do
     * not send it still get a sensible answer.
     */
    @Get('/version')
    @Public()
    @ApiOkResponse({ description: 'Minimum-version check: ok, minVersion, expireWarning, expireDate (the floor\'s expire date as a calendar day YYYY-MM-DD, or null), app, latestVersion (the version announced for this app, or null), maintenance, storeUrl' })
    public async checkVersion(
        @RequestID() requestID: string,
        @Query('v') clientVersion: string,
        @Query('app') appName: string,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: `|router GET check/version v=${clientVersion} app=${appName ?? '-'}` });
        const configData = await this.userService.appConfigGet(requestID);
        const appConfig = toAppConfigMap(configData['data'][0] as { ConfigKey: string; ConfigValue: string }[]);
        const gate = resolveVersionGate(appConfig, clientVersion, appName);

        // `maintenance` rides here (DB 23): this route stays open during a window, so it
        // is how an app learns the operator's message instead of a bare 503.
        const maintenance = await this.flags.maintenance(requestID);
        // Where "Update required" sends people (DB 25). From the server, because an
        // installed app cannot learn a new link any other way: the App Store id does not
        // exist until the listing does. Empty = the app's own fallback. One listing per
        // store: Na Terenu.
        const storeUrl = gate.appName === 'naterenu'
            ? {
                ios: appConfig[`store_url_ios_${gate.appName}`] || null,
                android: appConfig[`store_url_android_${gate.appName}`] || null,
            }
            : { ios: null, android: null };
        res.json({
            ok: gate.ok,
            minVersion: gate.minVersion,
            expireWarning: gate.expireWarning,
            expireDate: gate.expireDate,
            app: gate.appName,
            latestVersion: announcedVersion(appConfig, appName),
            maintenance,
            storeUrl,
        });
    }

}
