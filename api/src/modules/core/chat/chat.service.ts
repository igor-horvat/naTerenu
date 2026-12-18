import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { chatContext, concernContext, reportContext } from './chatRules';

/**
 * The chat's procs (mysql/proc/Chat/), one method each, and THE ONE PLACE A CHAT TEXT IS ENCRYPTED OR DECRYPTED (PLAN §5.7;
 * task 18; common/crypto -- task 02's field-encryption helper). A message's text, a caption, a poll's question and options
 * are sealed for 'chat:<ConversationID>'; a report's notes for 'chat-report:<ClubID>'; a concern for 'concern:<ClubID>'.
 * The procs store and copy ciphertext and never look into it. Without the key the chat writes nothing (117844): a plain
 * value is never stored. NO TEXT IS EVER LOGGED -- the log lines here name the proc only.
 *
 * NO AUTHORISATION HERE OR IN THE CONTROLLERS: every proc takes the token's user and asks ConversationAccessCheck (the
 * caller's own open row in that conversation), ChatStandingGet, ChatDirectCheck or ChatSafeguardingWho.
 */
@Injectable()
export class ChatService {
    private readonly logger = new Logger(ChatService.name);

    constructor(
        private readonly db: DatabaseService,
        private readonly crypto: FieldCryptoService,
    ) { }

