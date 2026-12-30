import { Injectable, Logger } from '@nestjs/common';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';

/**
 * HOW A VOTE TELLS PEOPLE (task 80), after its proc has COMMITTED -- best effort (a missed socket event or push never turns a called
 * vote into an error; the alert is in the inbox regardless):
 *   - a proc's 'alerts' (`vote_called` -- "Savjetovanje, nije odluka kluba" FIRST for a consultation --, `vote_cancelled`,
 *     `vote_objection`, `vote_objection_decided`; task 81: `vote_reminder`, `vote_result` -- a reminder names the vote and its end,
 *     NEVER who voted or how many): every one on the socket, AS A PUSH where the proc says Push = 1 (the person's
 *     switch for that club's announcements);
 *   - 'votes:changed' { VoteID } to each of those people's own room (their Glasanja read again);
 *   - 'club:changed' 'votes' / 'statute' to the club's room (the console's Glasanje).
 * Nothing decides here; an objection's text is never sent anywhere.
 */
@Injectable()
export class VotesNotifyService {
    private readonly logger = new Logger(VotesNotifyService.name);

    constructor(
        private readonly realtime: RealtimeGateway,
        private readonly push: PushService,
    ) { }

    /**
     * `set`: 'alerts' (the proc's own) or 'tickAlerts' (task 81: what the vote's clock sent while a read or a write ran -- the
     * `vote_result` of a vote counted just then, a reminder of the minute job). A row's RefID is its vote (VotesTickDue's rows are of
     * many votes); `voteID` is the fallback.
     */
    alerts(requestID: string, ret: ReturnData, voteID: number, set: 'alerts' | 'tickAlerts' = 'alerts'): void {
        const pushTo = new Map<string, { type: string; refID: number; message: string; userIDs: number[] }>();
        for (const a of pickSet(ret['data'], set)) {
            const userID = Number(a['UserID'] ?? 0);
            const type = cellText(a['Type']);
            const message = cellText(a['Message']);
            const refID = Number(a['RefID'] ?? 0) || voteID;
            if (!userID) continue;
            try {
                this.realtime.emitNotificationToUser(userID, { NotificationID: Number(a['NotificationID'] ?? 0), Type: type, Message: message, RefID: refID });
                this.realtime.emitToUser(userID, 'votes:changed', { VoteID: refID });
            } catch (err) {
                this.logger.warn({ requestID, message: `|realtime emit failed type=${type}`, err });
            }
            if (Number(a['Push'] ?? 0) === 1) {
                const key = `${refID}|${message}`;
                const entry = pushTo.get(key) ?? { type, refID, message, userIDs: [] };
                entry.userIDs.push(userID);
                pushTo.set(key, entry);
            }
        }
        for (const { type, refID, message, userIDs } of pushTo.values()) {
            void this.push.notify(requestID, { userIDs, title: 'Na Terenu', body: message.slice(0, 180), data: { type, refID } })
                .catch(() => undefined);
        }
    }

    changed(userIDs: number[], voteID: number): void {
        for (const u of new Set(userIDs)) {
            if (!u) continue;
            try { this.realtime.emitToUser(u, 'votes:changed', { VoteID: voteID }); } catch { /* best effort */ }
        }
    }

    club(requestID: string, clubID: number, what: 'votes' | 'statute'): void {
        if (!clubID) return;
        try {
            this.realtime.emitToClub(clubID, 'club:changed', { ClubID: clubID, What: what });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
    }
}
