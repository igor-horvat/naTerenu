import { Response } from 'express';
import { Controller, Get, HttpException, HttpStatus, Logger, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequestID, Roles } from '../../../common/decorators';
import { sendPdf } from '../slips/slipViews';
import { SubscriptionClubParam, SubscriptionLangQuery } from './dto';
import { SubscriptionsService } from './subscriptions.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);

/**
 * THE CLUB'S OWN PAGE "PAKET KLUBA" (task 84; PLAN §4.29), THE KLUB CONSOLE ONLY: the president and the treasurer (117002 for another role, 117001
 * with none; both 403s). THE PHONE APP NEVER CALLS THESE ROUTES (its own test looks for them).
 */
@ApiTags('subscriptions')
@ApiBearerAuth()
@Controller('clubs')
export class SubscriptionsController {
    private readonly logger = new Logger(SubscriptionsController.name);

    constructor(private readonly svc: SubscriptionsService) { }

    @Get('/:ClubID/subscription')
    @Roles('user')
    @ApiOkResponse({ description: '{ subscription { PlanID, Courts, State, CoveredUntil, OpenUntil, NextFrom, NextUntil, NextCents, Members, CourtCount, Beta, UpravaReadOnly, TereniReadOnly, ... }, features, payments, slip | null }' })
    @ApiForbiddenResponse({ description: 'No role there (117001), or not the president or the treasurer (117002).' })
    async mine(@RequestID() requestID: string, @Param() param: SubscriptionClubParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/subscription => validationOK' });
        res.json(await this.svc.mine(requestID, uid(res), param.ClubID));
    }

    @Get('/:ClubID/subscription/slip.pdf')
    @Roles('user')
    @ApiOkResponse({ description: 'The HUB-3A slip to our account (application/pdf). A slip, not an invoice.' })
    @ApiForbiddenResponse({ description: '117001, 117002.' })
    @ApiNotAcceptableResponse({ description: 'No slip: our account is not set or nothing is to pay (117416).' })
    async slip(@RequestID() requestID: string, @Param() param: SubscriptionClubParam, @Query() q: SubscriptionLangQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/:id/subscription/slip.pdf => validationOK' });
        const out = await this.svc.slipPdf(requestID, uid(res), param.ClubID, q.Lang === 'en' ? 'en' : 'hr');
        if (!out) throw new HttpException('117416', HttpStatus.NOT_ACCEPTABLE);
        sendPdf(res, out.pdf, out.name);
    }
}
