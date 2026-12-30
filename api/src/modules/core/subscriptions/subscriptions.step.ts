import { Injectable, Logger, OnModuleInit } from '@nestjs/common';

import { JobsService } from '../../../common/jobs/jobs.service';
import { SUBSCRIPTIONS_HOUR, SUBSCRIPTIONS_STEP } from './subscriptionRules';
import { SubscriptionsService } from './subscriptions.service';

/**
 * ONCE A DAY (task 84; PLAN §4.29): an active club's free days begin when they have not, the members and courts of every period that begins
 * today are kept (SubscriptionsDaily), and the one mail before and one after the last covered day go to the president and the treasurer
 * (SubscriptionRemindClaim: NONE while beta_all_free is on). Twice a day = once.
 */
@Injectable()
export class SubscriptionsStep implements OnModuleInit {
    private readonly logger = new Logger('SubscriptionsStep');

    constructor(private readonly svc: SubscriptionsService, private readonly jobs: JobsService) { }

    onModuleInit(): void {
        this.jobs.register({
            name: SUBSCRIPTIONS_STEP,
            hour: SUBSCRIPTIONS_HOUR,
            label: 'Pretplate klubova: početak besplatnih dana, broj članova na prvi dan razdoblja, e-mail predsjedniku i blagajniku (samo kad je besplatna beta isključena)',
            run: async ({ requestID, day }) => {
                const out = await this.svc.daily(requestID, day);
                this.logger.log({ requestID, message: `|subscriptions: ${JSON.stringify(out)}` });
                return out;
            },
        });
    }
}
