import { Module } from '@nestjs/common';

import { SubscriptionsController } from './subscriptions.controller';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsStep } from './subscriptions.step';
import { SubscriptionsAdminController } from './subscriptionsAdmin.controller';

/** THE CLUB'S SUBSCRIPTION (task 84; PLAN §4.29): by invoice, outside the app; recorded by our staff, switched off while beta_all_free is on. */
@Module({
    controllers: [SubscriptionsAdminController, SubscriptionsController],
    providers: [SubscriptionsService, SubscriptionsStep],
})
export class CoreSubscriptionsModule { }
