import { Response } from 'express';
import { Body, Controller, Get, Inject, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { ReturnData } from '../../../common/database/mysql.db.return';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { RequestID, Roles } from '../../../common/decorators';
import { MailService } from '../../../common/mails/mail.service';
import { htmlMailToTextMail } from '../../../common/misc/stuff';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';
import { IEnvConfigFixLinks } from '../../../configs/configEnv.interface';
import { AuditService } from '../audit/audit.service';
import { EventIdParam } from '../calendar/dto';
import { giveMeMailTemplateEventNotice } from '../calendar/templates/eventMail.template';
import { ClubIdParam } from '../clubs/dto';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { attachmentHeader } from '../members/membersRegister';
import { mailLangOf } from '../user/templates/mailChrome';
import {
    TeamMatchDayDto, TeamMatchDayQuery, TeamMatchIdParam, TeamMatchImportDto, TeamMatchLineupDto, TeamMatchReportQuery, TeamMatchResultDto, TeamMatchSaveDto,
    TeamMatchSettingsDto, TeamMatchSquadDto, TeamMatchStatsQuery, TeamMatchTapsDto, TeamMatchesQuery,
} from './dto';
import {
    type ReportPlayer, type StatMatch, type StatMember, type StatPlayer, type StatResultMatch, type StatTap, type StoredTap, type Venue,
    matchLines, parseFixturesCsv, reportText, seasonCsv, seasonCsvName, seasonTable, sportRulesOf, teamRecord,
} from './teamMatchRules';
import { TeamMatchesService } from './teamMatches.service';

type Row = Record<string, unknown>;
type Decoded = { userID?: unknown; jti?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);
/** The session's id (the token's jti): the sensitive-data log finds the app by it (the squad's certificates). */
const jtiOf = (res: Response): string => cellText((res.locals as { decoded?: Decoded }).decoded?.jti).slice(0, 36);
/** A tap's instant as the procs take it: 'YYYY-MM-DD HH:MM:SS.mmm' (UTC). */
const tapAt = (s: string | undefined): string | null => (s ? s.replace('T', ' ').replace('Z', '').slice(0, 23) : null);
const n = (v: unknown): number => Number(v ?? 0);
const nOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));

/** A match's GET, in the app's shape. */
function matchView(d: unknown): Row {
    return {
        my: pickRow(d, 'my') ?? {}, match: pickRow(d, 'match') ?? {}, players: pickSet(d, 'players'), candidates: pickSet(d, 'candidates'),
        events: pickSet(d, 'events'),
    };
}

function statMatches(d: unknown): StatResultMatch[] {
    return pickSet(d, 'matches').map((m) => ({
        TeamMatchID: n(m['TeamMatchID']), SportCode: cellText(m['SportCode']), Periods: n(m['Periods']), PeriodMinutes: n(m['PeriodMinutes']),
        Status: cellText(m['Status']), HasTaps: n(m['HasTaps']), HasLineup: n(m['HasLineup']), OurScore: nOrNull(m['OurScore']), TheirScore: nOrNull(m['TheirScore']),
    }));
}
const statPlayers = (d: unknown): StatPlayer[] => pickSet(d, 'players').map((p) => ({ TeamMatchID: n(p['TeamMatchID']), MemberID: n(p['MemberID']), Starter: n(p['Starter']) }));
const storedTap = (t: Row): StoredTap => ({
    ClientID: cellText(t['ClientID']), Kind: cellText(t['Kind']) as StoredTap['Kind'], Side: cellText(t['Side']) === 'them' ? 'them' : 'us', Period: n(t['Period']),
    Minute: nOrNull(t['Minute']), MemberID: nOrNull(t['MemberID']), InMemberID: nOrNull(t['InMemberID']), Points: n(t['Points'] ?? 1), OwnGoal: n(t['OwnGoal']),
    Undone: n(t['Undone']), TappedAt: cellText(t['TappedAt']),
});
const statTaps = (d: unknown, set = 'taps'): StatTap[] => pickSet(d, set).map((t) => ({ ...storedTap(t), TeamMatchID: n(t['TeamMatchID']) }));
const statMembers = (d: unknown): StatMember[] => pickSet(d, 'members').map((m) => ({ MemberID: n(m['MemberID']), Name: cellText(m['Name']), Surname: cellText(m['Surname']), Young: n(m['Young']) }));