    call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.db.procedureExecute(requestID, `CALL ${proc}(${params.map(() => '?').join(',')})`, params);
    }

    // ---- the encryption (common/crypto) ----------------------------------------------------------------------------

    /** Can the chat store a text now? */
    ready(): boolean { return this.crypto.ready(); }

    private need(): void {
        if (!this.crypto.ready()) throw new HttpException('117844', HttpStatus.NOT_ACCEPTABLE);
    }

    /** A message's text for its conversation ('' stays '': a picture without a caption). */
    sealBody(conversationID: number, text: string): string {
        if (text === '') return '';
        this.need();
        return this.crypto.encrypt(chatContext(conversationID), text);
    }

    /** The text back, or null (a key the server no longer has, a ciphertext moved): the app says "cannot be read". */
    openBody(conversationID: number, enc: unknown): string | null {
        if (enc === '' || enc === null || enc === undefined) return '';
        return this.crypto.decrypt(chatContext(conversationID), enc);
    }

    sealReport(clubID: number, text: string): string { this.need(); return this.crypto.encrypt(reportContext(clubID), text); }
    openReport(clubID: number, enc: unknown): string | null {
        if (enc === '' || enc === null || enc === undefined) return '';
        return this.crypto.decrypt(reportContext(clubID), enc);
    }
    sealConcern(clubID: number, text: string): string { this.need(); return this.crypto.encrypt(concernContext(clubID), text); }
    openConcern(clubID: number, enc: unknown): string | null {
        if (enc === '' || enc === null || enc === undefined) return '';
        return this.crypto.decrypt(concernContext(clubID), enc);
    }

    // ---- the procs -----------------------------------------------------------------------------------------------------

    mine(r: string, userID: number, clubID: number) { return this.call(r, 'ConversationsMine', [userID, clubID]); }
    get(r: string, userID: number, conversationID: number) { return this.call(r, 'ConversationGet', [conversationID, userID]); }
    messages(r: string, userID: number, conversationID: number, beforeID: number, limit: number) {
        return this.call(r, 'MessagesGet', [conversationID, userID, beforeID, limit]);
    }
    send(r: string, userID: number, conversationID: number, bodyEnc: string, replyTo: number) {
        return this.call(r, 'MessageSend', [conversationID, userID, bodyEnc, replyTo]);
    }
    photosSend(r: string, userID: number, conversationID: number, captionEnc: string, keys: string[], replyTo: number) {
        return this.call(r, 'MessagePhotosSend', [conversationID, userID, captionEnc, JSON.stringify(keys), replyTo]);
    }
    photoCheck(r: string, userID: number, conversationID: number) { return this.call(r, 'ConversationPhotoCheck', [conversationID, userID]); }
    photo(r: string, userID: number, photoID: number) { return this.call(r, 'MessagePhotoGet', [photoID, userID]); }
    pollCreate(r: string, userID: number, conversationID: number, questionEnc: string, optionsEnc: string[], multiple: number, closeAt: string | null) {
        return this.call(r, 'MessagePollCreate', [conversationID, userID, questionEnc, JSON.stringify(optionsEnc), multiple, closeAt]);
    }
    pollVote(r: string, userID: number, pollID: number, optionIDs: number[]) { return this.call(r, 'MessagePollVote', [pollID, userID, JSON.stringify(optionIDs)]); }
    pollClose(r: string, userID: number, pollID: number) { return this.call(r, 'MessagePollClose', [pollID, userID]); }
    react(r: string, userID: number, messageID: number, emoji: string) { return this.call(r, 'MessageReactionSet', [messageID, userID, emoji]); }
    remove(r: string, userID: number, messageID: number, forEveryone: number) { return this.call(r, 'MessageDelete', [messageID, userID, forEveryone]); }
    readMark(r: string, userID: number, conversationID: number, messageID: number) { return this.call(r, 'ConversationReadMark', [conversationID, userID, messageID]); }
    mute(r: string, userID: number, conversationID: number, muted: number) { return this.call(r, 'ConversationMuteSet', [conversationID, userID, muted]); }
    hide(r: string, userID: number, conversationID: number) { return this.call(r, 'ConversationHide', [conversationID, userID]); }
    direct(r: string, userID: number, clubID: number, otherUserID: number) { return this.call(r, 'ConversationDirectEnsure', [userID, clubID, otherUserID]); }
    custom(r: string, userID: number, clubID: number, title: string, memberIDs: number[]) {
        return this.call(r, 'ConversationCustomCreate', [userID, clubID, title, JSON.stringify(memberIDs)]);
    }
    membersSet(r: string, userID: number, conversationID: number, add: number[], remove: number[]) {
        return this.call(r, 'ConversationMembersSet', [conversationID, userID, JSON.stringify(add), JSON.stringify(remove)]);
    }
    rename(r: string, userID: number, conversationID: number, title: string) { return this.call(r, 'ConversationRename', [conversationID, userID, title]); }
    leave(r: string, userID: number, conversationID: number) { return this.call(r, 'ConversationLeave', [conversationID, userID]); }
    forMember(r: string, userID: number, memberID: number) { return this.call(r, 'ConversationForMemberEnsure', [userID, memberID]); }
    people(r: string, userID: number, clubID: number) { return this.call(r, 'ChatPeopleGet', [userID, clubID]); }
    roomCheck(r: string, userID: number, conversationID: number) { return this.call(r, 'ConversationRoomCheck', [userID, conversationID]); }
    parentsChat(r: string, userID: number, groupID: number, on: number) { return this.call(r, 'ClubGroupParentsChatSet', [userID, groupID, on]); }

    report(r: string, userID: number, messageID: number, reason: string, noteEnc: string | null) {
        return this.call(r, 'MessageReportCreate', [messageID, userID, reason, noteEnc]);
    }
    safeguarding(r: string, userID: number, clubID: number) { return this.call(r, 'ClubChatSafeguardingGet', [userID, clubID]); }
    reportGet(r: string, userID: number, reportID: number) { return this.call(r, 'ClubChatReportGet', [userID, reportID]); }
    reportPhoto(r: string, userID: number, reportID: number, photoID: number) { return this.call(r, 'ClubChatReportPhotoGet', [userID, reportID, photoID]); }
    reportHandle(r: string, userID: number, reportID: number, noteEnc: string) { return this.call(r, 'ClubChatReportHandle', [userID, reportID, noteEnc]); }
    keptOpen(r: string, userID: number, keptID: number, reason: string) { return this.call(r, 'ClubChatKeptOpen', [userID, keptID, reason]); }
    keptPhoto(r: string, userID: number, keptID: number, photoID: number) { return this.call(r, 'ClubChatKeptPhotoGet', [userID, keptID, photoID]); }
    concernClubs(r: string, userID: number) { return this.call(r, 'ConcernClubsMine', [userID]); }
    concern(r: string, userID: number, clubID: number, bodyEnc: string) { return this.call(r, 'ConcernReportCreate', [userID, clubID, bodyEnc]); }
    concernGet(r: string, userID: number, concernID: number) { return this.call(r, 'ClubConcernGet', [userID, concernID]); }
    concernHandle(r: string, userID: number, concernID: number, noteEnc: string) { return this.call(r, 'ClubConcernHandle', [userID, concernID, noteEnc]); }

    adminCounts(r: string, adminUserID: number, clubID: number) { return this.call(r, 'AdminClubChatCounts', [adminUserID, clubID]); }
    rosterNotifyClaim(r: string, limit: number) { return this.call(r, 'ChatRosterNotifyClaim', [limit]); }
    rosterSyncAll(r: string) { return this.call(r, 'ChatRosterSyncAll', []); }
    keptPurge(r: string) { return this.call(r, 'ChatKeptPurge', []); }
}
