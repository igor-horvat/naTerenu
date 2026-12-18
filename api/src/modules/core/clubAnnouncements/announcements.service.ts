import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import type { Audience } from './announcementRules';

/** A stored attachment, as ClubAnnouncementCreate takes it. */
export interface StoredFile { Key: string; Name: string; Mime: string; Size: number }

/**
 * The club's announcements' procs (mysql/proc/ClubAnnouncements/), one method each. NO AUTHORISATION HERE OR IN THE
 * CONTROLLER: ClubAnnouncementWriteCheck decides who writes to whom, ClubAnnouncementAccess who reads one, the audience is
 * ClubAnnouncementAudienceFill's. The mail queue's two procs have no caller (the minute job).
 */
@Injectable()
export class ClubAnnouncementsService {
    private readonly logger = new Logger(ClubAnnouncementsService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    options(r: string, userID: number, clubID: number) { return this.call(r, 'ClubAnnouncementOptions', [userID, clubID]); }
    /** apply 0 = the preview (counts only). */
    create(r: string, userID: number, clubID: number, title: string, body: string, a: Audience, important: boolean, files: StoredFile[], apply: 0 | 1) {
        return this.call(r, 'ClubAnnouncementCreate', [
            userID, clubID, title, body, a.scope, JSON.stringify(a.sectionIDs), JSON.stringify(a.groupIDs),
            a.toParents ? 1 : 0, a.toPlayers ? 1 : 0, a.toCoaches ? 1 : 0, a.toBoard ? 1 : 0, important ? 1 : 0, JSON.stringify(files), apply,
        ]);
    }
    clubList(r: string, userID: number, clubID: number, q: string, limit: number, offset: number) {
        return this.call(r, 'ClubAnnouncementsList', [userID, clubID, q, limit, offset]);
    }
    mine(r: string, userID: number, clubID: number) { return this.call(r, 'ClubAnnouncementsMine', [userID, clubID]); }
    get(r: string, userID: number, id: number) { return this.call(r, 'ClubAnnouncementGet', [userID, id]); }
    correct(r: string, userID: number, id: number, title: string, body: string) { return this.call(r, 'ClubAnnouncementCorrect', [userID, id, title, body]); }
    withdraw(r: string, userID: number, id: number, reason: string) { return this.call(r, 'ClubAnnouncementWithdraw', [userID, id, reason]); }
    seen(r: string, userID: number, id: number) { return this.call(r, 'ClubAnnouncementSeenSet', [userID, id]); }
    seenBy(r: string, userID: number, id: number) { return this.call(r, 'ClubAnnouncementSeenBy', [userID, id]); }
    file(r: string, userID: number, fileID: number) { return this.call(r, 'ClubAnnouncementFileGet', [userID, fileID]); }
    prefsGet(r: string, userID: number) { return this.call(r, 'ClubAnnouncementPrefsGet', [userID]); }
    prefsSave(r: string, userID: number, clubID: number, pushOn: number | null, emailOn: number | null) {
        return this.call(r, 'ClubAnnouncementPrefsSave', [userID, clubID, pushOn, emailOn]);
    }
    // ---- the minute job
    mailClaim(r: string, limit: number) { return this.call(r, 'ClubAnnouncementMailClaim', [limit]); }
    mailDone(r: string, recipientID: number, state: 'sent' | 'failed' | 'noEmail') { return this.call(r, 'ClubAnnouncementMailDone', [recipientID, state]); }
}
