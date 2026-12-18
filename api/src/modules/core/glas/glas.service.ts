import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import type { Audience } from '../clubAnnouncements/announcementRules';

/** A stored attachment, as ClubDecisionCreate / DecisionFileAdd take it. */
export interface StoredFile { Key: string; Name: string; Mime: string; Size: number }

export interface PollInput {
    question: string;
    options: string[];
    multiple: boolean;
    anonymous: boolean;
    resultsWhen: string;
    /** 'YYYY-MM-DD HH:MM:SS', UTC */
    closesAt: string | null;
}

export interface DecisionInput {
    body: string;
    sessionDate: string;
    session: string;
    title: string;
    text: string;
    visibility: string;
    pollID: number;
    replacesID: number;
    replaceKind: string;
}

/**
 * Glas kluba's procs (mysql/proc/Glas/), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: PollWriteCheck decides who
 * asks whom, PollAudienceFill who a poll reaches, PollAccess who reads / manages one; DecisionAccess who reads and enters the
 * register. Never a body in a log line: the proc's name only.
 */
@Injectable()
export class GlasService {
    private readonly logger = new Logger(GlasService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- polls
    pollOptions(r: string, userID: number, clubID: number) { return this.call(r, 'ClubPollOptions', [userID, clubID]); }
    /** apply 0 = the preview (counts only). */
    pollCreate(r: string, userID: number, clubID: number, p: PollInput, a: Audience, apply: 0 | 1) {
        return this.call(r, 'ClubPollCreate', [
            userID, clubID, p.question, JSON.stringify(p.options), p.multiple ? 1 : 0, p.anonymous ? 1 : 0, p.resultsWhen, p.closesAt,
            a.scope, JSON.stringify(a.sectionIDs), JSON.stringify(a.groupIDs),
            a.toParents ? 1 : 0, a.toPlayers ? 1 : 0, a.toCoaches ? 1 : 0, a.toBoard ? 1 : 0, apply,
        ]);
    }
    clubPolls(r: string, userID: number, clubID: number) { return this.call(r, 'ClubPollsList', [userID, clubID]); }
    pollsMine(r: string, userID: number, clubID: number) { return this.call(r, 'PollsMine', [userID, clubID]); }
    poll(r: string, userID: number, pollID: number) { return this.call(r, 'PollGet', [userID, pollID]); }
    answer(r: string, userID: number, pollID: number, optionIDs: number[]) { return this.call(r, 'PollAnswerSet', [userID, pollID, JSON.stringify(optionIDs)]); }
    close(r: string, userID: number, pollID: number) { return this.call(r, 'PollClose', [userID, pollID]); }

    // ---- decisions
    /** apply 0 = the check (what number it would get; nothing written). */
    decisionCreate(r: string, userID: number, clubID: number, d: DecisionInput, files: StoredFile[], apply: 0 | 1) {
        return this.call(r, 'ClubDecisionCreate', [
            userID, clubID, d.body, d.sessionDate, d.session, d.title, d.text, d.visibility, d.pollID, d.replacesID, d.replaceKind,
            JSON.stringify(files), apply,
        ]);
    }
    decisions(r: string, userID: number, clubID: number, year: number, q: string, forExport: 0 | 1) {
        return this.call(r, 'ClubDecisionsList', [userID, clubID, year, q, forExport]);
    }
    decisionsMine(r: string, userID: number) { return this.call(r, 'DecisionsMine', [userID]); }
    decision(r: string, userID: number, decisionID: number) { return this.call(r, 'DecisionGet', [userID, decisionID]); }
    fileAdd(r: string, userID: number, decisionID: number, files: StoredFile[], apply: 0 | 1) {
        return this.call(r, 'DecisionFileAdd', [userID, decisionID, JSON.stringify(files), apply]);
    }
    file(r: string, userID: number, fileID: number) { return this.call(r, 'DecisionFileGet', [userID, fileID]); }
}