/**
 * A TEAM'S MATCHES (PLAN §4.24; task 79). The coach (the board) opens a match of the calendar: home or away, the competition, the
 * periods; PICKS THE SQUAD from those who answered "Dolazim" (a certificate expired or missing blocks: task 20's status, the look
 * logged), SENDS THE CALL with the gathering time (an alert, a push, a mail where there is no app), makes THE LINEUP by sport and shows it
 * when they choose; ONE SCORER taps goals, cards, substitutions and periods (the app keeps the taps with no signal and sends them in
 * order: the same batch twice changes nothing), the families see it live (`match:changed`); a result may be typed by hand. The season's
 * record per player for the coach, with its CSV (audited: matches.export); a season's fixtures from a CSV (console; audited when made).
 * THE REPORT the coach shares names a player only with the consent 'results_names', never a child under the club's age limit as a scorer.
 *
 * NO AUTHORISATION IN HERE: every proc takes the token's user. WHAT GOES OUT is the procs' decision (ClubSendCheck).
 */
@ApiTags('team matches')
@ApiForbiddenResponse({ description: 'No such match for you (118191), not the coach or the board (118193), not allowed (118212), no role in that club (117001).' })
@Controller()
export class TeamMatchesController {
    private readonly logger = new Logger(TeamMatchesController.name);

    constructor(
        private readonly svc: TeamMatchesService,
        private readonly notify: ClubsNotifyService,
        private readonly audit: AuditService,
        @Inject(RealtimeGateway) private readonly realtime: RealtimeGateway,
        @Inject(MailService) private readonly mail: MailService,
        @Inject(ConfigService) private readonly config: ConfigService,
    ) { }

    /** A match changed: the families' open match reads again (`match:changed`), the club's staff too (`club:changed` 'matches'). */
    private async changed(requestID: string, eventID: number, clubID: number, teamMatchID: number): Promise<void> {
        try {
            const w = await this.svc.call(requestID, 'EventWatchersSelect', [eventID]);
            for (const r of pickSet(w['data'], 'watchers')) {
                const userID = n(r['UserID']);
                if (userID) this.realtime.emitToUser(userID, 'match:changed', { ClubID: clubID, EventID: eventID, TeamMatchID: teamMatchID });
            }
        } catch (err) {
            this.logger.warn({ requestID, message: `|match watchers not told (the change stands): ${err instanceof Error ? err.message : String(err)}` });
        }
        this.notify.afterClubChange(requestID, clubID, 'matches');
    }

