/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, ParseIntPipe, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNotAcceptableResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

import { RequestID, Roles } from '../../../common/decorators';
import { pickRow, pickSet } from '../../../common/database/resultSets';
import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { PushService } from '../../../common/push/push.service';
import { AuditService } from './audit.service';
import { MAIL_KINDS, type MailKind } from '../../../common/mails/mailLog';

/** A new display name for a language or a theme. */
export class RefNameDto {
    @IsString({ message: '115210' })
    @MinLength(1, { message: '115210' })
    @MaxLength(50, { message: '115210' })
    Name!: string;
}

const NOTIFICATION_STATES = ['', 'unread', 'read', 'deleted', 'live'];

/** { rows, total } from a proc that answers the page, then { TotalCount }. Empty sets are kept (mysql2.db.service). */
const page = (ret: ReturnData): { rows: unknown[]; total: number } => {
    const data = ret['data'];
    const count = (data[1]?.[0] as { TotalCount?: number } | undefined)?.TotalCount;
    return { rows: data[0] ?? [], total: Number(count ?? 0) };
};

const clampLimit = (limit?: string): number => Math.min(Math.max(Number(limit) || 50, 1), 200);
const clampOffset = (offset?: string): number => Math.max(Number(offset) || 0, 0);

/**
 * The console's platform screens (2026-10-13, ported from busLineApi's AdminController):
 * the dashboard and its trends, the notifications every user was sent, registered push devices, and the lookup tables. Staff only, in the decorator and
 * again in every proc (115203). Writes are audited.
 */
@ApiTags('admin')
@Controller('admin')
export class AdminPlatformController {
    private readonly logger = new Logger(AdminPlatformController.name);

    constructor(
        private readonly db: DatabaseService,
        private readonly audit: AuditService,
        private readonly push: PushService,
    ) { }

    private call(requestID: string, sql: string, params: unknown[]): Promise<ReturnData> {
        return this.db.procedureExecute(requestID, sql, params);
    }

    // ==== dashboard =====================================================================

