import { Response } from 'express';
import { randomUUID } from 'crypto';
import {
    Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res, UploadedFiles, UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
    ApiBearerAuth, ApiConsumes, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags,
} from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { RequestID, Roles } from '../../../common/decorators';
import { S3Service } from '../../../common/s3/s3.service';
import { sniffFileType } from '../../../common/s3/fileType';
import { ChatService } from './chat.service';
import { ChatNotifyService } from './chatNotify.service';
import { MAX_PHOTO_BYTES, MAX_PHOTOS, idList, pollOptionsValid, utcDateTime } from './chatRules';
import {
    ConversationIdParam, ConversationMembersDto, ConversationsQuery, CreatePollDto, CustomConversationDto, DeleteMessageQuery, DirectDto,
    ForMemberDto, GroupIdParam, MessageIdParam, MessagePageQuery, MuteDto, ParentsChatDto, PeopleQuery, PhotoIdParam, PollIdParam,
    PollVoteDto, ReactionDto, ReadMarkDto, RenameDto, ReportDto, SendMessageDto, SendPhotosDto,
} from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
/** The part of multer's file object used here. */
interface UploadedFileShape { originalname?: string; size: number; buffer: Buffer }

/**
 * THE CHAT (Svlačionica; PLAN §4.9, §5.6; task 18) -- weAndMe's messages on the club: the conversations the roster keeps
 * (group, parents, staff, board), the ones staff make, "Poruka igraču i roditeljima", private chats between adults; text,
 * replies, reactions, photos, polls, read marks, mute, delete for me / for everyone, system lines, push and unread counts,
 * a socket room per conversation.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. ConversationAccessCheck is THE membership rule (rule 9: only
 * the caller's own open row lets them in -- no role does); the ten safeguarding rules are in it and in the create procs
 * (chatRules.ts lists where). This controller ENCRYPTS every text before the proc and DECRYPTS after (ChatService: the one
 * place), shapes the answers and tells the members: 'message:new' to each member's own room (the list, the counts, an open
 * thread), the rest to the conversation's room ('message:changed', 'message:read'), 'conversations:changed' to whoever's list
 * moved. A push goes to the members who did not mute it. NO TEXT IS LOGGED (the log names the route only).
 */
@ApiTags('chat')
@ApiForbiddenResponse({ description: 'Not in that conversation (117801), not a picture you can see (117812), no such message for you (117816), only staff (117823), not your groups\' player (117829), not in that club\'s chat (117837).' })
@Controller('chat')
export class ChatController {
    private readonly logger = new Logger(ChatController.name);

    constructor(
        private readonly chat: ChatService,
        private readonly notify: ChatNotifyService,
        private readonly s3: S3Service,
    ) { }

    // ---- shaping ----------------------------------------------------------------------------------------------------------

    /** A body for the reader: the plain text, or null when it cannot be opened (the app: "Poruku nije moguće pročitati"). */
    private body(conversationID: number, kind: unknown, enc: unknown): string | null {
        if (cellText(kind) === 'system') return cellText(enc);
        return this.chat.openBody(conversationID, enc);
    }

    private conversationRow(c: Row): Row {
        const id = Number(c['ConversationID']);
        const { LastBody, ...rest } = c;
        return { ...rest, LastBody: this.body(id, c['LastKind'], LastBody) };
    }

    // ================================================================================================================
    // THE LIST, ONE CONVERSATION, THE PEOPLE
    // ================================================================================================================