    @Get('/events/:EventID/match')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Staff, Picker, Scorer, IsScorer, Mine }, match {...}, players [...], candidates [...] (a picker\'s), events [...] }' })
    async get(@RequestID() requestID: string, @Param() p: EventIdParam, @Query() q: TeamMatchDayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/:id/match => validationOK' });
        res.json(matchView((await this.svc.call(requestID, 'TeamMatchGet', [uid(res), p.EventID, q.Date, 0]))['data']));
    }

    /** An alert's match (match_called, match_result: RefID). */
    @Get('/team-matches/:TeamMatchID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'As GET /events/:EventID/match.' })
    async byID(@RequestID() requestID: string, @Param() p: TeamMatchIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET team-matches/:id => validationOK' });
        res.json(matchView((await this.svc.call(requestID, 'TeamMatchGet', [uid(res), 0, null, p.TeamMatchID]))['data']));
    }

    @Put('/events/:EventID/match')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TeamMatchID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42247), not a team\'s match (118192), the periods (118207) or no more after the start (118208), cancelled (118204).' })
    async save(@RequestID() requestID: string, @Param() p: EventIdParam, @Body() b: TeamMatchSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id/match => validationOK' });
        const d = (await this.svc.call(requestID, 'TeamMatchSave', [uid(res), p.EventID, b.Date, b.Venue ?? null, b.Competition ?? null,
            b.Periods ?? null, b.PeriodMinutes ?? null]))['data'];
        const row = pickRow(d, 'match') ?? {};
        await this.changed(requestID, p.EventID, n(row['ClubID']), n(row['TeamMatchID']));
        res.json(row);
    }

    @Put('/events/:EventID/match/squad')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ squad { TeamMatchID, Called, Removed, Waiting } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42248), not "Dolazim" (118194: refused [MemberID]), a certificate (118195: blocked [{ MemberID, Status }], blockedOther), over the squad (118196), finished (118208).' })
    async squad(@RequestID() requestID: string, @Param() p: EventIdParam, @Body() b: TeamMatchSquadDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id/match/squad => validationOK' });
        const d = (await this.svc.call(requestID, 'TeamMatchSquadSet', [uid(res), p.EventID, b.Date, JSON.stringify(b.MemberIDs), jtiOf(res)]))['data'];
        const row = pickRow(d, 'squad') ?? {};
        await this.changed(requestID, p.EventID, n(row['ClubID']), n(row['TeamMatchID']));
        res.json({ squad: row });
    }

    @Post('/events/:EventID/match/call')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Called, Removed, Told, Mailed }' })
    @ApiNotAcceptableResponse({ description: 'Nobody to tell (118209), the club may not send (117003 / 117004 / 117009), cancelled (118204).' })
    async call(@RequestID() requestID: string, @Param() p: EventIdParam, @Body() b: TeamMatchDayDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST events/:id/match/call => validationOK' });
        const ret = await this.svc.call(requestID, 'TeamMatchCallSend', [uid(res), p.EventID, b.Date]);
        const d = ret['data'];
        const sent = pickRow(d, 'sent') ?? {};
        this.notify.fanOut(requestID, ret);
        const mailed = await this.mailCall(requestID, d, b.Date);
        await this.changed(requestID, p.EventID, n(sent['ClubID']), n(sent['TeamMatchID']));
        res.json({ Called: n(sent['Called']), Removed: n(sent['Removed']), Told: n(sent['Told']), Mailed: mailed });
    }

    /** The call by mail to the adults without the app (best effort: a mail that fails never undoes the call). */
    private async mailCall(requestID: string, d: unknown, day: string): Promise<number> {
        const mails = pickSet(d, 'mails');
        if (!mails.length) return 0;
        const link = this.config.get<IEnvConfigFixLinks>('fixLinks')!.scheduleLink;
        let mailed = 0;
        for (const m of mails) {
            const to = cellText(m['Email']);
            if (!to) continue;
            const message = cellText(m['Message']);
            try {
                const html = giveMeMailTemplateEventNotice({ kind: 'call', series: false, clubName: '', title: '', startLocal: '', endLocal: '', place: '', reason: '', message, link }, mailLangOf(m['LangID']));
                const ok = await this.mail.sendThatMail(requestID, to, message.replace(/[\r\n]+/g, ' ').slice(0, 150), htmlMailToTextMail(html), html, undefined, 'event_notice');
                if (ok) mailed += 1;
            } catch (err) {
                this.logger.warn({ requestID, message: `|match call mail failed (the call stands) day=${day}: ${err instanceof Error ? err.message : String(err)}` });
            }
        }
        return mailed;
    }

    @Put('/events/:EventID/match/lineup')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ TeamMatchID, Starters, LineupShow }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42249), not in the squad (118197), a number (118198), a position (118199), too many starters (118200), not complete to show (118201), finished (118208).' })
    async lineup(@RequestID() requestID: string, @Param() p: EventIdParam, @Body() b: TeamMatchLineupDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id/match/lineup => validationOK' });
        const lines = b.Lines.map((l) => ({ MemberID: l.MemberID, Starter: l.Starter, Position: l.Position ?? '', ShirtNo: l.ShirtNo ?? null, Captain: l.Captain ?? 0 }));
        const d = (await this.svc.call(requestID, 'TeamMatchLineupSet', [uid(res), p.EventID, b.Date, JSON.stringify(lines), b.LineupShow]))['data'];
        const row = pickRow(d, 'lineup') ?? {};
        await this.changed(requestID, p.EventID, n(row['ClubID']), n(row['TeamMatchID']));
        res.json(row);
    }

    @Post('/events/:EventID/match/events')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ results [{ Idx, Result: new | same | refused, Code }], match { Status, OurScore, TheirScore, ScoreText, IsScorer } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42250), not the day yet (118203), cancelled (118204), more than 200 taps (118216).' })
    async taps(@RequestID() requestID: string, @Param() p: EventIdParam, @Body() b: TeamMatchTapsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST events/:id/match/events => validationOK' });
        const taps = b.Taps.map((t) => ({
            ClientID: t.ClientID, Kind: t.Kind, Side: t.Side ?? 'us', Period: t.Period ?? 0, Minute: t.Minute ?? null, MemberID: t.MemberID ?? null,
            InMemberID: t.InMemberID ?? null, Points: t.Points ?? 1, OwnGoal: t.OwnGoal ?? 0, UndoesClientID: t.UndoesClientID ?? null, TappedAt: tapAt(t.TappedAt),
        }));
        const ret = await this.svc.call(requestID, 'TeamMatchEventsSave', [uid(res), p.EventID, b.Date, b.TakeOver ?? 0, JSON.stringify(taps)]);
        const d = ret['data'];
        const match = pickRow(d, 'match') ?? {};
        this.notify.fanOut(requestID, ret);
        if (pickSet(d, 'results').some((r) => cellText(r['Result']) === 'new')) await this.changed(requestID, p.EventID, n(match['ClubID']), n(match['TeamMatchID']));
        res.json({ results: pickSet(d, 'results'), match });
    }

    @Put('/events/:EventID/match/result')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ match { Status, OurScore, TheirScore, ScoreText, ScoreSource } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42251), not the day yet (118203), cancelled (118204).' })
    async result(@RequestID() requestID: string, @Param() p: EventIdParam, @Body() b: TeamMatchResultDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT events/:id/match/result => validationOK' });
        const ret = await this.svc.call(requestID, 'TeamMatchResultSet', [uid(res), p.EventID, b.Date, b.Our ?? null, b.Their ?? null, b.Text ?? '', b.Clear ?? 0]);
        const match = pickRow(ret['data'], 'match') ?? {};
        this.notify.fanOut(requestID, ret);
        await this.changed(requestID, p.EventID, n(match['ClubID']), n(match['TeamMatchID']));
        res.json({ match });
    }

    /** The report to share outside the club: the public names only (consent), no child under the age limit named as a scorer. */
    @Get('/events/:EventID/match/report')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ text }' })
    async report(@RequestID() requestID: string, @Param() p: EventIdParam, @Query() q: TeamMatchReportQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET events/:id/match/report => validationOK' });
        const d = (await this.svc.call(requestID, 'TeamMatchReportGet', [uid(res), p.EventID, q.Date]))['data'];
        const m = pickRow(d, 'match') ?? {};
        const sport = sportRulesOf(cellText(m['SportCode']));
        const taps = pickSet(d, 'events').map((t) => ({ ...storedTap(t), TeamMatchID: n(m['TeamMatchID']) }));
        const squad: StatPlayer[] = pickSet(d, 'players').map((pl) => ({ TeamMatchID: n(m['TeamMatchID']), MemberID: n(pl['MemberID']), Starter: n(pl['Starter']) }));
        const sm: StatMatch = { TeamMatchID: n(m['TeamMatchID']), SportCode: sport.code, Periods: n(m['Periods']), PeriodMinutes: n(m['PeriodMinutes']), Status: cellText(m['Status']), HasTaps: n(m['HasTaps']), HasLineup: n(m['HasLineup']) };
        const appeared = new Set(matchLines(sm, squad, taps).filter((l) => l.apps > 0).map((l) => l.MemberID));
        const players: ReportPlayer[] = pickSet(d, 'players').map((pl) => ({
            MemberID: n(pl['MemberID']), Name: cellText(pl['Name']), Surname: cellText(pl['Surname']), ShirtNo: nOrNull(pl['ShirtNo']),
            Young: n(pl['Young']), Consent: n(pl['Consent']), Appeared: appeared.has(n(pl['MemberID'])) ? 1 : 0,
        }));
        const text = reportText({
            lang: q.Lang === 'en' ? 'en' : 'hr', day: cellText(m['Day']), clubName: cellText(m['ClubName']), teamName: cellText(m['TeamName']),
            opponent: cellText(m['Opponent']), venue: (cellText(m['Venue']) || 'home') as Venue, competition: cellText(m['Competition']),
            our: nOrNull(m['OurScore']), their: nOrNull(m['TheirScore']), scoreText: cellText(m['ScoreText']), sport, statsMinAge: n(m['StatsMinAge']) || 12,
            players, taps,
        });
        res.json({ text });
    }

    @Get('/clubs/:ClubID/matches')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { Board, StatsMinAge, ClubName }, groups [...], matches [...] }' })
    @ApiNotAcceptableResponse({ description: 'The window (42253 / 118210: at most 400 days), the feature (118192).' })
    async list(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: TeamMatchesQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/matches => validationOK' });
        const d = (await this.svc.call(requestID, 'ClubTeamMatchesList', [uid(res), p.ClubID, Number(q.GroupID ?? 0), q.From, q.To]))['data'];
        res.json({ my: pickRow(d, 'my') ?? {}, groups: pickSet(d, 'groups'), matches: pickSet(d, 'matches') });
    }

    private async season(requestID: string, userID: number, clubID: number, groupID: number): Promise<{ group: Row; matches: Row[]; table: ReturnType<typeof seasonTable>; record: ReturnType<typeof teamRecord> }> {
        const d = (await this.svc.call(requestID, 'ClubTeamMatchStats', [userID, clubID, groupID]))['data'];
        const matches = statMatches(d);
        const table = seasonTable(matches, statPlayers(d), statTaps(d), statMembers(d));
        return { group: pickRow(d, 'group') ?? {}, matches: pickSet(d, 'matches'), table, record: teamRecord(matches) };
    }

    /** A team's season for the coach: the record, every player BY SURNAME, the scorers at or over the age limit. */
    @Get('/clubs/:ClubID/matches/stats')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ group {...}, record { played, won, drawn, lost, scored, conceded }, players [...], scorers [...], matches [...] }' })
    async stats(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: TeamMatchStatsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/matches/stats => validationOK' });
        const s = await this.season(requestID, uid(res), p.ClubID, q.GroupID);
        res.json({ group: s.group, record: s.record, players: s.table.rows, scorers: s.table.scorers, matches: s.matches });
    }

    /** The season as CSV (UTF-8 with a BOM, ';'). Audited as matches.export (the club, the group, the count; never a name). */
    @Get('/clubs/:ClubID/matches/stats.csv')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The CSV, as an attachment; X-Rows = how many players.' })
    async statsFile(@RequestID() requestID: string, @Param() p: ClubIdParam, @Query() q: TeamMatchStatsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/matches/stats.csv => validationOK' });
        const actor = uid(res);
        const out = await this.audit.runAudited(requestID,
            { actorUserID: actor, action: 'matches.export', targetType: 'club', targetID: p.ClubID },
            async () => {
                const s = await this.season(requestID, actor, p.ClubID, q.GroupID);
                return { file: seasonCsv(s.table.rows, q.Lang === 'en' ? 'en' : 'hr'), rows: s.table.rows.length, name: seasonCsvName(cellText(s.group['Name']), cellText(s.group['SeasonName'])) };
            },
            (r) => ({ summary: `Matches of group #${String(q.GroupID)} of club #${String(p.ClubID)} exported: ${String(r.rows)} player(s)`, details: { clubID: p.ClubID, groupID: q.GroupID, rows: r.rows } }));
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', attachmentHeader(out.name));
        res.setHeader('X-Rows', String(out.rows));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Rows');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.end(out.file);
    }

    /**
     * A season's fixtures from a CSV (the console's Uvoz rasporeda): read here (parseFixturesCsv: every wrong cell named), checked and
     * made by the proc (the event form's checks per line, the duplicates skipped). Apply 0 = only what would happen. Made: audited.
     */
    @Post('/clubs/:ClubID/matches/import')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ errors [{ line, field }], rows [{ Line, Result: new | duplicate | refused, Code, EventID, StartLocal, Opponent }], made { New, Duplicates, Refused, Ready, Applied } }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42252), not a team\'s group (118213), more than 200 lines (118210).' })
    async importFixtures(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: TeamMatchImportDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/matches/import => validationOK' });
        const parsed = parseFixturesCsv(b.Csv);
        if (parsed.errors.length > 0) {
            res.json({ errors: parsed.errors, rows: [], made: { New: 0, Duplicates: 0, Refused: 0, Ready: 0, Applied: 0 } });
            return;
        }
        const rows = parsed.rows.map((r) => ({ Line: r.line, Date: r.date, Time: r.time, Minutes: r.minutes, Opponent: r.opponent, Venue: r.venue, Place: r.place, Competition: r.competition, MeetMinutes: r.meetMinutes }));
        const actor = uid(res);
        const run = async (): Promise<ReturnData> => this.svc.call(requestID, 'TeamMatchFixturesImport', [actor, p.ClubID, b.GroupID, JSON.stringify(rows), b.Apply ?? 0]);
        const ret = b.Apply === 1
            ? await this.audit.runAudited(requestID, { actorUserID: actor, action: 'matches.import', targetType: 'club', targetID: p.ClubID }, run,
                (r) => { const m = pickRow(r['data'], 'made') ?? {}; return { summary: `Fixtures of group #${String(b.GroupID)} imported: ${cellText(m['New'])} new, ${cellText(m['Duplicates'])} already there, ${cellText(m['Refused'])} refused`, details: { groupID: b.GroupID, made: m } }; })
            : await run();
        const made = pickRow(ret['data'], 'made') ?? {};
        if (n(made['New']) > 0) this.notify.afterClubChange(requestID, p.ClubID, 'events');
        res.json({ errors: [], rows: pickSet(ret['data'], 'rows'), made });
    }

    /** The age limit for goals per child and rankings: 12 to 18 (only stricter). The board; audited. */
    @Put('/clubs/:ClubID/matches/settings')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ ClubID, StatsMinAge }' })
    @ApiNotAcceptableResponse({ description: 'The DTO (42254), out of range (118215).' })
    async settings(@RequestID() requestID: string, @Param() p: ClubIdParam, @Body() b: TeamMatchSettingsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/matches/settings => validationOK' });
        const actor = uid(res);
        const row = await this.audit.runAudited(requestID, { actorUserID: actor, action: 'matches.settings', targetType: 'club', targetID: p.ClubID },
            async () => pickRow((await this.svc.call(requestID, 'ClubTeamMatchSettingsSet', [actor, p.ClubID, b.StatsMinAge]))['data'], 'settings') ?? {},
            () => ({ summary: `The matches' age limit of club #${String(p.ClubID)} set to ${String(b.StatsMinAge)}`, details: { statsMinAge: b.StatsMinAge } }));
        this.notify.afterClubChange(requestID, p.ClubID, 'matches');
        res.json(row);
    }
}
