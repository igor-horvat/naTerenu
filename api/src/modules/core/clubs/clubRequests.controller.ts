import { Response } from 'express';
import { Body, Controller, Get, HttpException, HttpStatus, Logger, Param, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNotAcceptableResponse, ApiOkResponse, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { cellText, pickRow, pickSet } from '../../../common/database/resultSets';
import { AccountRateLimit } from './accountRateLimit';
import { slugOf } from './clubRules';
import { ClubRequestDto, RnoLookupParam } from './dto';
import { ClubsService } from './clubs.service';
import { LOOKUPS_PER_MINUTE, legalFormOfRno } from './onboardingRules';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * THE CLUB REQUEST (PLAN §3.1 steps 1-3; task 07): how a club gets into Na Terenu. Any signed-in account looks its
 * club up by OIB in our copy of the RNO register, sends the request (the looked-up or typed data, the tax profile,
 * the role it holds; it uploads nothing) and sees its status. Our admin approves or refuses in the console
 * (clubsOnboardingAdmin.controller.ts). The app's screen is `/prijava-kluba` (the site's "Prijavite klub" links there).
 *
 * The lookup is limited PER ACCOUNT (10 a minute, 117032): the register is public, but nobody walks it through us.
 * Nothing from a body is logged.
 */
@ApiTags('club-requests')
@Controller('club-requests')
export class ClubRequestsController {
    private readonly logger = new Logger(ClubRequestsController.name);
    private readonly lookups = new AccountRateLimit(LOOKUPS_PER_MINUTE, 60_000);

    constructor(private readonly clubs: ClubsService) { }

    /** The lookup by OIB: the checksum, "is this club in already", then the register. */
    @Get('/lookup/:Oib')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ Oib, Found: 0 | 1, Name, RnoNumber, Address, PostalCode, City, LegalForm (the register\'s text), LegalFormKey (udruga | ustanova | null), LoadedAt } -- not found: the fields are typed by hand.' })
    @ApiNotAcceptableResponse({ description: 'The OIB\'s checksum (42034 / 117011), a club with that OIB is in Na Terenu: ask your president for an invitation (117021), a request for it is waiting (117022).' })
    @ApiTooManyRequestsResponse({ description: 'Too many lookups from this account (117032).' })
    async lookup(@RequestID() requestID: string, @Param() param: RnoLookupParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-requests/lookup => validationOK' });
        if (!this.lookups.take(uid(res))) throw new HttpException('117032', HttpStatus.TOO_MANY_REQUESTS);
        const row = pickRow((await this.clubs.rnoLookup(requestID, uid(res), param.Oib))['data'], 'lookup') ?? {};
        res.json({ ...row, LegalFormKey: Number(row['Found'] ?? 0) === 1 ? legalFormOfRno(cellText(row['LegalForm'])) : null });
    }

    /** Send the request: the club's row is made in `requested`, our admin decides. */
    @Post('/')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ RequestID, Status: open, InRegistry, Sports: how many sports were stored (task 69) }' })
    @ApiNotAcceptableResponse({ description: 'A bad field (42010-42018, 42034, 42042, 42043, 42205), the OIB\'s checksum (117011), the club is in Na Terenu (117021), a request is waiting (117022), too many open requests (117029), a sport not on the list (118031), Ostalo without its name (118032), more than 10 sports (118033).' })
    async create(@RequestID() requestID: string, @Body() body: ClubRequestDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST club-requests => validationOK' });
        const shortName = (body.ShortName ?? body.LegalName).trim().slice(0, 60).trim();
        let slug = slugOf(shortName);
        if (slug.length < 3) slug = `klub-${body.Oib.slice(-4)}`;
        const row = pickRow((await this.clubs.requestCreate(requestID, uid(res), body, shortName, slug))['data'], 'request') ?? {};
        res.json({ RequestID: row['RequestID'], Status: row['Status'], InRegistry: row['InRegistry'], Sports: row['Sports'] ?? 0 });
    }

    /** My requests and their status: waiting, approved, or refused with the reason. */
    @Get('/')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ requests: [{ RequestID, Oib, LegalName, ShortName, RoleClaimed, Status: open | approved | refused, RefuseReason, CreatedAt, DecidedAt, ClubID, ClubStatus }] }' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET club-requests => validationOK' });
        res.json({ requests: pickSet((await this.clubs.requestsMine(requestID, uid(res)))['data'], 'requests') });
    }
}
