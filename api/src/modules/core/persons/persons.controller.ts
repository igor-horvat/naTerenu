import { Response } from 'express';
import { Body, Controller, Delete, Get, HttpException, HttpStatus, Logger, Param, Post, Put, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { pickRow, pickSet } from '../../../common/database/resultSets';
import { INVITE_EXPIRES_DAYS, newInviteToken } from '../clubs/inviteToken';
import {
    AddChildDto, GuardianIdParam, GuardianInviteDecideDto, GuardianInviteDto, GuardianInviteIdParam, GuardianLevelDto,
    PersonIdParam, UpdatePersonDto,
} from './dto';
import { PersonsNotifyService } from './personsNotify.service';
import { PersonsService } from './persons.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * PERSONS AND GUARDIAN LINKS for the people in them (PLAN §2.1, §3.2 steps 4-5, §4.1 step 5; "Moja djeca"): my own
 * person, the children I am tied to, a child's other adults, the invitations, the levels.
 *
 * THERE IS NO FAMILY OR HOUSEHOLD (PLAN §8 decision 9): each adult is tied to each child separately, and two adults
 * of one child share only that child. NO AUTHORISATION IN HERE: every proc takes the caller's UserID from the token
 * and decides itself (PersonAccessCheck: own / full = guardian / helper). No route trusts a PersonID, a GuardianID or
 * a level from the request: a person that is not the caller's is "not found" (117301).
 *
 * Routes with a fixed word come before '/:PersonID', or the word would be read as one.
 */
@ApiTags('persons')
@ApiForbiddenResponse({ description: 'Not your person (117301), only a guardian may (117302), a guardian cannot remove another guardian (117304), no such link of a child of yours (117305).' })
@Controller('persons')
export class PersonsController {
    private readonly logger = new Logger(PersonsController.name);

    constructor(private readonly persons: PersonsService, private readonly notify: PersonsNotifyService) { }

    @Get('/')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ me: { PersonID, Name, Surname, BirthDate, Sex, HasPhoto }, children: [{ PersonID, Name, Surname, BirthDate, Sex, Age, HasPhoto, HasAccount, GuardianID, Relation, Level, Adults }] } -- my own person and the children I am tied to, in all clubs.' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET persons => validationOK' });
        const ret = await this.persons.mine(requestID, uid(res));
        res.json({ me: pickRow(ret['data'], 'me'), children: pickSet(ret['data'], 'children') });
    }

    /** "Add a child", before any club. Whoever adds a child is its first guardian (level full). */
    @Post('/children')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PersonID, GuardianID }' })
    @ApiNotAcceptableResponse({ description: 'Not a guardian\'s relation (117311 / 42058), no name, no or a future birth date, or 18 and over (117312), too many children (117316).' })
    async childAdd(@RequestID() requestID: string, @Body() body: AddChildDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST persons/children => validationOK' });
        const ret = await this.persons.childAdd(requestID, uid(res), body);
        const child = pickRow(ret['data'], 'child') ?? {};
        this.notify.afterOwnChange(requestID, uid(res), Number(child['PersonID'] ?? 0) || null);
        res.json(child);
    }

    // ---- guardian invitations -----------------------------------------------------------------------------------

    /** The invitations waiting for me (sent to my verified e-mail): I confirm or decline each. */
    @Get('/invites/received')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ received: [{ InviteID, Kind: guardian | own_account, Relation, Level, InviterName, Children, ExpiresAt }] }' })
    async invitesReceived(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET persons/invites/received => validationOK' });
        const ret = await this.persons.invitesMine(requestID, uid(res));
        res.json({ received: pickSet(ret['data'], 'received') });
    }

    /**
     * A GUARDIAN invites an e-mail for one or several of their children, with the relation and the level -- or a
     * child (from 16) to an own account. A helper cannot invite (117302). The link goes to the invitee's mailbox only.
     */
    @Post('/invites')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID, Kind, Relation, Level, HasAccount, ExpiresAt } -- never the link. HasAccount 1 = that address has an account: it got an alert and confirms in the app.' })
    @ApiNotAcceptableResponse({ description: 'No e-mail (117104), your own address (117308), a named child already has 6 adults (117303), that account is already tied to every named child (117306), under 16 or no birth date (117307), the child has an account already (117314), not one child for an own account / a bad list (117309), unknown relation or level (117311).' })
    async inviteCreate(@RequestID() requestID: string, @Body() body: GuardianInviteDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST persons/invites => validationOK' });
        if ((body.Kind ?? 'guardian') === 'guardian' && !body.Relation) throw new HttpException('42062', HttpStatus.NOT_ACCEPTABLE);
        const { token, hash } = newInviteToken();
        const ret = await this.persons.inviteCreate(requestID, uid(res), body, hash, INVITE_EXPIRES_DAYS);
        res.json(await this.notify.afterInvite(requestID, ret, token));
    }

    /** "An existing account gets an alert and confirms": only the account whose verified e-mail is the invitation's. */
    @Post('/invites/:InviteID/decide')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID, Kind, Accepted, Attached }' })
    @ApiNotAcceptableResponse({ description: 'No such invitation for you (117101), your e-mail is not verified (117104), every child is full (117303), under 16 (117307), the child has an account (117314), your account is already a parent or a child (117315).' })
    async inviteDecide(
        @RequestID() requestID: string, @Param() param: GuardianInviteIdParam, @Body() body: GuardianInviteDecideDto, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST persons/invites/:id/decide => validationOK' });
        const ret = await this.persons.inviteDecide(requestID, uid(res), param.InviteID, body.Accept);
        this.notify.fanOut(requestID, ret);
        this.notify.afterOwnChange(requestID, uid(res), null);
        res.json(pickRow(ret['data'], 'result'));
    }

    /** Take a pending invitation back: whoever sent it, or a guardian of one of its children. */
    @Delete('/invites/:InviteID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID }' })
    @ApiNotAcceptableResponse({ description: 'No such pending invitation of yours (117101).' })
    async inviteRevoke(@RequestID() requestID: string, @Param() param: GuardianInviteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE persons/invites/:id => validationOK' });
        const ret = await this.persons.inviteRevoke(requestID, uid(res), param.InviteID);
        res.json(pickRow(ret['data'], 'revoked'));
    }

    // ---- guardian links -----------------------------------------------------------------------------------------

    /** A guardian changes a helper's level (or relation). Never a guardian's, never their own. */
    @Put('/guardians/:GuardianID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GuardianID, PersonID, Level, Relation }' })
    @ApiNotAcceptableResponse({ description: 'A guardian\'s level is not changed here (117313), unknown level or relation (117311).' })
    async guardianLevel(
        @RequestID() requestID: string, @Param() param: GuardianIdParam, @Body() body: GuardianLevelDto, @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT persons/guardians/:id => validationOK' });
        const ret = await this.persons.guardianLevelSet(requestID, uid(res), param.GuardianID, body);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'changed') ?? {};
        res.json({ GuardianID: row['GuardianID'], PersonID: row['PersonID'], Level: row['Level'], Relation: row['Relation'] });
    }

    /** End a link: myself, or (a guardian) a helper. A guardian cannot remove another guardian. */
    @Delete('/guardians/:GuardianID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ GuardianID, PersonID, Self, PersonErased } -- PersonErased 1 = that was the child\'s last guardian and nothing else pointed at the child: it is erased.' })
    async guardianRemove(@RequestID() requestID: string, @Param() param: GuardianIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE persons/guardians/:id => validationOK' });
        const ret = await this.persons.guardianRemove(requestID, uid(res), param.GuardianID);
        const row = await this.notify.afterRemove(requestID, ret, uid(res));
        res.json({ GuardianID: row['GuardianID'], PersonID: row['PersonID'], Self: row['Self'], PersonErased: row['PersonErased'] });
    }

    // ---- one person ---------------------------------------------------------------------------------------------

    /** One person I may act for, with the child's other adults BY NAME AND RELATION ONLY. */
    @Get('/:PersonID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ person: { PersonID, Name, Surname, BirthDate, Sex, Age, HasPhoto, HasAccount, MyLevel: own | full | helper }, adults: [{ GuardianID, Name, Surname, Relation, Level, IsMe }], invites: [...] } -- adults never carry an e-mail, a phone, a UserID or their other children; invites only for a guardian.' })
    async get(@RequestID() requestID: string, @Param() param: PersonIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET persons/:id => validationOK' });
        const ret = await this.persons.get(requestID, uid(res), param.PersonID);
        res.json({ person: pickRow(ret['data'], 'person'), adults: pickSet(ret['data'], 'adults'), invites: pickSet(ret['data'], 'invites') });
    }

    /** Change a person: a guardian for the child; the person themself for the birth date and sex. */
    @Put('/:PersonID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ PersonID }' })
    @ApiNotAcceptableResponse({ description: 'A bad name or birth date (117312).' })
    async update(@RequestID() requestID: string, @Param() param: PersonIdParam, @Body() body: UpdatePersonDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT persons/:id => validationOK' });
        const ret = await this.persons.update(requestID, uid(res), param.PersonID, body);
        this.notify.afterOwnChange(requestID, uid(res), param.PersonID);
        res.json(pickRow(ret['data'], 'person'));
    }
}
