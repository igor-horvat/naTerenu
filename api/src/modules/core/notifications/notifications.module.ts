import { Module, Logger } from '@nestjs/common';

import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
    controllers: [NotificationsController],
    providers: [NotificationsService, Logger],
    exports: [NotificationsService],
})
export class CoreNotificationsModule { }
