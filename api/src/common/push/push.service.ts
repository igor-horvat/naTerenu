/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-call */
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Expo, ExpoPushMessage, ExpoPushTicket, ExpoPushReceipt } from 'expo-server-sdk';

import { PushTokensService } from '../../modules/core/pushTokens/pushTokens.service';
import { DatabaseService } from '../database';

export interface PushNotifyPayload {
    /** Recipient user IDs */
    userIDs: number[];
    /** Title shown by the OS (e.g. "New Message") */
    title: string;
    /** Body shown by the OS */
    body: string;
    /** Arbitrary metadata delivered to the app (used for deep-linking + selective refresh) */
    data?: Record<string, unknown>;
}

@Injectable()
export class PushService {
    private expo = new Expo();
    private readonly logger = new Logger(PushService.name);

    constructor(
        @Inject(PushTokensService) private pushTokensService: PushTokensService,
        @Inject(DatabaseService) private dbService: DatabaseService,
    ) { }

    /**
     * Fire-and-forget. Do not await this from request handlers if you want the
     * HTTP response to return promptly — pass `false` for `awaitable`.
     */
    public async notify(requestID: string, payload: PushNotifyPayload): Promise<void> {
        if (payload.userIDs.length === 0) return;

        const tokens: { token: string; userID: number }[] = [];
        for (const userID of payload.userIDs) {
            try {
                const res = await this.pushTokensService.getTokensForUser(requestID, userID);
                const rows = (res['data'][0] ?? []) as Array<{ PushToken: string }>;
                for (const r of rows) {
                    if (Expo.isExpoPushToken(r.PushToken)) {
                        tokens.push({ token: r.PushToken, userID });
                    } else {
                        // Never the token itself in the log: it addresses this person's device.
                        this.logger.warn({ requestID, message: '|push: dropping non-expo token for userID=' + String(userID) });
                        // Stale / wrong format → remove it
                        await this.pushTokensService.deleteTokenByValue(requestID, r.PushToken).catch(() => undefined);
                    }
                }
            } catch (e) {
                this.logger.warn({ requestID, message: '|push: getTokensForUser failed for userID=' + String(userID) + ': ' + (e as Error).message });
            }
        }

        if (tokens.length === 0) return;

        // PUSH_SEND=0 (a local test run, task 16): the push is RECORDED in the log -- who, how many devices, the text's
        // length, never a token -- and nothing goes to Expo. Unset (every profile's default) it sends as always.
        if (process.env.PUSH_SEND === '0') {
            this.logger.warn({ requestID, message: `|push NOT SENT (PUSH_SEND=0) type=${String(payload.data?.['type'] ?? '')} users=${Array.from(new Set(tokens.map((t) => t.userID))).join(',')} devices=${String(tokens.length)}` });
            return;
        }

        // Look up each recipient's current unread-notification count so iOS can
        // update the app-icon badge while the app is killed or fully backgrounded.
        // Without this, the OS shows the notification but the icon badge stays at
        // whatever the app last set it to (foreground refresh path in
        // useNotificationPolling). One indexed query for the whole batch.
        const uniqueUserIDs = Array.from(new Set(tokens.map((t) => t.userID)));
        const unreadByUser = new Map<number, number>();
        try {
            const placeholders = uniqueUserIDs.map(() => '?').join(',');
            const res = await this.dbService.queryExecute(
                requestID,
                `SELECT UserID, COUNT(*) AS cnt
                   FROM Notifications
                  WHERE UserID IN (${placeholders}) AND IsRead = 0 AND IsDeleted = 0
                  GROUP BY UserID`,
                uniqueUserIDs,
            );
            // queryExecute returns the rows array directly for plain SELECTs.
            const rows = (res ?? []) as unknown as Array<{ UserID: number; cnt: number }>;
            for (const r of rows) unreadByUser.set(Number(r.UserID), Number(r.cnt));
        } catch (e) {
            this.logger.warn({ requestID, message: '|push: unread-count lookup failed: ' + String(e) });
        }

        const messages: ExpoPushMessage[] = tokens.map(({ token, userID }) => {
            const badge = unreadByUser.get(userID) ?? 0;
            return {
                to: token,
                sound: 'default',
                title: payload.title,
                body: payload.body,
                data: payload.data ?? {},
                priority: 'high',
                channelId: 'naterenualerts',
                // iOS-only — APNs reads this and updates the icon badge atomically
                // with the notification delivery. Android has no equivalent system
                // app-icon badge; OEM launchers show their own counter based on
                // the number of posted notifications in our channel.
                badge,
            };
        });

        const chunks = this.expo.chunkPushNotifications(messages);
        const tickets: ExpoPushTicket[] = [];

        for (const chunk of chunks) {
            try {
                const ticketChunk = await this.expo.sendPushNotificationsAsync(chunk);
                tickets.push(...ticketChunk);
            } catch (e) {
                this.logger.error({ requestID, message: '|push: sendPushNotificationsAsync failed: ' + String(e) });
            }
        }

        // Walk tickets to detect immediate errors that name the bad token (e.g. DeviceNotRegistered)
        for (let i = 0; i < tickets.length; i++) {
            const t = tickets[i] as any;
            if (t.status === 'error') {
                const badToken = tokens[i]?.token;
                const errCode = t.details?.error;
                this.logger.warn({
                    requestID,
                    message: `|push: ticket error code=${String(errCode)} for token=${String(badToken)}`,
                });
                // Delete on DeviceNotRegistered ONLY. InvalidCredentials means OUR Expo
                // credentials are wrong, not that the device is gone -- treating it as a
                // dead token empties the whole table on the first bad-credentials send.
                if (badToken && errCode === 'DeviceNotRegistered') {
                    await this.pushTokensService.deleteTokenByValue(requestID, badToken).catch(() => undefined);
                }
            }
        }

        // Schedule a background receipt poll ~15s later, which catches errors that
        // weren't apparent at submit time (Apple/Google rejection reasons).
        const receiptIDs = tickets
            .filter((t): t is Extract<ExpoPushTicket, { status: 'ok' }> => (t as any).status === 'ok')
            .map((t) => t.id);

        if (receiptIDs.length > 0) {
            setTimeout(() => { void this.pollReceipts(requestID, receiptIDs, tokens); }, 15_000);
        }
    }

    private async pollReceipts(
        requestID: string,
        receiptIDs: string[],
        tokens: { token: string; userID: number }[],
    ): Promise<void> {
        try {
            const chunks = this.expo.chunkPushNotificationReceiptIds(receiptIDs);
            for (const chunk of chunks) {
                const receipts: { [id: string]: ExpoPushReceipt } = await this.expo.getPushNotificationReceiptsAsync(chunk);
                for (const [, receipt] of Object.entries(receipts)) {
                    if ((receipt as any).status === 'error') {
                        const errCode = (receipt as any).details?.error;
                        if (errCode === 'DeviceNotRegistered') {
                            // We don't have a 1:1 receipt-id->token map here, so cleanup is best-effort:
                            // Expo recommends cleaning by token on the next failed send. This block primarily logs.
                            this.logger.warn({ requestID, message: '|push receipt: DeviceNotRegistered (will be cleaned on next failed send)' });
                        } else {
                            this.logger.warn({ requestID, message: '|push receipt error: ' + String(errCode) });
                        }
                    }
                }
            }
        } catch (e) {
            this.logger.warn({ requestID, message: '|push receipt poll failed: ' + String(e) });
            void tokens; // keep param referenced
        }
    }
}
