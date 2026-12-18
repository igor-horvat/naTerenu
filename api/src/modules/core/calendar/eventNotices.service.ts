import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { mailLangOf } from '../user/templates/mailChrome';
import { giveMeMailTemplateEventNotice } from './templates/eventMail.template';

/** What a write told: how many adults got the alert (push where they have the app), how many a mail. */
export interface NoticeOutcome { Told: number; Mailed: number }

/**
 * AFTER A CALENDAR PROC HAS COMMITTED (task 16; ClubsNotifyService's pattern): what it decided goes out --
 *   alerts    (EventNotify: a changed time or place, a cancellation, a cancellation taken back) on the socket and as a
 *             PUSH (ClubsNotifyService.fanOut: PUSH_TEXT event_cancelled / event_changed, the sentence in the adult's
 *             language);
 *   mails     the same sentence to the adults WITHOUT THE APP (no push token), with when / where / why and the link
 *             to Raspored -- awaited here, best effort: a mail that fails never undoes the change;
 *   watchers  `events:changed` to each adult's room (an open "Raspored" reads again), and `club:changed` 'events' to the
 *             club's room (an open "Danas" or month view).
 * NOTHING HERE DECIDES who is told or whether the club may send: the procs did (EventNotify asked ClubSendCheck).
 */
@Injectable()
export class EventNoticesService {
    private readonly logger = new Logger(EventNoticesService.name);

    constructor(
        @Inject(ClubsNotifyService) private readonly notify: ClubsNotifyService,
        @Inject(MailService) private readonly mail: MailService,
        @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
        @Inject(ConfigService) private readonly config: ConfigService,
    ) { }

    async after(requestID: string, ret: ReturnData): Promise<NoticeOutcome> {
        const d = ret['data'];
        const event = pickRow(d, 'event') ?? {};
        const clubID = Number(event['ClubID'] ?? 0);
        const eventID = Number(event['EventID'] ?? 0);
        this.notify.fanOut(requestID, ret);
        const notice = pickRow(d, 'notice');
        let mailed = 0;
        if (notice) {
            const link = this.config.get<IEnvConfigFixLinks>('fixLinks')!.scheduleLink;
            const kind = cellText(notice['Kind']);
            for (const m of pickSet(d, 'mails')) {
                const to = cellText(m['Email']);
                if (!to) continue;
                const lang = mailLangOf(m['LangID']);
                const message = cellText(m['Message']);
                try {
                    const html = giveMeMailTemplateEventNotice({
                        kind: kind === 'cancelled' || kind === 'restored' ? kind : 'changed', series: Number(notice['Series'] ?? 0) === 1,
                        clubName: cellText(notice['ClubName']), title: cellText(notice['Title']), startLocal: cellText(notice['StartLocal']),
                        endLocal: cellText(notice['EndLocal']), place: cellText(notice['Place']), reason: cellText(notice['Reason']), message, link,
                    }, lang);
                    const ok = await this.mail.sendThatMail(requestID, to, message.replace(/[\r\n]+/g, ' ').slice(0, 150), htmlMailToTextMail(html), html, undefined, 'event_notice');
                    if (ok) mailed += 1;
                } catch (err) {
                    this.logger.warn({ requestID, message: `|event notice mail failed (the change stands): ${err instanceof Error ? err.message : String(err)}` });
                }
            }
        }
        try {
            for (const w of pickSet(d, 'watchers')) {
                const userID = Number(w['UserID'] ?? 0);
                if (userID) this.realtime.emitToUser(userID, 'events:changed', { ClubID: clubID, EventID: eventID });
            }
        } catch (err) {
            this.logger.warn({ requestID, message: `|realtime emit failed: ${err instanceof Error ? err.message : String(err)}` });
        }
        this.notify.afterClubChange(requestID, clubID, 'events');
        return { Told: pickSet(d, 'alerts').length, Mailed: mailed };
    }
}
