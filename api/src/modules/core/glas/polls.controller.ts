import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { AuditService } from '../audit/audit.service';
import { type Audience, type Scope, idList, viaOf } from '../clubAnnouncements/announcementRules';
import { attachmentHeader } from '../members/membersRegister';
import { type GlasLang, pollFileBase, renderPollXlsx } from './glasExport';
import { GlasNotifyService } from './glasNotify.service';
import { GlasService, type PollInput } from './glas.service';
import { POLL_NOTICE, closesAtUtc, optionsOk, questionOk } from './pollRules';
import { GlasClubParam, PollAnswerDto, PollAudienceDto, PollCreateDto, PollExportQuery, PollIdParam, PollsMineQuery } from './dto';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
type Row = Record<string, unknown>;
const num = (r: Row | null | undefined, k: string): number => Number(r?.[k] ?? 0);
const withVia = (r: Row): Row => ({ ...r, Via: viaOf(r['Via']) });
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const audienceOf = (b: PollAudienceDto): Audience => ({
    scope: b.Scope as Scope, sectionIDs: b.Scope === 'sections' ? idList(b.SectionIDs) : [], groupIDs: b.Scope === 'groups' ? idList(b.GroupIDs) : [],
    toParents: Number(b.ToParents ?? 0) === 1, toPlayers: Number(b.ToPlayers ?? 0) === 1, toCoaches: Number(b.ToCoaches ?? 0) === 1,
    toBoard: Number(b.ToBoard ?? 0) === 1,
});
const someone = (a: Audience): boolean => a.toParents || a.toPlayers || a.toCoaches || a.toBoard;

/**
 * POLLS -- GLAS KLUBA, FIRST STEP (anketa; PLAN §4.15 "Polls", §9 question 27; task 24): asked of an audience, ALWAYS ADVISORY
 * ("Anketa: savjetodavno, nije odluka kluba": the answers carry `notice`), one answer per account, named or anonymous, results after
 * answering or after closing. A poll inside a chat stays the chat's message poll (task 18).
 *
 * NO AUTHORISATION IN HERE: PollWriteCheck (who asks whom = the announcements' rule), PollAudienceFill (who it reaches: no helpers,
 * accounts only), PollAccess (who reads / manages one), PollAnswerSet (THE ONE WRITER of an answer). AUDITED (runAudited, refusals
 * too): poll.create, poll.close, poll.export -- ids and counts, never a question's text or anybody's choice. AN ANSWER IS NOT AUDITED
 * AND NEVER LOGGED (no request body is): an anonymous poll's choice exists nowhere but in the tally.
 */
@ApiTags('polls')
@ApiForbiddenResponse({ description: 'No role in that club (117001), a role that asks nobody (117961), a coach asks own groups only (117962), no such poll for you (117966), only its author or the president / secretary (117967).' })
@Controller()
export class PollsController {
    private readonly logger = new Logger(PollsController.name);

    constructor(
        private readonly glas: GlasService,
        private readonly notify: GlasNotifyService,
        private readonly audit: AuditService,
    ) { }

    // ================================================================================================================
    // MINE (Poruke › Ankete, Početna) -- declared before /polls/:PollID
    // ================================================================================================================

