import { Response } from 'express';
import { Body, Controller, Get, Logger, Param, Post, Put, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNotAcceptableResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { RequireReauth } from '../../../common/auth/reauth/reauth.guard';
import { RequestID, Roles } from '../../../common/decorators';
import { zagrebToday } from '../../../common/jobs/zagrebDay';
import { AuditService } from '../audit/audit.service';
import {
    PlanLossQuery, PlanNoticeDto, SubscriptionClubParam, SubscriptionPaymentCancelDto, SubscriptionPaymentDto, SubscriptionPaymentParam, SubscriptionPricesDto,
    SubscriptionSaveDto, SubscriptionSettingsDto, SubscriptionsDueQuery,
} from './dto';
import { dueCsv } from './subscriptionRules';
import { SubscriptionsService } from './subscriptions.service';

const uid = (res: Response): number => Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
const LIST = '{ Today, BetaAllFree, subscriptions [{ ClubID, ShortName, State none | free | paid | soon | late | core, PlanID, Courts, Pilot, Period, AgreedCents, FreeUntil, PaidUntil, CoveredUntil, OpenUntil, NextFrom, NextUntil, NextCents, Members, CourtCount, Estimate, IsReadOnly, Note, ... }], prices, settings { subscription_* } }';
const ONE = '{ subscription, periods [the next 12 and every late one], payments [every one, the cancelled too], notices }';

/**
 * PRETPLATE (task 84; PLAN §4.29), our admin: who is free, paid, due soon, late; the prices; a payment recorded by hand; what to invoice; who
 * would lose what when the free beta ends. @Roles('admin') here and Users.Role = 0 in every proc (115203); every change is audited and
 * BEHIND THE STEP-UP. NO INVOICE IS ISSUED AND NOTHING IS CHARGED. Under /clubs/admin/, which the maintenance guard keeps open.
 */
@ApiTags('subscriptions-admin')
@ApiBearerAuth()
@Controller('clubs/admin/subscriptions')
export class SubscriptionsAdminController {
    private readonly logger = new Logger(SubscriptionsAdminController.name);

    constructor(private readonly svc: SubscriptionsService, private readonly audit: AuditService) { }

    private audited<T>(requestID: string, res: Response, action: string, clubID: number, run: () => Promise<T>, summary: (r: T) => string): Promise<T> {
        return this.audit.runAudited(requestID, { actorUserID: uid(res), action, targetType: clubID ? 'club' : 'subscription', targetID: clubID }, run, (r) => ({ summary: summary(r) }));
    }

    @Get('/list')
    @Roles('admin')
    @ApiOkResponse({ description: LIST })
    async list(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/subscriptions/list => validationOK' });
        res.json(await this.svc.list(requestID, uid(res)));
    }

    @Get('/due')
    @Roles('admin')
    @ApiOkResponse({ description: '{ due [{ ClubID, ShortName, LegalName, Oib, PeriodFrom, PeriodUntil, Members, CourtCount, Estimate, MonthCents, AmountCents, Late, ... }] }' })
    async due(@RequestID() requestID: string, @Query() q: SubscriptionsDueQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/subscriptions/due => validationOK' });
        res.json({ due: await this.svc.due(requestID, uid(res), q.Days ?? 30) });
    }

    @Get('/due.csv')
    @Roles('admin')
    @ApiOkResponse({ description: 'The same as a CSV (semicolons, UTF-8 with a BOM), for the program that makes the invoices.' })
    async dueCsv(@RequestID() requestID: string, @Query() q: SubscriptionsDueQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/subscriptions/due.csv => validationOK' });
        const file = dueCsv(await this.svc.due(requestID, uid(res), q.Days ?? 30));
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="za-racune-${zagrebToday()}.csv"`);
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
        res.setHeader('Cache-Control', 'no-store');
        res.end(file);
    }

    @Put('/prices')
    @Roles('admin')
    @RequireReauth({ action: 'subscription.prices', targetType: 'subscription' })
    @ApiOkResponse({ description: LIST })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), the list or its day (117414).' })
    async prices(@RequestID() requestID: string, @Body() body: SubscriptionPricesDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/subscriptions/prices => validationOK' });
        res.json(await this.audited(requestID, res, 'subscription.prices', 0, () => this.svc.pricesSet(requestID, uid(res), body),
            () => `Price list from ${body.ValidFrom}: ${String(body.Tier1Cents)} to ${String(body.Tier1Max)}, ${String(body.Tier2Cents)} to ${String(body.Tier2Max)}, ${String(body.Tier3Cents)}; court ${String(body.CourtCents)}`));
    }

    @Put('/settings')
    @Roles('admin')
    @RequireReauth({ action: 'subscription.settings', targetType: 'subscription' })
    @ApiOkResponse({ description: LIST })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), a value out of range (117415), our IBAN (42299).' })
    async settings(@RequestID() requestID: string, @Body() body: SubscriptionSettingsDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/subscriptions/settings => validationOK' });
        res.json(await this.audited(requestID, res, 'subscription.settings', 0, () => this.svc.settingsSet(requestID, uid(res), body),
            () => `Free days ${String(body.TrialDays)}, from ${body.StartsOn}, patience ${String(body.GraceDays)}, IBAN ${body.Iban ? `...${body.Iban.slice(-4)}` : 'none'}`));
    }

    @Get('/plan-loss')
    @Roles('admin')
    @ApiOkResponse({ description: '{ loss [{ ClubID, ShortName, LosesUprava, LosesCourts, Uses, ToldOn, FromDay, IsTold }], switch { Day, BetaAllFree, Clubs, NotTold, MayTurnOff } }' })
    async planLoss(@RequestID() requestID: string, @Query() q: PlanLossQuery, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/subscriptions/plan-loss => validationOK' });
        res.json(await this.svc.planLoss(requestID, uid(res), q.Day ?? null));
    }

    @Post('/plan-notice')
    @Roles('admin')
    @RequireReauth({ action: 'subscription.notice', targetType: 'subscription' })
    @ApiOkResponse({ description: '{ clubs, mails, failed }' })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), the days: told at least 30 days before (117407).' })
    async planNotice(@RequestID() requestID: string, @Body() body: PlanNoticeDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/subscriptions/plan-notice => validationOK' });
        res.json(await this.audited(requestID, res, 'subscription.notice', 0, () => this.svc.planNotice(requestID, uid(res), body),
            (r) => `From ${body.FromDay} (${body.How}): ${String(r.clubs)} club(s), ${String(r.mails)} mail(s), ${String(r.failed)} failed`));
    }

    @Get('/:ClubID')
    @Roles('admin')
    @ApiOkResponse({ description: ONE })
    async get(@RequestID() requestID: string, @Param() param: SubscriptionClubParam, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET clubs/admin/subscriptions/:id => validationOK' });
        res.json(await this.svc.get(requestID, uid(res), param.ClubID));
    }

    @Put('/:ClubID')
    @Roles('admin')
    @RequireReauth({ action: 'subscription.save', targetType: 'club', targetParam: 'ClubID' })
    @ApiOkResponse({ description: ONE })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), no such plan (117402), a closed club (117003), a pilot with no end or more than a year (117406).' })
    async save(@RequestID() requestID: string, @Param() param: SubscriptionClubParam, @Body() body: SubscriptionSaveDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router PUT clubs/admin/subscriptions/:id => validationOK' });
        res.json(await this.audited(requestID, res, 'subscription.save', param.ClubID, () => this.svc.save(requestID, uid(res), param.ClubID, body),
            () => `Club #${String(param.ClubID)}: plan ${String(body.PlanID)}${body.Courts ? ' + courts' : ''}${body.Pilot ? ', pilot' : ''}, free until ${body.FreeUntil ?? '-'}, by the ${body.Period}, ${body.AgreedCents === null ? 'the price list' : `agreed ${String(body.AgreedCents)} cents a month`}`));
    }

    @Post('/:ClubID/payments')
    @Roles('admin')
    @RequireReauth({ action: 'subscription.payment', targetType: 'club', targetParam: 'ClubID' })
    @ApiOkResponse({ description: ONE })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), nothing to pay (117408), somebody recorded one meanwhile (117409), the day or the number (117410).' })
    async paymentAdd(@RequestID() requestID: string, @Param() param: SubscriptionClubParam, @Body() body: SubscriptionPaymentDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/subscriptions/:id/payments => validationOK' });
        res.json(await this.audited(requestID, res, 'subscription.payment', param.ClubID, () => this.svc.paymentAdd(requestID, uid(res), param.ClubID, body),
            () => `Club #${String(param.ClubID)}: ${String(body.AmountCents)} cents paid on ${body.PaidOn}, ${String(body.Periods)} period(s) from ${body.From}`));
    }

    @Post('/:ClubID/payments/:PaymentID/cancel')
    @Roles('admin')
    @RequireReauth({ action: 'subscription.payment-cancel', targetType: 'club', targetParam: 'ClubID' })
    @ApiOkResponse({ description: ONE })
    @ApiNotAcceptableResponse({ description: 'Not our admin (115203), the step-up (46901-46903), no such payment (117411), not the last one (117412), no reason (42296).' })
    async paymentCancel(@RequestID() requestID: string, @Param() param: SubscriptionPaymentParam, @Body() body: SubscriptionPaymentCancelDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST clubs/admin/subscriptions/:id/payments/:id/cancel => validationOK' });
        res.json(await this.audited(requestID, res, 'subscription.payment-cancel', param.ClubID, () => this.svc.paymentCancel(requestID, uid(res), param.ClubID, param.PaymentID, body.Reason),
            () => `Club #${String(param.ClubID)}: payment #${String(param.PaymentID)} cancelled`));
    }
}