    /** Home in one call: platform counters and the queue of things waiting for a person. */
    @Get('/dashboard')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ kpi, attention: [{ Severity 1|2|3, Kind, Title, Detail, Link, Since }] }' })
    async dashboard(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/dashboard => validationOK' });
        const ret = await this.call(requestID, 'CALL AdminDashboard(?)', [Number(res.locals.decoded.userID)]);
        res.json({ kpi: pickRow(ret['data'], 'kpi'), attention: pickSet(ret['data'], 'attention') });
    }

    /**
     * Daily counts for the dashboard charts: sign-ups, logins, alerts, clubs, roles, children. SPARSE --
     * a day with nothing is absent and the console fills the zero.
     */
    @Get('/timeseries')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'days', required: false, description: '7..730, default 30.' })
    @ApiOkResponse({ description: '{ days, rows: [{ Series, Day YYYY-MM-DD, N }] }' })
    async timeSeries(@RequestID() requestID: string, @Res() res: Response, @Query('days') days?: string): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/timeseries => validationOK' });
        const useDays = Math.min(Math.max(Number(days) || 30, 7), 730);
        const ret = await this.call(requestID, 'CALL AdminTimeSeries(?,?)', [Number(res.locals.decoded.userID), useDays]);
        res.json({ days: useDays, rows: pickSet(ret['data'], 'series') });
    }

    // ==== notifications & push ==========================================================

    /**
     * Every alert row on the platform. `Notifications` is the durable half of the alert
     * system -- what the app lists on its next open or poll -- so this answers "was the
     * user told?", which NotificationsGet (scoped to the caller) never could.
     */
    @Get('/notifications')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'q', required: false, description: 'Message text or recipient e-mail.' })
    @ApiQuery({ name: 'type', required: false })
    @ApiQuery({ name: 'state', required: false, description: 'unread | read | deleted | live' })
    @ApiQuery({ name: 'userID', required: false })
    @ApiOkResponse({ description: '{ rows, total, limit, offset }' })
    async notifications(
        @RequestID() requestID: string, @Res() res: Response,
        @Query('q') q?: string, @Query('type') type?: string, @Query('state') state?: string,
        @Query('userID') userID?: string, @Query('limit') limit?: string, @Query('offset') offset?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/notifications => validationOK' });
        const useLimit = clampLimit(limit);
        const useOffset = clampOffset(offset);
        const ret = await this.call(requestID, 'CALL AdminNotificationsList(?,?,?,?,?,?,?)', [
            Number(res.locals.decoded.userID), (q ?? '').trim().slice(0, 100),
            /^[a-z_]{0,30}$/.test(type ?? '') ? (type ?? '') : '',
            NOTIFICATION_STATES.includes(state ?? '') ? (state ?? '') : '',
            Math.max(Number(userID) || 0, 0), useLimit, useOffset,
        ]);
        res.json({ ...page(ret), limit: useLimit, offset: useOffset });
    }

    /** Registered devices; the token value is masked by the proc. */
    @Get('/push-tokens')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'userID', required: false, description: '0 / absent = every device.' })
    @ApiOkResponse({ description: '{ rows } -- owner, platform, version, staleness, TokenMasked, Expo.' })
    async pushTokens(@RequestID() requestID: string, @Res() res: Response, @Query('userID') userID?: string): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/push-tokens => validationOK' });
        const ret = await this.call(requestID, 'CALL AdminPushTokensList(?,?)', [Number(res.locals.decoded.userID), Math.max(Number(userID) || 0, 0)]);
        res.json({ rows: (ret['data'])[0] ?? [] });
    }

    /** Removes one token; the app registers a new one on its next launch. Audited. */
    @Delete('/push-tokens/:TokenID')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'The removed row (masked) and TokensLeft for its owner.' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such token (115208).' })
    async pushTokenDelete(
        @RequestID() requestID: string, @Param('TokenID', ParseIntPipe) tokenID: number, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE admin/push-tokens/:TokenID => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const row = await this.audit.runAudited(requestID,
            { actorUserID, action: 'push.token.delete', targetType: 'user', targetID: 0 },
            async () => pickRow((await this.call(requestID, 'CALL AdminPushTokenDelete(?,?)', [actorUserID, tokenID]))['data'], 'result') as
                { Platform?: string; TokenMasked?: string; UserID?: number; TokensLeft?: number } | null,
            (r) => ({
                summary: `Removed ${r?.Platform ?? '?'} push token ${r?.TokenMasked ?? ''} of #${String(r?.UserID ?? '?')}; ${String(r?.TokensLeft ?? 0)} left`,
                details: r ?? undefined,
            }));
        res.json(row);
    }

    /**
     * Sends a test push to the token's OWNER -- every device they registered, since that is
     * the unit PushService works in. Awaited: a fire-and-forget test tells the operator
     * nothing. "Sent" = handed to Expo; delivery is the OS's decision.
     */
    @Post('/push-tokens/:TokenID/test')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ UserID, Email, Platform, Devices }' })
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such token (115208).' })
    async pushTokenTest(
        @RequestID() requestID: string, @Param('TokenID', ParseIntPipe) tokenID: number, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST admin/push-tokens/:TokenID/test => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const result = await this.audit.runAudited(requestID,
            { actorUserID, action: 'push.token.test', targetType: 'user', targetID: 0 },
            async () => {
                const list = await this.call(requestID, 'CALL AdminPushTokensList(?,?)', [actorUserID, 0]);
                const rows = ((list['data'])[0] ?? []) as Array<{ UserDeviceTokenID: number; UserID: number; Email: string | null; Platform: string }>;
                const row = rows.find((r) => Number(r.UserDeviceTokenID) === tokenID);
                if (!row) throw new HttpException('115208', HttpStatus.NOT_ACCEPTABLE);
                const ownerID = Number(row.UserID);
                await this.push.notify(requestID, {
                    userIDs: [ownerID],
                    title: 'Na Terenu',
                    body: 'Test notification from the admin console. Nothing is wrong — somebody is checking that push works.',
                    data: { kind: 'admin_test' },
                });
                return { UserID: ownerID, Email: row.Email, Platform: row.Platform, Devices: rows.filter((r) => Number(r.UserID) === ownerID).length };
            },
            (r) => ({ summary: `Test push sent to #${String(r.UserID)} (${String(r.Devices)} device(s))`, details: { userID: r.UserID, devices: r.Devices } }));
        res.json(result);
    }

    // ==== mail log (DB 29) ===============================================================

    /**
     * Every transactional mail the API tried to send: sent, failed or suppressed. The body
     * is a 400-character preview; one-shot links were stripped when the row was written.
     * "Sent" means the SMTP server accepted it -- nothing downstream reports back, so no
     * row is proof of delivery.
     */
    @Get('/mail-log')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiQuery({ name: 'q', required: false, description: 'Recipient, subject or body.' })
    @ApiQuery({ name: 'kind', required: false, description: MAIL_KINDS.join(' | ') })
    @ApiQuery({ name: 'status', required: false, description: 'sent | failed | suppressed' })
    @ApiQuery({ name: 'userID', required: false })
    @ApiQuery({ name: 'from', required: false, description: 'YYYY-MM-DD' })
    @ApiQuery({ name: 'to', required: false, description: 'YYYY-MM-DD' })
    @ApiOkResponse({ description: '{ rows, total, limit, offset }' })
    async mailLog(
        @RequestID() requestID: string, @Res() res: Response,
        @Query('q') q?: string, @Query('kind') kind?: string, @Query('status') status?: string,
        @Query('userID') userID?: string, @Query('from') from?: string, @Query('to') to?: string,
        @Query('limit') limit?: string, @Query('offset') offset?: string,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/mail-log => validationOK' });
        const useLimit = clampLimit(limit);
        const useOffset = clampOffset(offset);
        // Only a full date reaches the proc; anything else is "no bound", never 0000-00-00.
        const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
        const ret = await this.call(requestID, 'CALL AdminMailLogList(?,?,?,?,?,?,?,?,?)', [
            Number(res.locals.decoded.userID), (q ?? '').trim().slice(0, 100),
            MAIL_KINDS.includes(kind as MailKind) ? kind : '',
            ['sent', 'failed', 'suppressed'].includes(status ?? '') ? status : '',
            Math.max(Number(userID) || 0, 0), day(from), day(to), useLimit, useOffset,
        ]);
        res.json({ ...page(ret), limit: useLimit, offset: useOffset });
    }

    // ==== reference data ================================================================

    /** Languages and themes, each with how many accounts use it. */
    @Get('/ref-data')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ languages, themes }' })
    async refData(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/ref-data => validationOK' });
        const ret = await this.call(requestID, 'CALL AdminRefData(?)', [Number(res.locals.decoded.userID)]);
        res.json({ languages: pickSet(ret['data'], 'languages'), themes: pickSet(ret['data'], 'themes') });
    }

    /** Renames a language. The name only: its ISO is a locale file bundled into each app. */
    @Put('/ref-data/language/:id')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such language (115209), empty name (115210).' })
    async languageSet(
        @RequestID() requestID: string, @Param('id', ParseIntPipe) id: number, @Body() body: RefNameDto, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT admin/ref-data/language/:id => validationOK' });
        res.json(await this.rename(requestID, Number(res.locals.decoded.userID), 'Language', id, body.Name));
    }

    /** Renames a theme. The name only: the apps read ThemeID positionally. */
    @Put('/ref-data/theme/:id')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiNotAcceptableResponse({ description: 'Not staff (115203), no such theme (115209), empty name (115210).' })
    async themeSet(
        @RequestID() requestID: string, @Param('id', ParseIntPipe) id: number, @Body() body: RefNameDto, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT admin/ref-data/theme/:id => validationOK' });
        res.json(await this.rename(requestID, Number(res.locals.decoded.userID), 'Theme', id, body.Name));
    }

    private rename(requestID: string, actorUserID: number, kind: 'Language' | 'Theme', id: number, name: string): Promise<unknown> {
        return this.audit.runAudited(requestID,
            { actorUserID, action: `refdata.${kind.toLowerCase()}.set`, targetType: 'system', targetID: id },
            async () => ((await this.call(requestID, `CALL Admin${kind}Set(?,?,?)`, [actorUserID, id, name.trim()]))['data'])[0]?.[0] ?? null,
            (r) => {
                const row = (r ?? {}) as { NameBefore?: string };
                return { summary: `${kind} ${String(id)}: "${row.NameBefore ?? ''}" → "${name.trim()}"`, details: { id, before: row.NameBefore ?? null, after: name.trim() } };
            });
    }
}