    @Get('/polls/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ notice { hr, en }, polls [{ PollID, ClubID, ClubName, Question, Multiple, Anonymous, ResultsWhen, ClosesAt, ClosedAt, IsClosed, CreatedAt, AuthorName, AuthorRole, IsRecipient, IsMine, AnsweredAt, Kinds, Via [{ MemberID, PersonID, Name, Relation }], Recipients?, Answered? }], unread { Open } } -- asked of me (one row per account) and asked by me; ClubID filters.' })
    async mine(@RequestID() requestID: string, @Query() q: PollsMineQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET polls/mine => validationOK' });
        const d = (await this.glas.pollsMine(requestID, uid(res), Number(q.ClubID ?? 0)))['data'];
        res.json({ notice: POLL_NOTICE, polls: pickSet(d, 'polls').map(withVia), unread: { Open: num(pickRow(d, 'unread'), 'Open') } });
    }

    // ================================================================================================================
    // ONE POLL
    // ================================================================================================================

    @Get('/polls/:PollID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ notice { hr, en }, poll { PollID, ClubID, ClubName, Question, Scope, To*, Multiple, Anonymous, ResultsWhen, ClosesAt, ClosedAt, ClosedByName, IsClosed, CreatedAt, AuthorName, AuthorRole, RecipientCount, Decisions }, targets [{ Kind, RefID, Name }], options [{ OptionID, Sort, Label, Votes (null until the results are visible) }], my { IsRecipient, IsManager, AnsweredAt, CanAnswer, AnswerCode, ResultsVisible, MyOptionIDs (\'\' for an anonymous poll: not stored), Kinds, Via }, counts { Recipients, Answered }, people? (a manager of a NAMED poll: [{ RecipientID, Name, Kinds, Via, AnsweredAt, OptionIDs }]; never for an anonymous one) } -- opening it reads its alert.' })
    async one(@RequestID() requestID: string, @Param() p: PollIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET polls/:id => validationOK' });
        const userID = uid(res);
        const ret = await this.glas.poll(requestID, userID, p.PollID);
        this.notify.readMarks(userID, ret);
        const d = ret['data'];
        const poll = pickRow(d, 'poll') ?? {};
        const my = pickRow(d, 'my') ?? {};
        // who chose what: the proc sends it to a manager of a NAMED poll only
        const named = Number(poll['Anonymous'] ?? 1) === 0 && num(my, 'IsManager') === 1;
        res.json({
            notice: POLL_NOTICE, poll, targets: pickSet(d, 'targets'), options: pickSet(d, 'options'), my: withVia(my),
            counts: pickRow(d, 'counts') ?? {}, people: named ? pickSet(d, 'people').map(withVia) : null,
        });
    }

    @Put('/polls/:PollID/answer')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ answer { PollID, ClubID, Answered } } -- ONE ANSWER PER ACCOUNT, final. Body { OptionIDs: [..] } (one for a single-answer poll). An anonymous poll stores only the tally and that you answered.' })
    @ApiNotAcceptableResponse({ description: 'Already answered (117969), closed (117968), the options (117970, 42191), the club read-only (117003 / 117004).' })
    async answer(@RequestID() requestID: string, @Param() p: PollIdParam, @Body() body: PollAnswerDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT polls/:id/answer => validationOK' });
        const userID = uid(res);
        const ret = await this.glas.answer(requestID, userID, p.PollID, body.OptionIDs.map(Number));
        this.notify.readMarks(userID, ret);
        const a = pickRow(ret['data'], 'answer') ?? {};
        // my own lists, the author's counts, the club's lists -- never what was chosen
        this.notify.pollChanged([userID, num(a, 'AuthorUserID')], p.PollID);
        this.notify.club(requestID, num(a, 'ClubID'), 'polls');
        res.json({ answer: { PollID: p.PollID, ClubID: num(a, 'ClubID'), Answered: num(a, 'Answered') } });
    }

    @Post('/polls/:PollID/close')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ poll { PollID, ClubID, Already, ClosedAt } } -- closed before its time (twice = once); every recipient sees the counts from now on.' })
    @ApiNotAcceptableResponse({ description: 'The club read-only (117003 / 117004).' })
    async close(@RequestID() requestID: string, @Param() p: PollIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST polls/:id/close => validationOK' });
        const actor = uid(res);
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'poll.close', targetType: 'poll', targetID: p.PollID },
            () => this.glas.close(requestID, actor, p.PollID),
            (r) => {
                const x = pickRow(r['data'], 'poll') ?? {};
                return { summary: `Poll #${String(p.PollID)} of club #${cellText(x['ClubID'])} ${num(x, 'Already') ? 'was already closed' : 'closed'}`,
                    details: { clubID: num(x, 'ClubID'), already: num(x, 'Already') } };
            });
        const x = pickRow(ret['data'], 'poll') ?? {};
        this.notify.pollChanged([actor, ...pickSet(ret['data'], 'watchers').map((w) => num(w, 'UserID'))], p.PollID);
        this.notify.club(requestID, num(x, 'ClubID'), 'polls');
        res.json({ poll: x });
    }

    @Get('/polls/:PollID/export')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The results as .xlsx (the advisory notice on top; a named poll\'s second sheet: who chose what) -- its author, the president, the secretary. Audited poll.export.' })
    async exportFile(@RequestID() requestID: string, @Param() p: PollIdParam, @Query() q: PollExportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET polls/:id/export => validationOK' });
        const actor = uid(res);
        const lang: GlasLang = q.Lang === 'en' ? 'en' : 'hr';
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'poll.export', targetType: 'poll', targetID: p.PollID },
            async () => {
                const d = (await this.glas.poll(requestID, actor, p.PollID))['data'];
                if (num(pickRow(d, 'my'), 'IsManager') !== 1) throw new HttpException('117967', HttpStatus.FORBIDDEN);
                const poll = pickRow(d, 'poll') ?? {};
                const people = Number(poll['Anonymous'] ?? 1) === 1 ? null : pickSet(d, 'people').map(withVia);
                const file = await renderPollXlsx({ poll, options: pickSet(d, 'options'), counts: pickRow(d, 'counts') ?? {}, people, targets: pickSet(d, 'targets'), lang });
                return { file, clubID: num(poll, 'ClubID'), named: people !== null, answered: num(pickRow(d, 'counts'), 'Answered') };
            },
            (r) => ({ summary: `Poll #${String(p.PollID)} of club #${String(r.clubID)} exported (${r.named ? 'named' : 'anonymous'}, ${String(r.answered)} answer(s))`,
                details: { clubID: r.clubID, named: r.named, answered: r.answered } }));
        res.setHeader('Content-Type', XLSX);
        res.setHeader('Content-Disposition', attachmentHeader(`${pollFileBase(p.PollID, lang)}.xlsx`));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.end(out.file);
    }

    // ================================================================================================================
    // THE CLUB'S SIDE: the list, the picker, the preview, asking
    // ================================================================================================================

    @Get('/clubs/:ClubID/polls')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ notice, access { Role, CanAsk, ClubStatus, Board }, polls [{ PollID, Question, Scope, Targets, To*, Multiple, Anonymous, ResultsWhen, ClosesAt, ClosedAt, IsClosed, CreatedAt, AuthorName, AuthorRole, IsMine, Recipients, Answered }] } -- the president / secretary every poll, a coach their own.' })
    async clubList(@RequestID() requestID: string, @Param() p: GlasClubParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/polls => validationOK' });
        const d = (await this.glas.clubPolls(requestID, uid(res), p.ClubID))['data'];
        res.json({ notice: POLL_NOTICE, access: pickRow(d, 'access') ?? {}, polls: pickSet(d, 'polls') });
    }

    @Get('/clubs/:ClubID/polls/options')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ access { Role, Scopes, MayBoard, ClubStatus, CanSend }, sections [{ SectionID, Sport }], groups [{ GroupID, Name, SectionID, Members }] } -- what the caller may pick.' })
    async options(@RequestID() requestID: string, @Param() p: GlasClubParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/polls/options => validationOK' });
        const d = (await this.glas.pollOptions(requestID, uid(res), p.ClubID))['data'];
        res.json({ access: pickRow(d, 'access') ?? {}, sections: pickSet(d, 'sections'), groups: pickSet(d, 'groups') });
    }

    @Post('/clubs/:ClubID/polls/preview')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ preview { People, Parents, Players, Coaches, Board, HelpersLeftOut, Push, SendCode } } -- who it would reach (one per account; helpers never); nothing is written.' })
    @ApiNotAcceptableResponse({ description: 'The audience (42187, 117963, 117964).' })
    async preview(@RequestID() requestID: string, @Param() p: GlasClubParam, @Body() body: PollAudienceDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/polls/preview => validationOK' });
        const a = audienceOf(body);
        if (!someone(a)) throw new HttpException('117964', HttpStatus.NOT_ACCEPTABLE);
        const empty: PollInput = { question: '', options: [], multiple: false, anonymous: false, resultsWhen: 'answered', closesAt: null };
        const d = (await this.glas.pollCreate(requestID, uid(res), p.ClubID, empty, a, 0))['data'];
        res.json({ preview: pickRow(d, 'preview') ?? {} });
    }

    @Post('/clubs/:ClubID/polls')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ poll { PollID, ClubID, Question, Anonymous, Multiple, ResultsWhen, ClosesAt, RecipientCount, AuthorRole }, counts { People, Push } } -- asked at once: an alert `poll` per account ("Anketa: savjetodavno, nije odluka kluba · …"), pushed by the person\'s switch. Body: Question, Options [2..10], Multiple, Anonymous, ResultsWhen answered | closed, ClosesAt (ISO), Scope, SectionIDs, GroupIDs, ToParents, ToPlayers, ToCoaches, ToBoard.' })
    @ApiNotAcceptableResponse({ description: 'The question (42188), the options (42189, 117972), the settings or the closing time (42190, 117971), the audience (42187, 117963, 117964), nobody in it (117965), setup (117009), read-only (117003 / 117004).' })
    async create(@RequestID() requestID: string, @Param() p: GlasClubParam, @Body() body: PollCreateDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/polls => validationOK' });
        const actor = uid(res);
        if (!questionOk(body.Question)) throw new HttpException('42188', HttpStatus.NOT_ACCEPTABLE);
        const options = (body.Options ?? []).map((o) => String(o).trim());
        if (!optionsOk(options)) throw new HttpException('117972', HttpStatus.NOT_ACCEPTABLE);
        const closesAt = closesAtUtc(body.ClosesAt);
        if (!closesAt) throw new HttpException('117971', HttpStatus.NOT_ACCEPTABLE);
        const a = audienceOf(body);
        if (!someone(a)) throw new HttpException('117964', HttpStatus.NOT_ACCEPTABLE);
        const input: PollInput = {
            question: body.Question.trim(), options, multiple: Number(body.Multiple ?? 0) === 1, anonymous: Number(body.Anonymous ?? 0) === 1,
            resultsWhen: body.ResultsWhen, closesAt,
        };
        const ret = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'poll.create', targetType: 'club', targetID: p.ClubID },
            () => this.glas.pollCreate(requestID, actor, p.ClubID, input, a, 1),
            (r) => {
                const x = pickRow(r['data'], 'poll') ?? {};
                const c = pickRow(r['data'], 'counts') ?? {};
                return {
                    summary: `Poll #${cellText(x['PollID'])} asked in club #${String(p.ClubID)} (${a.scope}) of ${String(num(c, 'People'))} account(s)`,
                    details: {
                        pollID: num(x, 'PollID'), scope: a.scope, sections: a.sectionIDs, groups: a.groupIDs, parents: a.toParents, players: a.toPlayers,
                        coaches: a.toCoaches, board: a.toBoard, anonymous: input.anonymous, multiple: input.multiple, options: options.length, people: num(c, 'People'),
                    },
                };
            });
        const x = pickRow(ret['data'], 'poll') ?? {};
        const id = num(x, 'PollID');
        this.notify.alerts(requestID, ret, id);
        this.notify.pollChanged([actor], id);
        this.notify.club(requestID, p.ClubID, 'polls');
        res.json({ poll: x, counts: pickRow(ret['data'], 'counts') ?? {} });
    }
}
