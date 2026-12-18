import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { PdfService } from '../../../common/pdf/pdf.service';
import { S3Service } from '../../../common/s3/s3.service';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubExitService } from './clubExit.service';
import { CLUB_EXPORTS_JOB, EXPORT_KEEP_DAYS } from './clubExitRules';
import { type ExportJob, buildClubExport, exportErrorCode } from './clubExportBuilder';

/** At most this many exports per run (one at a time): a run never holds the worker for long. */
const PER_RUN = 3;

/**
 * THE CLUB EXPORT'S JOB (task 26; "built as a job of the API's worker, with a download link sent as an alert"): the minute job
 * `club-exports` of the ONE jobs worker (common/jobs: locked in the database, never inside a request) -- first the sweep (an export
 * past its days loses its file), then the queue: ClubExportClaim (one at a time) -> buildClubExport -> ClubExportDone (ready; the
 * alert `club_export_ready` to the requester, out on the socket and as a push) or ClubExportFail (again next minute, or failed with
 * `club_export_failed`). A request kicks it at once (the console does not wait for the next minute; JOBS=0 runs still build).
 */
@Injectable()
export class ClubExportWorker implements OnModuleInit {
    private readonly logger = new Logger('ClubExportWorker');
    private running = false;

    constructor(
        private readonly svc: ClubExitService,
        private readonly jobs: JobsService,
        private readonly s3: S3Service,
        private readonly pdfs: PdfService,
        private readonly crypto: FieldCryptoService,
        private readonly notify: ClubsNotifyService,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: CLUB_EXPORTS_JOB,
            label: 'Izvoz podataka kluba (ZIP): izrada u pozadini i brisanje isteklih kopija',
            run: ({ requestID }) => this.drain(requestID),
        });
    }

    /** Right after a request: best effort, never awaited by the request. */
    kick(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        void this.drain(`clubexports-${String(Date.now())}`).catch((err: unknown) => {
            this.logger.warn({ message: `|club exports: kick failed: ${err instanceof Error ? err.message : String(err)}` });
        });
    }

    async drain(requestID: string): Promise<{ built: number; failed: number; swept: number }> {
        const out = { built: 0, failed: 0, swept: 0 };
        if (this.running) return out;
        this.running = true;
        try {
            const swept = pickSet((await this.svc.sweep(requestID))['data'], 'files');
            for (const f of swept) await this.s3.deleteByKey(cellText(f['FileS3Key']), requestID);
            out.swept = swept.length;
            for (let i = 0; i < PER_RUN; i++) {
                const job = pickRow((await this.svc.claim(requestID))['data'], 'job') as unknown as ExportJob | null;
                if (!job) break;
                if (await this.one(requestID, job)) out.built += 1; else out.failed += 1;
            }
        } finally {
            this.running = false;
        }
        return out;
    }

    private async one(requestID: string, job: ExportJob): Promise<boolean> {
        const id = Number(job.ExportID);
        const started = Date.now();
        try {
            const built = await buildClubExport({ svc: this.svc, s3: this.s3, pdfs: this.pdfs, crypto: this.crypto, logger: this.logger }, requestID, job);
            let ret;
            try {
                ret = await this.svc.done(requestID, id, built.key, built.fileName, built.size, built.contents, EXPORT_KEEP_DAYS);
            } catch (err) {
                // not recorded (claimed again after a restart): the stored file is nobody's
                await this.s3.deleteByKey(built.key, requestID);
                throw err;
            }
            this.logger.log({ requestID, message: `|club export ${String(id)} ready in ${String(Math.round((Date.now() - started) / 1000))} s` });
            this.notify.fanOut(requestID, ret);
            return true;
        } catch (err) {
            const code = exportErrorCode(err);
            this.logger.error({ requestID, message: `|club export ${String(id)} failed: ${String(code)} ${err instanceof Error ? err.message : ''}` });
            try {
                this.notify.fanOut(requestID, await this.svc.fail(requestID, id, code));
            } catch (e) {
                this.logger.warn({ requestID, message: `|club export ${String(id)}: the failure was not recorded: ${e instanceof Error ? e.message : String(e)}` });
            }
            return false;
        }
    }
}
