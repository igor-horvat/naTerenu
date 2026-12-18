import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { JobsService } from '../../../common/jobs/jobs.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { S3Service } from '../../../common/s3/s3.service';
import { ChatService } from './chat.service';
import { CHAT_KEPT_PURGE_STEP, CHAT_ROSTER_JOB, CHAT_ROSTER_STEP } from './chatRules';

/**
 * THE CHAT'S WORK OUTSIDE A REQUEST (task 18), on the one jobs worker (no @Cron):
 *   - minute job `chat-roster-notify`: the roster moved inside another module's call (a member moved, a guardian link made
 *     or ended, a role given -- ChatRosterSync ran there, in the same call, and logged who came and went): each person's
 *     phones hear 'conversations:changed' (their list re-reads; a removed person leaves the conversation's room). Claimed
 *     and stamped by ChatRosterNotifyClaim.
 *   - daily step `chat-roster` (04:30): ChatRosterSync for every club -- birthdays move people (at 16 a player's own account
 *     comes in, at 18 a member's guardians leave the group's conversation).
 *   - daily step `chat-kept-purge` (04:45): RULE 8's end -- the 90-day copies past their day are deleted, with their
 *     pictures unless a report keeps them (ChatKeptPurge); the files are deleted here.
 */
@Injectable()
export class ChatJobsWorker implements OnModuleInit {
    private readonly logger = new Logger('ChatJobsWorker');
    private running = false;

    constructor(
        private readonly chat: ChatService,
        private readonly jobs: JobsService,
        private readonly realtime: RealtimeGateway,
        private readonly s3: S3Service,
    ) { }

    onModuleInit(): void {
        this.jobs.registerMinute({
            name: CHAT_ROSTER_JOB,
            label: 'Poruke: obavijest telefonima o promjenama članstva u razgovorima',
            run: ({ requestID }) => this.notifyRoster(requestID),
        });
        this.jobs.register({
            name: CHAT_ROSTER_STEP,
            hour: 4,
            label: 'Poruke: članstvo razgovora po popisu (rođendani: 16 i 18 godina)',
            run: async ({ requestID }) => {
                const s = pickRow((await this.chat.rosterSyncAll(requestID))['data'], 'summary') ?? {};
                const out = { clubs: Number(s['Clubs'] ?? 0), added: Number(s['Added'] ?? 0), removed: Number(s['Removed'] ?? 0) };
                this.logger.log({ requestID, message: `|chat roster: ${String(out.clubs)} club(s), ${String(out.added)} in, ${String(out.removed)} out` });
                await this.notifyRoster(requestID);
                return out;
            },
        });
        this.jobs.register({
            name: CHAT_KEPT_PURGE_STEP,
            hour: 4,
            label: 'Poruke: brisanje kopija obrisanih poruka starijih od 90 dana (zaštita djece)',
            run: async ({ requestID }) => {
                const ret = await this.chat.keptPurge(requestID);
                let files = 0;
                for (const f of pickSet(ret['data'], 'files')) {
                    const key = cellText(f['S3Key']);
                    if (key) { await this.s3.deleteByKey(key, requestID); files++; }
                }
                const purged = Number(pickRow(ret['data'], 'summary')?.['Purged'] ?? 0);
                this.logger.log({ requestID, message: `|chat kept copies: ${String(purged)} removed, ${String(files)} file(s)` });
                return { purged, files };
            },
        });
    }

    /** Right after a change, best effort (a route may call it); the minute job does it anyway. */
    kick(): void {
        if (process.env.JEST_WORKER_ID !== undefined) return;
        void this.notifyRoster(`chatroster-${String(Date.now())}`).catch(() => undefined);
    }

    async notifyRoster(requestID: string): Promise<{ told: number }> {
        if (this.running) return { told: 0 };
        this.running = true;
        try {
            const changes = pickSet((await this.chat.rosterNotifyClaim(requestID, 1000))['data'], 'changes');
            for (const c of changes) {
                try {
                    this.realtime.conversationsChanged(Number(c['UserID']), { ConversationID: Number(c['ConversationID']), Change: cellText(c['Change']) });
                } catch { /* best effort */ }
            }
            return { told: changes.length };
        } finally {
            this.running = false;
        }
    }
}
