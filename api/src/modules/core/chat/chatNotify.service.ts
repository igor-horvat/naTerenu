import { Response } from 'express';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

import { cellText, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { S3Service } from '../../../common/s3/s3.service';
import { idList, previewOf } from './chatRules';

type Row = Record<string, unknown>;
const PHOTO_MIME: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };

/** What a safeguarding alert's push says: the club only, NEVER a message's or a concern's words. */
export const SAFEGUARDING_PUSH: Record<string, (club: string) => string> = {
    chat_report: (club) => `Prijavljena poruka u klubu ${club}.`,
    chat_concern: (club) => `Nova prijava zabrinutosti u klubu ${club}.`,
};

/**
 * HOW THE CHAT TELLS PEOPLE (task 18), after a proc has COMMITTED -- all best effort: a missed socket event or push never
 * turns a stored message into an error (the list and the thread re-read on focus).
 *   - a new message: 'message:new' to each member's OWN room (their list, the counts, an open thread), with the plain text
 *     the sender just sent (to members only), and a push to the members who did not mute it, never the sender;
 *   - a change inside a conversation (a deletion, a vote, a reaction, a ✓✓): to the conversation's room, after dropping the
 *     sockets of people no longer in it (RealtimeGateway.emitToConversation);
 *   - a list that moved: 'conversations:changed' to the person's own room;
 *   - the safeguarding alerts (chat_report, chat_concern): the socket and a push naming the club only.
 * Nothing here decides anything (the procs did) and nothing here logs a text.
 */
@Injectable()
export class ChatNotifyService {
    constructor(
        private readonly realtime: RealtimeGateway,
        private readonly push: PushService,
        private readonly s3: S3Service,
    ) { }

    deliver(requestID: string, userID: number, row: Row, plain: string): void {
        const members = idList(row['MemberIDs']);
        const muted = new Set(idList(row['MutedIDs']));
        const conversationID = Number(row['ConversationID']);
        const kind = cellText(row['Kind']);
        const payload = {
            ConversationID: conversationID, ClubID: Number(row['ClubID']), MessageID: Number(row['MessageID']), FromUserID: userID,
            FromName: cellText(row['FromName']), Kind: kind, Body: plain, ReplyToMessageID: row['ReplyToMessageID'] ?? null, SentAt: row['SentAt'],
        };
        for (const to of members) {
            try { this.realtime.emitToUser(to, 'message:new', payload); } catch { /* best effort */ }
        }
        const pushTo = members.filter((x) => x !== userID && !muted.has(x));
        if (pushTo.length === 0) return;
        const where = cellText(row['ConversationTitle']) || cellText(row['ClubName']) || 'Na Terenu';
        const text = `${cellText(row['FromName'])}: ${previewOf(kind, plain)}`.slice(0, 140);
        void this.push.notify(requestID, { userIDs: pushTo, title: where, body: text, data: { type: 'chat_message', conversationID } })
            .catch(() => undefined);
    }

    async toRoom(conversationID: number, memberIDs: unknown, event: string, payload: Row): Promise<void> {
        try { await this.realtime.emitToConversation(conversationID, idList(memberIDs), event, payload); } catch { /* best effort */ }
    }

    listChanged(userIDs: number[], conversationID: number, change: string): void {
        for (const u of new Set(userIDs)) {
            if (!u) continue;
            try { this.realtime.conversationsChanged(u, { ConversationID: conversationID, Change: change }); } catch { /* best effort */ }
        }
    }

    alerts(requestID: string, ret: ReturnData): void {
        for (const a of pickSet(ret['data'], 'alerts')) {
            const to = Number(a['UserID'] ?? 0);
            const type = cellText(a['Type']);
            if (!to) continue;
            try {
                this.realtime.emitNotificationToUser(to, { NotificationID: Number(a['NotificationID'] ?? 0), Type: type, Message: cellText(a['Message']), RefID: Number(a['RefID'] ?? 0) });
            } catch { /* best effort */ }
            const text = SAFEGUARDING_PUSH[type];
            if (text) void this.push.notify(requestID, { userIDs: [to], title: 'Na Terenu', body: text(cellText(a['Message'])), data: { type, refID: Number(a['RefID'] ?? 0) } }).catch(() => undefined);
        }
    }

    /** A private picture, streamed (the proc decided who may); none = the route's refusal code as a 403. */
    async stream(requestID: string, key: string, res: Response, refusal: string): Promise<void> {
        const stream = key ? await this.s3.getStream(key, requestID) : null;
        if (!key || !stream) throw new HttpException(refusal, HttpStatus.FORBIDDEN);
        res.setHeader('Content-Type', PHOTO_MIME[key.slice(key.lastIndexOf('.') + 1)] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        stream.pipe(res);
    }
}
