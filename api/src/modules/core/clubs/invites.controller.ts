import { Response } from 'express';
import { Body, Controller, Delete, Get, Logger, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { Public, RequestID, Roles } from '../../../common/decorators';
import { pickRow } from '../../../common/database/resultSets';
import { LEGAL_VERSIONS } from '../../../common/legal/legalVersions';
import { langIDOfLocale } from '../../../common/misc/languages';
import { kriptiraj, salt } from '../../../common/misc/stuff';
import { inviteTokenHash } from './inviteToken';
import { InviteAcceptDto } from '../members/dto/claims.dto';
import { InviteIdParam, InviteSignUpDto, InviteTokenParam } from './dto';
import { ClubsNotifyService } from './clubsNotify.service';
import { ClubsService } from './clubs.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/** Per address, per minute: what a page does on open, and the few writes after it. */
const READ_PER_MINUTE = 30;
const WRITE_PER_MINUTE = 10;

/**
 * Invitations by link: <web>/invite/<token> (PLAN §1.5, §3.1, §3.2; iZgrada's routes). ONE LINK SHAPE for a club role
 * (Invites) and for a guardian link or a child's own account (GuardianInvites): the token's hash is looked up in both.
 *
 * The token in the path is the invitee's only key. It is hashed here and only the hash reaches the procs; the access
 * log replaces it with *** (startEnd.middleware). The public routes are rate-limited per address (ThrottlerGuard,
 * 117111). Unknown, used, revoked and expired are the same 117101. IT ATTACHES ONLY ON A VERIFIED E-MAIL: the
 * no-session sign-up proves the address (the token was mailed to it); accepting signed in works only for the account
 * whose verified e-mail is the invitation's (117103 otherwise). Never by phone. A child's own account only from 16.
 */
@ApiTags('invites')
@ApiForbiddenResponse({ description: 'Not allowed to revoke it (117106).' })
@Controller('invites')
@UseGuards(ThrottlerGuard)
export class InvitesController {
    private readonly logger = new Logger(InvitesController.name);

    constructor(private readonly clubs: ClubsService, private readonly notify: ClubsNotifyService) { }

    /** Revoke a CLUB-ROLE invitation by id: whoever sent it, the president, the secretary (a coach's, a team manager's). */
    @Delete('/id/:InviteID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ InviteID }' })
    @ApiNotAcceptableResponse({ description: 'No such pending invitation (117101).' })
    async revoke(@RequestID() requestID: string, @Param() param: InviteIdParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE invites/id/:id => validationOK' });
        const ret = await this.clubs.inviteRevoke(requestID, uid(res), param.InviteID, 0);
        const row = pickRow(ret['data'], 'revoked') ?? {};
        this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'roles');
        res.json({ InviteID: row['InviteID'] });
    }

    /** What the site's page shows before anybody signs in. No session; throttled. */
    @Get('/:Token')
    @Public()
    @Throttle({ default: { limit: READ_PER_MINUTE, ttl: 60_000 } })
    @ApiOkResponse({ description: '{ Kind: club_role | member | guardian | own_account, ClubName, ClubCity, Role, GroupNames, Children, Relation, Level, Email, EmailHasAccount, InviterFirstName, ExpiresAt, Blocked }' })
    @ApiNotAcceptableResponse({ description: 'Not a valid invitation (117101), not a token (42029).' })
    @ApiTooManyRequestsResponse({ description: 'Too many requests (117111).' })
    async read(@RequestID() requestID: string, @Param() param: InviteTokenParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET invites/:token => validationOK' });
        const ret = await this.clubs.inviteGet(requestID, inviteTokenHash(param.Token));
        res.json(pickRow(ret['data'], 'invite'));
    }

    /** Signed in: the invitation attaches to the caller IF the caller's verified e-mail is its address. Once. */
    @Post('/:Token/accept')
    @Roles('user')
    @ApiBearerAuth()
    @Throttle({ default: { limit: WRITE_PER_MINUTE, ttl: 60_000 } })
    @ApiOkResponse({ description: '{ Kind: club_role | member | guardian | own_account, ClubID, ClubName, Role, Attached, MemberID }. Body (a club\'s claim invitation only): { Relation: mother | father | legal_guardian, PersonID: a child of mine it is }.' })
    @ApiNotAcceptableResponse({ description: 'Not a valid invitation (117101), for another e-mail (117103), a claim\'s refusals (117541-117547, 117553, 117009), your e-mail is not verified (117104), the club is closed (117003) or paused (117004), every child is full (117303), under 16 (117307), the child has an account (117314), your account is already a parent or a child (117315).' })
    async accept(@RequestID() requestID: string, @Param() param: InviteTokenParam, @Body() body: InviteAcceptDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST invites/:token/accept => validationOK' });
        const ret = await this.clubs.inviteAccept(requestID, uid(res), inviteTokenHash(param.Token), body?.Relation ?? '', body?.PersonID ?? 0);
        this.notify.fanOut(requestID, ret);
        const row = pickRow(ret['data'], 'result') ?? {};
        // A claim (Kind member): the club's console shows the record as claimed at once.
        if (row['Kind'] === 'member') this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }

    /**
     * No session: name, password and the two consents (phone optional). The token was mailed to the address, so it
     * proves it -- the account is created VERIFIED and the invitation attaches (a club role with any other pending
     * one for that address; a guardian's links; a child's own account to the existing person, from 16 only). Then the
     * person signs in as anybody does.
     */
    @Post('/:Token/signup')
    @Public()
    @Throttle({ default: { limit: WRITE_PER_MINUTE, ttl: 60_000 } })
    @ApiOkResponse({ description: '{ UserID, Email, Kind, ClubID, Attached }' })
    @ApiNotAcceptableResponse({ description: 'Not a valid invitation (117101), the address has an account -- sign in and accept (117102), the club is closed (117003) or paused (117004), under 16 (117307), password (40102), consent (115663).' })
    @ApiTooManyRequestsResponse({ description: 'Too many requests (117111).' })
    async signUp(@RequestID() requestID: string, @Param() param: InviteTokenParam, @Body() body: InviteSignUpDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST invites/:token/signup => validationOK' });
        const newSalt = salt(20);
        const ret = await this.clubs.inviteSignUp(
            requestID, inviteTokenHash(param.Token), kriptiraj(body.Password + newSalt), newSalt, body.Name, body.Surname ?? '', body.Phone ?? '',
            // What is RECORDED is the version published now, never one the client names.
            { privacy: LEGAL_VERSIONS.privacy, terms: LEGAL_VERSIONS.terms, appName: body.AppName ?? 'web', locale: body.Locale ?? '' },
            langIDOfLocale(body.Locale), body.Relation ?? '',
        );
        const row = pickRow(ret['data'], 'result') ?? {};
        if (row['Kind'] === 'member') this.notify.afterClubChange(requestID, Number(row['ClubID'] ?? 0), 'members');
        res.json(row);
    }
}
