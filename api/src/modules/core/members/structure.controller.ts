import { Response } from 'express';
import { Body, Controller, Get, HttpCode, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { pickRow, pickSet } from '../../../common/database/resultSets';
import { ClubsNotifyService } from '../clubs/clubsNotify.service';
import { ClubIdParam } from '../clubs/dto';
import { ClubGroupParam, ClubSeasonParam, GroupCoachesDto, GroupDto, GroupsQuery, NewSeasonDto, SeasonDto } from './dto';
import { MembersService } from './members.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * A CLUB'S STRUCTURE (PLAN §4.1 step 1; task 08): seasons (one current), groups with their place and coaches, and
 * "Nova sezona". The president and the secretary write; a coach and a team manager read their own groups.
 *
 * NO AUTHORISATION IN HERE: every proc takes the caller's UserID from the token and asks ClubAccessGet; the ClubID in
 * the path is checked there, and a club that is not the caller's is "not found" (117001, a 403). The sports (sections)
 * and the places are ClubsController's (task 07).
 */
@ApiTags('structure')
@ApiForbiddenResponse({ description: 'No role in that club that allows it (117001 not yours, 117002 not allowed).' })
@Controller('clubs')
export class StructureController {
    private readonly logger = new Logger(StructureController.name);

    constructor(private readonly members: MembersService, private readonly notify: ClubsNotifyService) { }

    /** The groups of a season (SeasonID absent or 0 = the current one) with their coaches and how many members are in each. */
    @Get('/:ClubID/groups')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ season: { SeasonID, Name, StartDate, EndDate, IsCurrent } | null, groups: [{ GroupID, GroupKey, SeasonID, SectionID, Sport, Name, BornFrom, BornTo, PlaceID, PlaceName, TakesNewMembers, Active, MemberCount, HasMinors, IsMine }], coaches: [{ GroupID, ClubRoleID, UserID, Name, Surname, Role, Kind }], my } -- a coach and a team manager get only their own groups.' })
    @ApiNotAcceptableResponse({ description: 'No such season of this club (117019).' })
    async groups(@RequestID() requestID: string, @Param() param: ClubIdParam, @Query() query: GroupsQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/groups => validationOK' });
        const d = (await this.members.groups(requestID, uid(res), param.ClubID, query.SeasonID ?? 0))['data'];
        res.json({ season: pickRow(d, 'season'), groups: pickSet(d, 'groups'), coaches: pickSet(d, 'coaches'), my: pickRow(d, 'my') });
    }

    @Post('/:ClubID/groups')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GroupID, SeasonID }' })
    @ApiNotAcceptableResponse({ description: 'No name or born-from after born-to (42082, 117508), that name is in the season (117509), no season yet (117510), a sport / place / season that is not the club\'s (117019), closed (117003), paused (117004).' })
    async groupAdd(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: GroupDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/groups => validationOK' });
        const ret = await this.members.groupSave(requestID, uid(res), param.ClubID, 0, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'structure');
        res.json(pickRow(ret['data'], 'group'));
    }

    @Put('/:ClubID/groups/:GroupID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GroupID, SeasonID }' })
    @ApiNotAcceptableResponse({ description: 'No such group of this club (117019), 42082, 117508, 117509, switched off while members are in it (117517).' })
    async groupUpdate(@RequestID() requestID: string, @Param() param: ClubGroupParam, @Body() body: GroupDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/groups/:id => validationOK' });
        const ret = await this.members.groupSave(requestID, uid(res), param.ClubID, param.GroupID, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'structure');
        res.json(pickRow(ret['data'], 'group'));
    }

    /** A group's coaches, main and assistant: club roles that exist (a new coach is invited on "Uloge"). */
    @Put('/:ClubID/groups/:GroupID/coaches')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GroupID, ClubID }' })
    @ApiNotAcceptableResponse({ description: 'A role that is not an active coach / team-manager role of this club (42083, 117514), no such group (117019).' })
    async groupCoaches(@RequestID() requestID: string, @Param() param: ClubGroupParam, @Body() body: GroupCoachesDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/groups/:id/coaches => validationOK' });
        const d = (await this.members.groupCoachesSet(requestID, uid(res), param.GroupID, body.Coaches))['data'];
        const group = pickRow(d, 'group') ?? {};
        const clubID = Number(group['ClubID'] ?? 0);
        // Whoever gained or lost the group reads their clubs again ("Klub" mode lists a coach's groups).
        for (const u of pickSet(d, 'affected')) this.notify.afterOwnChange(requestID, Number(u['UserID'] ?? 0), clubID);
        this.notify.afterClubChange(requestID, clubID, 'structure');
        res.json(group);
    }

    @Post('/:ClubID/seasons')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SeasonID, IsCurrent } -- an EMPTY season (a club\'s first is current by itself). The copy of last season is POST .../seasons/new.' })
    @ApiNotAcceptableResponse({ description: 'No name or the end is not after the start (42081, 117506), that name is there (117507), closed (117003), paused (117004).' })
    async seasonAdd(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: SeasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/seasons => validationOK' });
        const ret = await this.members.seasonSave(requestID, uid(res), param.ClubID, 0, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'structure');
        res.json(pickRow(ret['data'], 'season'));
    }

    /**
     * "Nova sezona", THE PREVIEW: what POST .../seasons/new would do -- the groups it copies with their new age limits,
     * and where every member goes. Nothing is written.
     */
    @Post('/:ClubID/seasons/new/preview')
    @HttpCode(200)
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ season: { SeasonID: 0, Name, StartDate, EndDate, FromSeasonID, FromName, YearsShift, MoveByAge, Applied: 0 }, groups: [{ OldGroupID, NewGroupID: null, Name, Sport, BornFrom, BornTo, Members }], moves: [{ MemberID, MemberNo, Name, Surname, BirthDate, FromGroup, ToGroup, Kind: up | stay, Reason: "" | noBirthDate | noAgeGroup }] }' })
    @ApiNotAcceptableResponse({ description: '42081, 117506 (also: the start is not after the current season\'s), 117507, no current season to copy (117510).' })
    async seasonNewPreview(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: NewSeasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/seasons/new/preview => validationOK' });
        const d = (await this.members.seasonNew(requestID, uid(res), param.ClubID, body, 0))['data'];
        res.json({ season: pickRow(d, 'season'), groups: pickSet(d, 'groups'), moves: pickSet(d, 'moves') });
    }

    /**
     * "Nova sezona": copies the current season's active groups by their group key (with the coaches and the age limits
     * moved on), moves the members (by age when asked; the history is kept) and makes the new season the current one.
     */
    @Post('/:ClubID/seasons/new')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'As the preview, with season.SeasonID, groups[].NewGroupID and Applied: 1.' })
    @ApiNotAcceptableResponse({ description: '42081, 117506, 117507, 117510, closed (117003), paused (117004).' })
    async seasonNew(@RequestID() requestID: string, @Param() param: ClubIdParam, @Body() body: NewSeasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/:id/seasons/new => validationOK' });
        const d = (await this.members.seasonNew(requestID, uid(res), param.ClubID, body, 1))['data'];
        this.notify.afterClubChange(requestID, param.ClubID, 'structure');
        res.json({ season: pickRow(d, 'season'), groups: pickSet(d, 'groups'), moves: pickSet(d, 'moves') });
    }

    @Put('/:ClubID/seasons/:SeasonID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ SeasonID, IsCurrent }' })
    @ApiNotAcceptableResponse({ description: 'No such season of this club (117019), 42081, 117506, 117507.' })
    async seasonUpdate(@RequestID() requestID: string, @Param() param: ClubSeasonParam, @Body() body: SeasonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/:id/seasons/:id => validationOK' });
        const ret = await this.members.seasonSave(requestID, uid(res), param.ClubID, param.SeasonID, body);
        this.notify.afterClubChange(requestID, param.ClubID, 'structure');
        res.json(pickRow(ret['data'], 'season'));
    }
}
