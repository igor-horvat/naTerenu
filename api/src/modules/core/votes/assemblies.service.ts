import { Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import type { CountRow, Filing } from './voteSession';

export interface SessionItemInput { Title: string; Text: string; Decides: number; TypeCode: string; Kind: string; Seats: number; Options: string[]; Represents: number }
export interface SessionOfficer { MemberID?: number; Name?: string }
export interface StoredFile { key: string; name: string; mime: string; size: number; sha256: string }

/**
 * Votes 3's procs (mysql/proc/Assemblies/; task 82), one method each. NO AUTHORISATION HERE OR IN THE CONTROLLER: every proc takes
 * the calling UserID (from the token) and decides itself -- AssemblyAccess (the board reads; the desk works the session: the
 * president, the secretary, the session's chair and recorder; the president or the secretary calls, postpones and locks the
 * minutes) + ClubWriteCheck for a write; VoteMineFill / MemberAccessCheck for a member's own side (joining online, their proxy).
 * A round's ballot is task 81's VoteCast (VotesService.cast): one vote per member whatever the way.
 */
@Injectable()
export class AssembliesService {
    private readonly logger = new Logger(AssembliesService.name);

    constructor(private readonly db: DatabaseService) { }

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    create(r: string, userID: number, clubID: number, s: { Body: string; Title: string; Regular: number; Place: string; StartsAtUtc: string | null; Remote: number; OnlineUrl: string;
        Items: SessionItemInput[]; RepeatOf: number }, apply: 0 | 1) {
        return this.call(r, 'AssemblyCreate', [userID, clubID, s.Body, s.Title, s.Regular, s.Place, s.StartsAtUtc, s.Remote, s.OnlineUrl, JSON.stringify(s.Items), s.RepeatOf, apply]);
    }
    get(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyGet', [userID, voteID]); }
    mine(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyMineGet', [userID, voteID]); }
    officers(r: string, userID: number, voteID: number, o: Record<'Chair' | 'Recorder' | 'Verifier1' | 'Verifier2', SessionOfficer | undefined>) {
        return this.call(r, 'AssemblyOfficersSet', [userID, voteID, JSON.stringify(o)]);
    }
    open(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyOpen', [userID, voteID]); }
    cards(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyCardsGet', [userID, voteID]); }
    attend(r: string, userID: number, voteID: number, memberID: number, way: 'card' | 'hand' | 'self', via: 'room' | 'online', paper: number, inNow: number) {
        return this.call(r, 'AssemblyAttend', [userID, voteID, memberID, way, via, paper, inNow]);
    }
    wait(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyWait', [userID, voteID]); }
    roundOpen(r: string, userID: number, voteID: number, itemID: number, minutes: number, reason: string, options: string[] | null, seats: number) {
        return this.call(r, 'AssemblyRoundOpen', [userID, voteID, itemID, minutes, reason, options ? JSON.stringify(options) : null, seats]);
    }
    paperTotals(r: string, userID: number, roundID: number, counts: readonly CountRow[], ballots: number, invalid: number) {
        return this.call(r, 'AssemblyPaperTotals', [userID, roundID, JSON.stringify(counts), ballots, invalid]);
    }
    paperWithdraw(r: string, userID: number, entryID: number) { return this.call(r, 'AssemblyPaperWithdraw', [userID, entryID]); }
    paperDone(r: string, userID: number, roundID: number) { return this.call(r, 'AssemblyPaperDone', [userID, roundID]); }
    proxyAdd(r: string, userID: number, voteID: number, principal: number, holder: number, f: StoredFile | null, apply: 0 | 1) {
        return this.call(r, 'AssemblyProxyAdd', [userID, voteID, principal, holder, f?.key ?? '', f?.name ?? '', f?.mime ?? '', f?.size ?? 0, f?.sha256 ?? '', apply]);
    }
    proxyWithdraw(r: string, userID: number, proxyID: number) { return this.call(r, 'AssemblyProxyWithdraw', [userID, proxyID]); }
    proxyFile(r: string, userID: number, proxyID: number) { return this.call(r, 'AssemblyProxyFileGet', [userID, proxyID]); }
    postpone(r: string, userID: number, voteID: number, reason: string) { return this.call(r, 'AssemblyPostpone', [userID, voteID, reason]); }
    end(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyEnd', [userID, voteID]); }
    minutesSave(r: string, userID: number, voteID: number, text: string) { return this.call(r, 'AssemblyMinutesSave', [userID, voteID, text]); }
    minutesScan(r: string, userID: number, voteID: number, f: StoredFile | null, apply: 0 | 1) {
        return this.call(r, 'AssemblyMinutesScan', [userID, voteID, f?.key ?? '', f?.name ?? '', f?.mime ?? '', f?.size ?? 0, f?.sha256 ?? '', apply]);
    }
    minutesFile(r: string, userID: number, voteID: number) { return this.call(r, 'AssemblyMinutesFileGet', [userID, voteID]); }
    minutesLock(r: string, userID: number, voteID: number, filings: readonly Filing[]) {
        return this.call(r, 'AssemblyMinutesLock', [userID, voteID, JSON.stringify(filings)]);
    }
    filingDone(r: string, userID: number, filingID: number, doneOn: string | null, note: string) {
        return this.call(r, 'AssemblyFilingDone', [userID, filingID, doneOn, note]);
    }
}
