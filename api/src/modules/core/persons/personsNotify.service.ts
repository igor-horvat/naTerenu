import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { PushService } from '../../../common/push/push.service';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { S3Service } from '../../../common/s3/s3.service';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { INVITE_EXPIRES_DAYS } from '../clubs/inviteToken';
import { MAIL_SUBJECTS, mailLangOf } from '../user/templates/mailChrome';
import { giveMeMailTemplateGuardianInvite, giveMeMailTemplateOwnAccountInvite } from './templates/guardianMail.template';

/** What a person sees on the lock screen for each alert the person and guardian procs write (hr; the app words the inbox). */
const PUSH_TEXT: Record<string, { title: string; body: (m: string) => string }> = {
    guardian_invite:  { title: 'Na Terenu', body: (m) => `Pozivnica: povežite se s djetetom (${m}).` },
    guardian_added:   { title: 'Na Terenu', body: (m) => `Povezani ste s djetetom: ${m}.` },
    guardian_removed: { title: 'Na Terenu', body: (m) => `Više niste povezani s djetetom: ${m}.` },
    guardian_changed: { title: 'Na Terenu', body: () => 'Promijenjena je vaša razina pristupa za dijete.' },
};

/**
 * After a person or guardian proc has COMMITTED (iZgrada's buildingsNotify): the alerts it wrote go out on the socket
 * and as a push, the invited address gets its mail, and the people whose "Moja djeca" changed are told to read it
 * again. All best effort -- a missed push or mail never turns a finished change into an error (the alert row is in
 * the inbox regardless). Nothing here decides.
 */
@Injectable()
export class PersonsNotifyService {
    private readonly logger = new Logger(PersonsNotifyService.name);

    constructor(
        @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
        @Inject(PushService) private readonly push: PushService,
        @Inject(MailService) private readonly mail: MailService,
        @Inject(ConfigService) private readonly config: ConfigService,
        @Inject(S3Service) private readonly s3: S3Service,
    ) { }

    /** The procs' 'alerts' set: on the socket for an open app, as a push for a closed one. */
    public fanOut(requestID: string, ret: ReturnData): void {
        for (const a of pickSet(ret['data'], 'alerts')) {
            const userID = Number(a['UserID'] ?? 0);
            const type = cellText(a['Type']);
            const message = cellText(a['Message']);
            const refID = a['RefID'] === null || a['RefID'] === undefined ? null : Number(a['RefID']);
            if (!userID || !type) continue;
            try {
                this.realtime.emitNotificationToUser(userID, { NotificationID: Number(a['NotificationID'] ?? 0), Type: type, Message: message, RefID: refID });
                this.realtime.emitToUser(userID, 'persons:changed', { PersonID: type === 'guardian_invite' ? null : refID });
            } catch (err) {
                this.logger.warn({ requestID, message: `|realtime emit failed type=${type}`, err });
            }
            const text = PUSH_TEXT[type];
            if (text) {
                void this.push.notify(requestID, { userIDs: [userID], title: text.title, body: text.body(message), data: { type, refID } });
            }
        }
    }

    /**
     * GuardianInviteCreate's answer, made into the mail it calls for: the invitation with <web>/invite/<token>, to an
     * address with an account or without. Returns what the client may see -- never the link (it went to the invitee's
     * mailbox only).
     */
    public async afterInvite(requestID: string, ret: ReturnData, token: string): Promise<Record<string, unknown>> {
        const row = pickRow(ret['data'], 'result') ?? {};
        const kind = cellText(row['Kind']);
        const email = cellText(row['Email']);
        const lang = mailLangOf(row['LangID']);
        this.fanOut(requestID, ret);
        try {
            if (email) {
                const link = this.config.get<IEnvConfigFixLinks>('fixLinks')!.inviteLink + token;
                const input = {
                    inviterName: cellText(row['InviterName']), children: cellText(row['Children']),
                    relation: cellText(row['Relation']), level: cellText(row['Level']), hasAccount: Number(row['HasAccount'] ?? 0) === 1,
                };
                const own = kind === 'own_account';
                const html = own
                    ? giveMeMailTemplateOwnAccountInvite(input, link, INVITE_EXPIRES_DAYS, lang)
                    : giveMeMailTemplateGuardianInvite(input, link, INVITE_EXPIRES_DAYS, lang);
                await this.mail.sendThatMail(requestID, email, MAIL_SUBJECTS[own ? 'ownAccountInvite' : 'guardianInvite'][lang],
                    htmlMailToTextMail(html), html, undefined, own ? 'own_account_invite' : 'guardian_invite');
            }
        } catch (err) {
            this.logger.error({ requestID, message: '|guardian invitation mail failed (the invitation stands)', err });
        }
        return {
            InviteID: row['InviteID'] ?? null,
            Kind: kind,
            Relation: row['Relation'] ?? null,
            Level: row['Level'] ?? null,
            HasAccount: Number(row['HasAccount'] ?? 0),
            ExpiresAt: row['ExpiresAt'] ?? null,
        };
    }

    /**
     * A link ended (GuardianRemove, AdminGuardianRemove): the alert goes out, both people's screens read again, and
     * the photo of a child that was erased with its last guardian is deleted from storage (the proc returned its key).
     * The key never reaches the client.
     */
    public async afterRemove(requestID: string, ret: ReturnData, actorUserID: number): Promise<Record<string, unknown>> {
        const row = pickRow(ret['data'], 'removed') ?? {};
        this.fanOut(requestID, ret);
        const userID = Number(row['UserID'] ?? 0);
        try {
            for (const u of new Set([userID, actorUserID])) {
                if (u > 0) this.realtime.emitToUser(u, 'persons:changed', { PersonID: Number(row['PersonID'] ?? 0) });
            }
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
        const photoKey = cellText(row['PhotoKey']);
        if (photoKey) await this.s3.deleteByKey(photoKey, requestID);
        const { PhotoKey: _dropped, ...rest } = row;
        void _dropped;
        return rest;
    }

    /** My own persons changed from one of my devices: my other devices read them again. */
    public afterOwnChange(requestID: string, userID: number, personID: number | null): void {
        if (!userID) return;
        try {
            this.realtime.emitToUser(userID, 'persons:changed', { PersonID: personID });
        } catch (err) {
            this.logger.warn({ requestID, message: '|realtime emit failed', err });
        }
    }
}
