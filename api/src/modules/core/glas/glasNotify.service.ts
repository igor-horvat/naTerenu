import { Injectable, Logger } from '@nestjs/common';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';

/**
 * HOW GLAS KLUBA TELLS PEOPLE (task 24), after its proc has COMMITTED -- best effort (a missed socket event or push never turns an
 * asked poll into an error; the alert is in the inbox regardless):
 *   - a new poll's 'alerts' (`poll`, THE ADVISORY NOTICE FIRST): every one on the socket, AS A PUSH where the proc says Push = 1
 *     (the person's switch for that club's announcements);
 *   - 'polls:changed' { PollID } to each person's own room (their Poruke › Ankete and Home read again);
 *   - 'club:changed' 'polls' / 'decisions' to the club's room (srv's Ankete i odluke, the app's lists).
 * Nothing decides here; no choice is ever sent anywhere.
 */
@Injectable()
export class GlasNotifyService {
    private readonly logger = new Logger(GlasNotifyService.name);

    constructor(
        private readonly realtime: RealtimeGateway,
        private readonly push: PushService,
    ) { }

    alerts(requestID: string, ret: ReturnData, pollID: number): void {
        const pushTo = new Map<string, number[]>();
        for (const a of pickSet(ret['data'], 'alerts')) {
            const userID = Number(a['UserID'] ?? 0);
            const type = cellText(a['Type']);
            const message = cellText(a['Message']);
            if (!userID) continue;
            try {
                this.realtime.emitNotificationToUser(userID, { NotificationID: Number(a['NotificationID'] ?? 0), Type: type, Message: message, RefID: pollID });
                this.realtime.emitToUser(userID, 'polls:changed', { PollID: pollID });
            } catch (err) {
                this.logger.warn({ requestID, message: `|realtime emit failed type=${type}`, err });
            }
            if (Number(a['Push'] ?? 0) === 1) {
                const list = pushTo.get(message) ?? [];
                list.push(userID);
                pushTo.set(message, list);
            }
        }
        for (const [message, userIDs] of pushTo) {
            void this.push.notify(requestID, { userIDs, title: 'Na Terenu', body: message.slice(0, 180), data: { type: 'poll', refID: pollID } })
                .catch(() => undefined);
        }
    }

    pollChanged(userIDs: number[], pollID: number): void {
        for (const u of new Set(userIDs)) {
            if (!u) continue;
            try { this.realtime.emitToUser(u, 'polls:changed', { PollID: pollID }); } catch { /* best effort */ }
        }
    }

    club(requestID: string, clubID: number, what: 'polls' | 'decisions'): void {
        if (!clubID) return;
        try {
            this.realtime.emitToClub(clubID, 'club:changed', { ClubID: clubID, What: what });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
    }

    readMarks(userID: number, ret: ReturnData): void {
        for (const a of pickSet(ret['data'], 'alertsRead')) {
            try { this.realtime.emitNotificationReadToUser(userID, Number(a['NotificationID'])); } catch { /* best effort */ }
        }
    }
}
