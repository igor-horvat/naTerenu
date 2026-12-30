import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import type { ProposalInput, StatuteInput } from './voteRules';

/**
 * Votes 1's procs (mysql/proc/Votes/; task 80), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLERS: every proc takes the
 * calling UserID (from the token) and decides itself -- VoteBoardAccess (the board reads; the president types; another board member
 * confirms; the president or the secretary calls, corrects, decides, cancels) + ClubWriteCheck for a write, MemberAccessCheck for a
 * member's or a parent's side. The minors' consent is MemberConsentSet's (the one writer of MemberConsents).
 * Task 81 (binding votes): the call's end and proposals, the ballot (VoteCast), the chain (VoteChainGet; VoteAuditSets for the
 * script), the board's reminder, the register's entry, the files, and the minute job's VotesTickDue.
 */
@Injectable()
export class VotesService {
    private readonly logger = new Logger(VotesService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    statute(r: string, userID: number, clubID: number) { return this.call(r, 'ClubStatuteGet', [userID, clubID]); }
    statuteSave(r: string, userID: number, clubID: number, s: StatuteInput) {
        return this.call(r, 'ClubStatuteDraftSave', [userID, clubID, s.AdoptedOn, s.Reference, s.VoterCategories.join(','), s.VotersArticle,
            s.FeeRule, s.FeeArticle, s.MinorsVote, s.MinorsArticle, s.ParentVotes, s.ParentVotesArticle, s.ProxiesAllowed, s.ProxyLimit,
            s.ProxiesArticle, s.SecretAllowed, s.SecretArticle, JSON.stringify(s.Bodies), JSON.stringify(s.Types)]);
    }
    statuteConfirm(r: string, userID: number, statuteID: number) { return this.call(r, 'ClubStatuteConfirm', [userID, statuteID]); }
    statuteReturn(r: string, userID: number, statuteID: number, note: string) { return this.call(r, 'ClubStatuteReturn', [userID, statuteID, note]); }
    bodyMembers(r: string, userID: number, clubID: number, body: string, memberIDs: number[]) {
        return this.call(r, 'ClubBodyMembersSet', [userID, clubID, body, JSON.stringify(memberIDs)]);
    }
    list(r: string, userID: number, clubID: number) { return this.call(r, 'ClubVotesList', [userID, clubID]); }
    create(r: string, userID: number, clubID: number, title: string, typeCode: string, startsAtUtc: string | null, endsAtUtc: string | null,
        proposals: readonly ProposalInput[] | null, apply: 0 | 1) {
        return this.call(r, 'ClubVoteCreate', [userID, clubID, title, typeCode, startsAtUtc, endsAtUtc, proposals ? JSON.stringify(proposals) : null, apply]);
    }
    cast(r: string, userID: number, voteID: number, memberID: number, choices: { ProposalID: number; Answer: string; Picks: number[] }[]) {
        return this.call(r, 'VoteCast', [userID, voteID, memberID, JSON.stringify(choices)]);
    }
    chain(r: string, userID: number, voteID: number) { return this.call(r, 'VoteChainGet', [userID, voteID]); }
    remind(r: string, userID: number, voteID: number) { return this.call(r, 'VoteRemind', [userID, voteID]); }
    decision(r: string, userID: number, voteID: number, text: string) { return this.call(r, 'VoteDecisionEnter', [userID, voteID, text]); }
    fileAdd(r: string, userID: number, voteID: number, files: { k: string; n: string; m: string; s: number; h: string }[], apply: 0 | 1) {
        return this.call(r, 'VoteFileAdd', [userID, voteID, JSON.stringify(files), apply]);
    }
    fileGet(r: string, userID: number, voteID: number, fileID: number) { return this.call(r, 'VoteFileGet', [userID, voteID, fileID]); }
    tickDue(r: string) { return this.call(r, 'VotesTickDue', []); }
    get(r: string, userID: number, voteID: number) { return this.call(r, 'VoteGet', [userID, voteID]); }
    correct(r: string, userID: number, voteID: number, memberID: number, eligible: number, note: string) {
        return this.call(r, 'VoteRollCorrect', [userID, voteID, memberID, eligible, note]);
    }
    cancel(r: string, userID: number, voteID: number, reason: string) { return this.call(r, 'VoteCancel', [userID, voteID, reason]); }
    mine(r: string, userID: number) { return this.call(r, 'VotesMine', [userID]); }
    mineGet(r: string, userID: number, voteID: number) { return this.call(r, 'VoteMineGet', [userID, voteID]); }
    objectionAdd(r: string, userID: number, voteID: number, memberID: number, text: string) {
        return this.call(r, 'VoteObjectionAdd', [userID, voteID, memberID, text]);
    }
    objectionWithdraw(r: string, userID: number, objectionID: number) { return this.call(r, 'VoteObjectionWithdraw', [userID, objectionID]); }
    objectionDecide(r: string, userID: number, objectionID: number, accept: number, note: string) {
        return this.call(r, 'VoteObjectionDecide', [userID, objectionID, accept, note]);
    }
    consentSet(r: string, userID: number, memberID: number, items: { Purpose: string; Given: number; Version: string }[], deviceID: string, appName: string, locale: string) {
        return this.call(r, 'MemberConsentSet', [userID, memberID, JSON.stringify(items), deviceID, appName, locale]);
    }
}
