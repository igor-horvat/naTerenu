import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';

import configEnv from '../../../configs/configEnv';
import { JobsService } from '../../../common/jobs/jobs.service';
import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { S3Service } from '../../../common/s3/s3.service';
import {
    keyFromReference, planSweep, refuseReason, SWEPT_PREFIXES, type BucketObject, type Reference,
} from './s3Sweep';

export interface SweepReport {
    dryRun: boolean;
    s3Enabled: boolean;
    scanned: number;
    referenced: number;
    /** Unreferenced but younger than the grace period, so left alone this time. */
    tooYoung: number;
    orphanCount: number;
    orphanBytes: number;
    /** The first 200, for a person to look at. */
    orphans: Array<{ key: string; size: number; lastModified: string }>;
    deleted: number;
    /** Set when deleting was refused (refuseReason) or the listing failed. */
    refused: string | null;
}

/**
 * The S3 orphan sweep (ported from weAndMe).
 *
 * Deletes objects under naTerenu's own prefixes that no row points at any more — the old
 * avatar after somebody picks a new one (nothing deletes it at the time), a photo whose
 * note was emptied from the trash, an upload whose save never happened.
 *
 * Built to fail SAFE:
 *   * a dry run unless asked to apply; the daily step (03:00 Zagreb, common/jobs) applies only
 *     when S3_SWEEP_ENABLED is set (worker.s3SweepEnabled);
 *   * matched on the KEY, never the URL;
 *   * only SWEPT_PREFIXES, and nothing younger than 24 hours;
 *   * a listing that fails stops the run — a partial listing is not acted on;
 *   * refuseReason stops a run that would delete most of what it sees, which is what a
 *     broken reference query looks like.
 */
/** The jobs worker's daily step. */
export const S3_SWEEP_STEP = 's3-sweep';

@Injectable()
export class S3SweepService implements OnModuleInit {

    constructor(
        @Inject(DatabaseService) private dbService: DatabaseService,
        private readonly s3: S3Service,
        private readonly jobs: JobsService,
    ) { }
    private readonly logger = new Logger('S3SweepService');
    private running = false;

    /**
     * The daily step (03:00 Zagreb, the jobs worker): it DELETES only when S3_SWEEP_ENABLED is set
     * (worker.s3SweepEnabled); otherwise it is a dry run that lists what it would delete (JobRuns.Summary, the
     * console). A refusal (a failed listing, most of the bucket unreferenced, a sweep already running) is the day's
     * FAILED run: the console shows it, the timer tries again after 30 minutes.
     */
    onModuleInit(): void {
        this.jobs.register({
            name: S3_SWEEP_STEP,
            hour: 3,
            label: 'Čišćenje datoteka koje nijedan zapis ne koristi (S3 / lokalni disk)',
            run: async ({ requestID }) => {
                const apply = configEnv().worker.s3SweepEnabled;
                const report = await this.run(requestID, apply);
                this.logger.log({
                    requestID,
                    message: `|S3 sweep (daily${apply ? '' : ', dry run'}): scanned ${report.scanned}, orphans ${report.orphanCount}, `
                        + `deleted ${report.deleted}${report.refused ? `, REFUSED: ${report.refused}` : ''}`,
                });
                if (report.refused) throw new Error(report.refused);
                return { ...report, orphans: report.orphans.slice(0, 100) };
            },
        });
    }

    public async run(requestID: string, apply: boolean): Promise<SweepReport> {
        const report: SweepReport = {
            dryRun: !apply, s3Enabled: this.s3.isEnabled(), scanned: 0, referenced: 0, tooYoung: 0,
            orphanCount: 0, orphanBytes: 0, orphans: [], deleted: 0, refused: null,
        };
        if (!this.s3.isEnabled()) { return report; }
        if (this.running) { report.refused = 'A sweep is already running.'; return report; }
        this.running = true;
        try {
            // References FIRST: if this fails the run stops before anything is listed.
            const ret = await this.dbService.procedureExecute(requestID, 'CALL S3ReferencedKeysGet()', []);
            const refs = (ret['data'][0] ?? []) as Reference[];
            const base = this.s3.publicBase();
            const keys = new Set<string>();
            for (const r of refs) {
                const k = keyFromReference(r, base);
                if (k) { keys.add(k); }
            }

            let objects: BucketObject[] = [];
            try {
                for (const prefix of SWEPT_PREFIXES) {
                    objects = objects.concat(await this.s3.listObjects(prefix));
                }
            } catch (err) {
                report.refused = `Listing the bucket failed (${(err as Error).message}); nothing was deleted. `
                    + 'The API user needs s3:ListBucket on the bucket.';
                this.logger.warn({ requestID, message: `|S3 sweep listing failed: ${(err as Error).message}` });
                return report;
            }

            const plan = planSweep(objects, keys, new Date());
            report.scanned = plan.scanned;
            report.referenced = plan.referenced;
            report.tooYoung = plan.tooYoung;
            report.orphanCount = plan.orphans.length;
            report.orphanBytes = plan.orphans.reduce((n, o) => n + o.size, 0);
            report.orphans = plan.orphans.slice(0, 200).map((o) => ({
                key: o.key, size: o.size, lastModified: o.lastModified.toISOString(),
            }));

            if (!apply) { return report; }
            report.refused = refuseReason(plan, keys.size);
            if (report.refused) {
                this.logger.warn({ requestID, message: `|S3 sweep refused: ${report.refused}` });
                return report;
            }
            for (const o of plan.orphans) {
                // deleteByKey never throws; a failed delete is simply tried again next run.
                await this.s3.deleteByKey(o.key, requestID);
                report.deleted += 1;
            }
            this.logger.log({ requestID, message: `|S3 sweep deleted ${report.deleted} orphan(s), ${report.orphanBytes} bytes` });
            return report;
        } finally {
            this.running = false;
        }
    }
}
