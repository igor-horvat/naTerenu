/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Response } from 'express';
import { Body, Controller, Get, Logger, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { pickRow, pickSet } from '../../../common/database/resultSets';
import { AuditService } from '../audit/audit.service';
import { AnnouncementsService } from './announcements.service';
import { AnnouncementSaveDto } from './dto/announcements.dto';

/**
 * Announcements (DB 25, devel-PLAN 3B.1).
 *
 *   GET /announcements/current   every signed-in user: the Home card, or null
 *   GET /admin/announcements     staff: every announcement with its texts
 *   PUT /admin/announcements     staff: create or change one (audited)
 *
 * Every signed-in account sees the current one, whatever it has bought.
 */
@ApiTags('announcements')
@Controller()
export class AnnouncementsController {
    private readonly logger = new Logger(AnnouncementsController.name);

    constructor(private readonly announcements: AnnouncementsService, private readonly audit: AuditService) { }

    @Get('/announcements/current')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcement: { AnnouncementID, LinkTarget, StartsAt, EndsAt, LangISO, Title, Body } | null }' })
    async current(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET announcements/current => validationOK' });
        const ret = await this.announcements.current(requestID, Number(res.locals.decoded.userID));
        res.json({ announcement: pickRow(ret['data'], 'announcement') });
    }

    @Get('/admin/announcements')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ announcements: [...], texts: [...] } -- newest first.' })
    async adminList(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET admin/announcements => validationOK' });
        const ret = await this.announcements.adminList(requestID, Number(res.locals.decoded.userID));
        res.json({ announcements: pickSet(ret['data'], 'announcements'), texts: pickSet(ret['data'], 'texts') });
    }

    @Put('/admin/announcements')
    @Roles('admin')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ AnnouncementID } of the announcement saved.' })
    async adminSave(@RequestID() requestID: string, @Body() body: AnnouncementSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT admin/announcements => validationOK' });
        const actorUserID = Number(res.locals.decoded.userID);
        const ret = await this.audit.runAudited(
            requestID,
            { actorUserID, action: 'announcement.save', targetType: 'announcement', targetID: body.AnnouncementID ?? 0 },
            () => this.announcements.adminSave(requestID, actorUserID, body),
            (r) => {
                const id = Number(pickRow(r['data'], 'saved')?.['AnnouncementID'] ?? 0);
                return {
                    summary: `${body.AnnouncementID ? 'changed' : 'created'} announcement ${id}`
                        + ` (${body.IsActive === 1 ? 'active' : 'inactive'}, ${body.Texts.map((t) => t.LangISO).join('/')})`,
                    details: { ...body, AnnouncementID: id },
                };
            },
        );
        res.json({ AnnouncementID: Number(pickRow(ret['data'], 'saved')?.['AnnouncementID'] ?? 0) });
    }
}
