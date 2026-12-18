import { Response } from 'express';
import { Controller, Get, Logger, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { HomePersonParam, TodayClubParam, TodayQuery } from './dto';
import { HomeService } from './home.service';

type Decoded = { userID?: unknown };
const uid = (res: Response): number => Number((res.locals as { decoded?: Decoded }).decoded?.userID ?? 0);

/**
 * HOME, THE CHILD'S PAGE AND DANAS / PREGLED (PLAN §2.3, §2.5, §4.16; task 25) -- ONE CALL EACH, built from the flows that exist:
 * home.service.ts runs the existing procs, EACH WITH ITS OWN ACCESS CHECK, and homeRules.ts only shapes what they gave. Nothing here
 * writes, sends or logs; no new data. A helper's Home and a helper's child page carry only what a helper may see (PLAN §2.1).
 */
@ApiTags('home')
@ApiForbiddenResponse({ description: 'Not a person of yours (117301), no role in that club (117001).' })
@Controller()
export class HomeController {
    private readonly logger = new Logger(HomeController.name);

    constructor(private readonly home: HomeService) { }

    @Get('/home/mine')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ today, people [{ Key: me | PersonID, PersonID, Name, Surname, Level: own | full | helper }], memberships, events (the next 14 days, not over: EventsMine\'s rows), fees (open: MemberFeesMine\'s rows), announcements (unopened, important first), polls (open, not answered), warnings [{ Kind: medical | consent, MemberID, PersonID, ClubName, Name, Status, FitUntil, DueBy, DaysLeft | Missing, Count }], counts } -- every row with PersonIDs (the people it concerns).' })
    async mine(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET home/mine => validationOK' });
        res.json(await this.home.mine(requestID, uid(res)));
    }

    @Get('/persons/:PersonID/overview')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ today, level: own | full | helper, person { PersonID, Name, Surname, BirthDate }, clubs [{ MemberID, ClubID, ClubName, ClubStatus, Groups, events, attendance { season, totals, kinds } | null, fees | null, medical | null, consents { CanSign, States, Missing } | null }], adults [{ Name, Surname, Relation, Level }] | null } -- a helper: fees, medical, consents and adults are null.' })
    async child(@RequestID() requestID: string, @Param() p: HomePersonParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET persons/:id/overview => validationOK' });
        res.json(await this.home.child(requestID, uid(res), p.PersonID));
    }

    @Get('/clubs/:ClubID/today')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: '{ my { ClubID, ClubName, ClubStatus, Today, IsPresident, IsTreasurer, IsSecretary, IsCoach, IsManager }, groups? [{ GroupID, Name, Members }], signups? { Open }, requests? { Open }, proposals? { Open }, debtors? { Count, OverdueCents (null for the secretary), OwesLong }, money? { Accounts, LastImport, LastImportDays, LinesWaiting, EntriesSuggested }, lastRun? { RunID, Period, Status, Lines, IssuedOn } | null, obligations? [{ Kind, Source, Sensitive, Open, Overdue, DueSoon, NextDue }], events? } -- a part the role may not see is ABSENT.' })
    async today(@RequestID() requestID: string, @Param() p: TodayClubParam, @Query() q: TodayQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/today => validationOK' });
        res.json(await this.home.today(requestID, uid(res), p.ClubID, q.Events === '1'));
    }
}
