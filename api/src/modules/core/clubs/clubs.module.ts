import { Logger, Module } from '@nestjs/common';

import { ClubRequestsController } from './clubRequests.controller';
import { ClubsAdminController } from './clubsAdmin.controller';
import { ClubsOnboardingAdminController } from './clubsOnboardingAdmin.controller';
import { ClubsController } from './clubs.controller';
import { ClubsNotifyService } from './clubsNotify.service';
import { ClubsService } from './clubs.service';
import { InvitesController } from './invites.controller';

/**
 * Clubs and roles (PLAN §2.1, §3.1, §5.3, §6; task 02): the club with its tax profile and status, a role per (user,
 * club) with the groups a coach's role covers, invitations to a role by e-mail (iZgrada's rules), the active club of
 * "Klub" mode, the bank accounts, the contract record (our admin), the status guard and the plan gate. The
 * membership model is ported from weAndMe (docs/reference/), by way of iZgrada's buildings and mojaRunda's venues.
 */
@Module({
    // The invitation routes' throttle (@UseGuards(ThrottlerGuard) on InvitesController) is CoreModule's ThrottlerModule.
    // Our admin's controllers first: their '/clubs/admin/...' must never be read as '/clubs/:ClubID/...'; and the
    // onboarding one before ClubsAdminController, whose '/clubs/admin/:ClubID' would read 'rno' and 'requests' as ids.
    controllers: [ClubsOnboardingAdminController, ClubsAdminController, ClubRequestsController, ClubsController, InvitesController],
    providers: [ClubsService, ClubsNotifyService, Logger],
    exports: [ClubsService, ClubsNotifyService],
})
export class CoreClubsModule { }
