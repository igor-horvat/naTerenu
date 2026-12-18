import { Injectable, Logger } from '@nestjs/common';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';

/**
 * HOW AN ANNOUNCEMENT TELLS PEOPLE (task 19), after its proc has COMMITTED -- best effort: a missed socket event or push never
 * turns a sent announcement into an error (the alert is in the inbox regardless, the mail is the queue's).
 *   - the 'alerts' set (announcement / announcement_corrected): EVERY one on the socket (the inbox, the badge, an open
 *     Poruke), and AS A PUSH ONLY WHERE THE PROC SAYS Push = 1 (the person's switch for that club, ClubAnnouncementPrefs);
 *   - 'announcements:changed' to each person's own room (their list and Home read again) -- a withdrawal tells its recipients;
 *   - 'club:changed' 'announcements' to the club's room (the writers' lists, srv's Obavijesti).
 * The push names the club and the title, which the person is entitled to read; never anyone's contact. Nothing decides here.
 */
@Injectable()
export class AnnouncementNotifyService {
    private readonly logger = new Logger(AnnouncementNotifyService.name);

    constructor(
        private readonly realtime: RealtimeGateway,
        private readonly push: PushService,
    ) { }

    alerts(requestID: string, ret: ReturnData, announcementID: number): void {
        const pushTo = new Map<string, number[]>();
        for (const a of pickSet(ret['data'], 'alerts')) {
            const userID = Number(a['UserID'] ?? 0);
            const type = cellText(a['Type']);
            const message = cellText(a['Message']);
            if (!userID) continue;
            try {
                this.realtime.emitNotificationToUser(userID, { NotificationID: Number(a['NotificationID'] ?? 0), Type: type, Message: message, RefID: announcementID });
                this.realtime.emitToUser(userID, 'announcements:changed', { AnnouncementID: announcementID });
            } catch (err) {
                this.logger.warn({ requestID, message: `|realtime emit failed type=${type}`, err });
            }
            if (Number(a['Push'] ?? 0) === 1) {
                // one push per distinct text (the corrected one is per language)
                const list = pushTo.get(`${type}\u0000${message}`) ?? [];
                list.push(userID);
                pushTo.set(`${type}\u0000${message}`, list);
            }
        }
        for (const [key, userIDs] of pushTo) {
            const [type, message] = key.split('\u0000');
            void this.push.notify(requestID, { userIDs, title: 'Na Terenu', body: message.slice(0, 180), data: { type, refID: announcementID } })
                .catch(() => undefined);
        }
    }

    changed(requestID: string, userIDs: number[], announcementID: number, clubID: number): void {
        for (const u of new Set(userIDs)) {
            if (!u) continue;
            try { this.realtime.emitToUser(u, 'announcements:changed', { AnnouncementID: announcementID }); } catch { /* best effort */ }
        }
        this.club(requestID, clubID);
    }

    club(requestID: string, clubID: number): void {
        if (!clubID) return;
        try {
            this.realtime.emitToClub(clubID, 'club:changed', { ClubID: clubID, What: 'announcements' });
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