    @Get('/conversations')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ conversations [{ ConversationID, ClubID, ClubName, Kind, Title, DisplayName, GroupID, ForMemberID, HasMinors, Closed, LastMessageAt, IsMuted, MyStanding, OtherUserID, MemberCount, UnreadCount, LastMessageID, LastKind, LastBody, LastFromUserID, LastFromName, LastIsDeleted }] } -- only those I am in (rule 9); ClubID filters.' })
    async list(@RequestID() requestID: string, @Query() query: ConversationsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/conversations => validationOK' });
        const d = (await this.chat.mine(requestID, uid(res), Number(query.ClubID ?? 0)))['data'];
        res.json({ conversations: pickSet(d, 'conversations').map((c) => this.conversationRow(c)) });
    }

    @Get('/conversations/:ConversationID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ conversation, my { Standing, Source, IsMuted, Code, WriteCode, CanLeave, CanManage, PhotosAllowed, ClubAllowsPhotos }, members [{ UserID, Name, Standing, Source, Roles, Relation, Children, IsMe, JoinedAt }] } -- names and roles, NEVER a contact (rule 5).' })
    async one(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/conversations/:id => validationOK' });
        const d = (await this.chat.get(requestID, uid(res), p.ConversationID))['data'];
        res.json({ conversation: pickRow(d, 'conversation'), my: pickRow(d, 'my') ?? {}, members: pickSet(d, 'members') });
    }

    @Get('/people')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ me { Staff, Board, Player, Parent, Minor, ParentChats }, people [{ UserID, Name, Standing, Roles, Minor, MemberID, Children, Groups }] } -- whom I may start a conversation with in that club; names only.' })
    async people(@RequestID() requestID: string, @Query() q: PeopleQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/people => validationOK' });
        const d = (await this.chat.people(requestID, uid(res), q.ClubID))['data'];
        res.json({ me: pickRow(d, 'me') ?? {}, people: pickSet(d, 'people') });
    }

    // ================================================================================================================
    // MESSAGES
    // ================================================================================================================

    @Get('/conversations/:ConversationID/messages')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ messages [{ MessageID, FromUserID, FromName, Kind, Body, SentAt, IsDeleted, ReplyTo…, Photos, Poll { PollID, IsMultiple, CloseAt, ClosedAt, IsOpen, Options [{ OptionID, Text, VoterIDs }] }, Reactions [{ UserID, Emoji }] }], reads [{ UserID, LastReadMessageID }] } -- newest first; reading the newest page moves my read mark.' })
    async messages(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Query() q: MessagePageQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/conversations/:id/messages => validationOK' });
        const userID = uid(res);
        const d = (await this.chat.messages(requestID, userID, p.ConversationID, Number(q.BeforeID ?? 0), Number(q.Limit ?? 50)))['data'];
        const photos = pickSet(d, 'photos');
        const polls = pickSet(d, 'polls');
        const options = pickSet(d, 'pollOptions');
        const votes = pickSet(d, 'pollVotes');
        const reactions = pickSet(d, 'reactions');
        const conv = p.ConversationID;
        const messages = pickSet(d, 'messages').map((m) => {
            const id = Number(m['MessageID']);
            const poll = polls.find((x) => Number(x['MessageID']) === id);
            const { Body, ReplyBody, ...rest } = m;
            return {
                ...rest,
                Body: this.body(conv, m['Kind'], Body),
                ReplyBody: m['ReplyToMessageID'] ? this.body(conv, m['ReplyKind'], ReplyBody) : null,
                Photos: photos.filter((x) => Number(x['MessageID']) === id).map((x) => ({ PhotoID: Number(x['PhotoID']), SortOrder: Number(x['SortOrder']) })),
                Poll: poll ? {
                    PollID: Number(poll['PollID']), IsMultiple: Number(poll['IsMultiple']), CloseAt: poll['CloseAt'] ?? null, ClosedAt: poll['ClosedAt'] ?? null,
                    IsOpen: Number(poll['IsOpen']),
                    Options: options.filter((o) => Number(o['PollID']) === Number(poll['PollID'])).map((o) => ({
                        OptionID: Number(o['OptionID']), Text: this.chat.openBody(conv, o['Text']),
                        VoterIDs: votes.filter((v) => Number(v['OptionID']) === Number(o['OptionID'])).map((v) => Number(v['UserID'])),
                    })),
                } : null,
                Reactions: reactions.filter((x) => Number(x['MessageID']) === id).map((x) => ({ UserID: Number(x['UserID']), Emoji: cellText(x['Emoji']) })),
            };
        });
        const read = pickRow(d, 'read');
        if (read) {
            if (cellText(read['Kind']) === 'direct') await this.notify.toRoom(conv, read['MemberIDs'], 'message:read', { ConversationID: conv, UserID: userID, LastReadMessageID: Number(read['LastReadMessageID']) });
            this.notify.listChanged([userID], conv, 'read');
        }
        res.json({ messages, reads: pickSet(d, 'reads').map((r) => ({ UserID: Number(r['UserID']), LastReadMessageID: Number(r['LastReadMessageID']) })) });
    }

    @Post('/conversations/:ConversationID/messages')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The new message (Kind text), the text as sent.' })
    @ApiNotAcceptableResponse({ description: 'The text (42141), nothing to send (117803), read only: closed (117802), setup (117009), paused (117004), closed club (117003), a direct chat no longer allowed (117806-117809), no key (117844).' })
    async send(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: SendMessageDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/conversations/:id/messages => validationOK' });
        const userID = uid(res);
        const enc = this.chat.sealBody(p.ConversationID, body.Body);
        const row = pickRow((await this.chat.send(requestID, userID, p.ConversationID, enc, Number(body.ReplyToMessageID ?? 0)))['data'], 'message');
        if (row) this.notify.deliver(requestID, userID, row, body.Body);
        res.status(HttpStatus.CREATED).json(row ? this.sentShape(row, body.Body) : null);
    }

    private sentShape(row: Row, plain: string): Row {
        return {
            MessageID: row['MessageID'], ConversationID: row['ConversationID'], FromUserID: row['FromUserID'], FromName: row['FromName'], Kind: row['Kind'],
            Body: plain, ReplyToMessageID: row['ReplyToMessageID'] ?? null, SentAt: row['SentAt'],
        };
    }

    /** Before a picture (rule 6): may it, and which children of the conversation have no "internal photos" consent. */
    @Get('/conversations/:ConversationID/photo-check')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ photos { Allowed, HasMinors, ClubAllows, Code }, missing [{ MemberID, Name, Surname }] }' })
    async photoCheck(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/conversations/:id/photo-check => validationOK' });
        const d = (await this.chat.photoCheck(requestID, uid(res), p.ConversationID))['data'];
        res.json({ photos: pickRow(d, 'photos') ?? {}, missing: pickSet(d, 'missing') });
    }

    /** 1 to 10 pictures (multipart `files`), an optional `Caption`. Each is checked from its own bytes; refused, they are deleted again. */
    @Post('/conversations/:ConversationID/photos')
    @Roles('user')
    @UseInterceptors(FilesInterceptor('files', MAX_PHOTOS, { limits: { fileSize: MAX_PHOTO_BYTES + 1, files: MAX_PHOTOS } }))
    @ApiConsumes('multipart/form-data')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The new message (Kind photos).' })
    @ApiNotAcceptableResponse({ description: 'RULE 6: photos are off in conversations with minors in this club (117810); 1..10 pictures, each a picture of at most 20 MB (117811); storage (117845); the write codes.' })
    async photos(
        @RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: SendPhotosDto,
        @UploadedFiles() files: UploadedFileShape[] | undefined, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/conversations/:id/photos => validationOK' });
        const userID = uid(res);
        const list = files ?? [];
        if (list.length < 1 || list.length > MAX_PHOTOS) throw new HttpException('117811', HttpStatus.NOT_ACCEPTABLE);
        const typed = list.map((f) => {
            const type = f?.buffer && f.size <= MAX_PHOTO_BYTES ? sniffFileType(f.buffer) : null;
            if (!type || !type.mime.startsWith('image/')) throw new HttpException('117811', HttpStatus.NOT_ACCEPTABLE);
            return { f, type };
        });
        // RULE 6 is asked BEFORE anything is stored (and again by the proc after)
        const check = pickRow((await this.chat.photoCheck(requestID, userID, p.ConversationID))['data'], 'photos') ?? {};
        if (Number(check['Allowed'] ?? 0) !== 1) throw new HttpException(String(check['Code'] || '117810'), HttpStatus.NOT_ACCEPTABLE);
        if (!this.s3.isEnabled()) throw new HttpException('117845', HttpStatus.NOT_ACCEPTABLE);
        const conv = pickRow((await this.chat.get(requestID, userID, p.ConversationID))['data'], 'conversation') ?? {};
        const clubID = Number(conv['ClubID'] ?? 0);
        const caption = body.Caption ?? '';
        const keys: string[] = [];
        try {
            for (const { f, type } of typed) {
                const key = `chat/${String(clubID)}/${randomUUID()}.${type.ext}`;
                if (!(await this.s3.putPrivate(key, f.buffer, type.mime, requestID))) throw new HttpException('117845', HttpStatus.NOT_ACCEPTABLE);
                keys.push(key);
            }
            const ret = await this.chat.photosSend(requestID, userID, p.ConversationID, this.chat.sealBody(p.ConversationID, caption), keys, Number(body.ReplyToMessageID ?? 0));
            const row = pickRow(ret['data'], 'message');
            if (row) this.notify.deliver(requestID, userID, row, caption);
            res.status(HttpStatus.CREATED).json(row ? this.sentShape(row, caption) : null);
        } catch (err) {
            for (const key of keys) await this.s3.deleteByKey(key, requestID);
            throw err;
        }
    }

    /** A picture, streamed only to a member of that conversation whose history reaches it. */
    @Get('/photos/:PhotoID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The picture, with its Content-Type.' })
    async photo(@RequestID() requestID: string, @Param() p: PhotoIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET chat/photos/:id => validationOK' });
        const ret = await this.chat.photo(requestID, uid(res), p.PhotoID);
        await this.notify.stream(requestID, cellText(pickRow(ret['data'], 'photo')?.['S3Key']), res, '117812');
    }

    @Post('/conversations/:ConversationID/polls')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The new message (Kind poll).' })
    @ApiNotAcceptableResponse({ description: '2..10 different options (42142 / 117817), a closing time in the past (117818), the write codes.' })
    async pollCreate(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: CreatePollDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/conversations/:id/polls => validationOK' });
        if (!pollOptionsValid(body.Options)) throw new HttpException('117817', HttpStatus.NOT_ACCEPTABLE);
        const closeAt = body.CloseAt ? utcDateTime(body.CloseAt) : null;
        if (body.CloseAt && !closeAt) throw new HttpException('42142', HttpStatus.NOT_ACCEPTABLE);
        const userID = uid(res);
        const conv = p.ConversationID;
        const ret = await this.chat.pollCreate(requestID, userID, conv, this.chat.sealBody(conv, body.Question),
            body.Options.map((o) => this.chat.sealBody(conv, o.trim())), Number(body.IsMultiple ?? 0) === 1 ? 1 : 0, closeAt);
        const row = pickRow(ret['data'], 'message');
        if (row) this.notify.deliver(requestID, userID, row, body.Question);
        res.status(HttpStatus.CREATED).json(row ? this.sentShape(row, body.Question) : null);
    }

    @Post('/polls/:PollID/vote')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PollID, MessageID, ConversationID }' })
    @ApiNotAcceptableResponse({ description: 'Closed (117819), not its option / one answer only (117820), the write codes.' })
    async vote(@RequestID() requestID: string, @Param() p: PollIdParam, @Body() body: PollVoteDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/polls/:id/vote => validationOK' });
        res.json(await this.pollAnswer(await this.chat.pollVote(requestID, uid(res), p.PollID, body.OptionIDs.map(Number)), 'vote'));
    }

    @Post('/polls/:PollID/close')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PollID, MessageID, ConversationID }' })
    @ApiNotAcceptableResponse({ description: 'Only who asked it (117821).' })
    async pollClose(@RequestID() requestID: string, @Param() p: PollIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/polls/:id/close => validationOK' });
        res.json(await this.pollAnswer(await this.chat.pollClose(requestID, uid(res), p.PollID), 'closed'));
    }

    private async pollAnswer(ret: ReturnData, what: string): Promise<Row | null> {
        const row = pickRow(ret['data'], 'poll');
        if (!row) return null;
        await this.notify.toRoom(Number(row['ConversationID']), row['MemberIDs'], 'message:changed', { ConversationID: Number(row['ConversationID']), MessageID: Number(row['MessageID']), What: what });
        return { PollID: row['PollID'], MessageID: row['MessageID'], ConversationID: row['ConversationID'] };
    }

    @Put('/messages/:MessageID/reaction')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MessageID, ConversationID, Emoji } -- one per person; another replaces it, \'\' takes it back.' })
    async react(@RequestID() requestID: string, @Param() p: MessageIdParam, @Body() body: ReactionDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT chat/messages/:id/reaction => validationOK' });
        const row = pickRow((await this.chat.react(requestID, uid(res), p.MessageID, body.Emoji))['data'], 'reaction');
        if (row) await this.notify.toRoom(Number(row['ConversationID']), row['MemberIDs'], 'message:changed', { ConversationID: Number(row['ConversationID']), MessageID: p.MessageID, What: 'reaction' });
        res.json(row ? { MessageID: row['MessageID'], ConversationID: row['ConversationID'], Emoji: row['Emoji'] } : null);
    }

    /** Long-press › Delete: for me, or (ForEveryone=1) my own within 24 hours -- in a conversation with minors kept 90 days for the safeguarding contact (rule 8). */
    @Delete('/messages/:MessageID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ MessageID, ConversationID, ForEveryone, Kept }' })
    @ApiNotAcceptableResponse({ description: 'Not yours (117813), past 24 hours (117814), a system line (117815).' })
    async remove(@RequestID() requestID: string, @Param() p: MessageIdParam, @Query() q: DeleteMessageQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE chat/messages/:id => validationOK' });
        const forEveryone = Number(q.ForEveryone ?? 0) === 1 ? 1 : 0;
        const ret = await this.chat.remove(requestID, uid(res), p.MessageID, forEveryone);
        for (const f of pickSet(ret['data'], 'files')) await this.s3.deleteByKey(cellText(f['S3Key']) || null, requestID);
        const row = pickRow(ret['data'], 'deleted');
        if (row && forEveryone) {
            const conv = Number(row['ConversationID']);
            await this.notify.toRoom(conv, row['MemberIDs'], 'message:changed', { ConversationID: conv, MessageID: p.MessageID, What: 'deleted' });
            this.notify.listChanged(idList(row['MemberIDs']), conv, 'message');
        }
        res.json(row ? { MessageID: row['MessageID'], ConversationID: row['ConversationID'], ForEveryone: row['ForEveryone'], Kept: row['Kept'] } : null);
    }

    /** RULE 7: report a message to the club's safeguarding contact and the president -- a copy is kept with the report. */
    @Post('/messages/:MessageID/report')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ReportID, ClubID, Already }' })
    @ApiNotAcceptableResponse({ description: 'The reason (42145 / 117831), a system line (117815), a deleted message (117816).' })
    async report(@RequestID() requestID: string, @Param() p: MessageIdParam, @Body() body: ReportDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/messages/:id/report => validationOK' });
        const userID = uid(res);
        // the club is needed for the note's context: the proc answers it; the note is sealed only when there is one
        let noteEnc: string | null = null;
        if (body.Note) {
            const clubID = await this.clubOfMessage(requestID, userID, p.MessageID);
            noteEnc = this.chat.sealReport(clubID, body.Note);
        }
        const ret = await this.chat.report(requestID, userID, p.MessageID, body.Reason, noteEnc);
        this.notify.alerts(requestID, ret);
        const row = pickRow(ret['data'], 'report');
        res.status(HttpStatus.CREATED).json(row ? { ReportID: row['ReportID'], ClubID: row['ClubID'], Already: row['Already'] } : null);
    }

    /** The club of a message the caller can read (through ConversationAccessCheck: a page that holds it). */
    private async clubOfMessage(requestID: string, userID: number, messageID: number): Promise<number> {
        const d = (await this.chat.call(requestID, 'ChatMessageClubGet', [messageID, userID]))['data'];
        const clubID = Number(pickRow(d, 'message')?.['ClubID'] ?? 0);
        if (!clubID) throw new HttpException('117816', HttpStatus.FORBIDDEN);
        return clubID;
    }

    // ================================================================================================================
    // READ, MUTE, HIDE, LEAVE, MEMBERS, TITLE
    // ================================================================================================================

    @Post('/conversations/:ConversationID/read')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, LastReadMessageID }' })
    async readMark(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: ReadMarkDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/conversations/:id/read => validationOK' });
        const userID = uid(res);
        const read = pickRow((await this.chat.readMark(requestID, userID, p.ConversationID, body.MessageID))['data'], 'read');
        if (read && Number(read['Changed']) === 1) {
            if (cellText(read['Kind']) === 'direct') await this.notify.toRoom(p.ConversationID, read['MemberIDs'], 'message:read', { ConversationID: p.ConversationID, UserID: userID, LastReadMessageID: Number(read['LastReadMessageID']) });
            this.notify.listChanged([userID], p.ConversationID, 'read');
        }
        res.json(read ? { ConversationID: read['ConversationID'], LastReadMessageID: read['LastReadMessageID'] } : null);
    }

    @Put('/conversations/:ConversationID/mute')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, IsMuted } -- any conversation I am in (a guardian mutes what they cannot leave).' })
    async mute(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: MuteDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT chat/conversations/:id/mute => validationOK' });
        const userID = uid(res);
        const row = pickRow((await this.chat.mute(requestID, userID, p.ConversationID, Number(body.Muted)))['data'], 'muted');
        this.notify.listChanged([userID], p.ConversationID, 'muted');
        res.json(row);
    }

    @Delete('/conversations/:ConversationID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID } -- "delete chat" for me (a direct chat or one people made).' })
    @ApiNotAcceptableResponse({ description: 'A conversation of the roster (117827).' })
    async hide(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE chat/conversations/:id => validationOK' });
        const userID = uid(res);
        const row = pickRow((await this.chat.hide(requestID, userID, p.ConversationID))['data'], 'hidden');
        this.notify.listChanged([userID], p.ConversationID, 'hidden');
        res.json(row);
    }

    @Post('/conversations/:ConversationID/leave')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, MemberIDs }' })
    @ApiNotAcceptableResponse({ description: 'A conversation of the roster or a direct chat (117827); a minor\'s guardian cannot leave (117826, rule 2).' })
    async leave(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/conversations/:id/leave => validationOK' });
        const userID = uid(res);
        const row = pickRow((await this.chat.leave(requestID, userID, p.ConversationID))['data'], 'left');
        this.notify.listChanged([...idList(row?.['MemberIDs']), userID], p.ConversationID, 'members');
        res.json(row);
    }

    @Put('/conversations/:ConversationID/members')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, AddedIDs, RemovedIDs, MemberIDs }' })
    @ApiNotAcceptableResponse({ description: 'Not a conversation staff made (117827), not staff in it (117828), a minor\'s guardian (117826), no standing (117825), a minor without a guardian with an account (117842).' })
    async members(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: ConversationMembersDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT chat/conversations/:id/members => validationOK' });
        const row = pickRow((await this.chat.membersSet(requestID, uid(res), p.ConversationID, body.Add ?? [], body.Remove ?? []))['data'], 'change');
        this.notify.listChanged([...idList(row?.['MemberIDs']), ...idList(row?.['RemovedIDs'])], p.ConversationID, 'members');
        res.json(row);
    }

    @Put('/conversations/:ConversationID/title')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, Title }' })
    async rename(@RequestID() requestID: string, @Param() p: ConversationIdParam, @Body() body: RenameDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT chat/conversations/:id/title => validationOK' });
        const row = pickRow((await this.chat.rename(requestID, uid(res), p.ConversationID, body.Title))['data'], 'conversation');
        this.notify.listChanged(idList(row?.['MemberIDs']), p.ConversationID, 'renamed');
        res.json(row ? { ConversationID: row['ConversationID'], Title: row['Title'] } : null);
    }

    // ================================================================================================================
    // MAKING CONVERSATIONS
    // ================================================================================================================

    /** "Nova poruka": a private chat (rule 4). A minor is refused (117806, rule 1): the app offers "Poruka igraču i roditeljima". */
    @Post('/direct')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, Created }' })
    @ApiNotAcceptableResponse({ description: 'Yourself (117805), a minor (117806), parent <-> parent not of one group or not allowed by the club (117807), not in v1 (117808), not in the club\'s chat (117809), setup (117009).' })
    async direct(@RequestID() requestID: string, @Body() body: DirectDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/direct => validationOK' });
        const userID = uid(res);
        const row = pickRow((await this.chat.direct(requestID, userID, body.ClubID, body.UserID))['data'], 'conversation');
        if (row) this.notify.listChanged([userID, body.UserID], Number(row['ConversationID']), 'added');
        res.json(row);
    }

    /** "Novi razgovor" (staff): a name and people; a minor brings their guardians (rule 2). */
    @Post('/custom')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, Created }' })
    @ApiNotAcceptableResponse({ description: 'Only staff (117823), the name (117824), somebody with no standing (117825), a minor without a guardian with an account (117842), setup (117009).' })
    async custom(@RequestID() requestID: string, @Body() body: CustomConversationDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/custom => validationOK' });
        const userID = uid(res);
        const row = pickRow((await this.chat.custom(requestID, userID, body.ClubID, body.Title, body.MemberIDs))['data'], 'conversation');
        if (row) this.notify.listChanged([userID, ...body.MemberIDs], Number(row['ConversationID']), 'added');
        res.status(HttpStatus.CREATED).json(row);
    }

    /** "Poruka igraču i roditeljima" (rule 2): the coach, the player (16+) and the player's guardians -- never a private chat with a minor. */
    @Post('/for-member')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ConversationID, Created }' })
    @ApiNotAcceptableResponse({ description: 'Not your groups\' player (117829), of full age: write directly (117843), nobody to write to (117830), setup (117009).' })
    async forMember(@RequestID() requestID: string, @Body() body: ForMemberDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST chat/for-member => validationOK' });
        const userID = uid(res);
        const row = pickRow((await this.chat.forMember(requestID, userID, body.MemberID))['data'], 'conversation');
        if (row) {
            const conv = Number(row['ConversationID']);
            const members = pickSet((await this.chat.get(requestID, userID, conv))['data'], 'members').map((m) => Number(m['UserID']));
            this.notify.listChanged(members, conv, 'added');
        }
        res.json(row);
    }

    /** The group's optional Parents conversation on / off (the board or the group's coaches). */
    @Put('/groups/:GroupID/parents-chat')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GroupID, ClubID, ParentsChat }' })
    @ApiNotAcceptableResponse({ description: 'Not the board or the group\'s coach (117841).' })
    async parentsChat(@RequestID() requestID: string, @Param() p: GroupIdParam, @Body() body: ParentsChatDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT chat/groups/:id/parents-chat => validationOK' });
        res.json(pickRow((await this.chat.parentsChat(requestID, uid(res), p.GroupID, Number(body.On)))['data'], 'group'));
    }
}
