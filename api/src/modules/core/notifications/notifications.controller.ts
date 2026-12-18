import { Response } from 'express';
import { Logger, Controller, Res, Get, Post, Delete, Param, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';

import { Roles, RequestID } from '../../../common/decorators';
import { NotificationsService } from './notifications.service';
import { TargetNotificationDto } from './dto';
import { NotificationEntity } from './entity';
import { RealtimeGateway } from '../../../common/realtime/realtime.gateway';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {

    constructor(
        private notificationsService: NotificationsService,
        @Inject(RealtimeGateway) private realtime: RealtimeGateway,
    ) { }
    private readonly logger = new Logger(NotificationsController.name);

    @Get('/')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Return all notifications for current user.', type: NotificationEntity })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async notifications(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router GET notifications => validationOK' });

        const userID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        const retData = await this.notificationsService.notificationGetAll(requestID, userID);
        const result = retData['data'][0]
            ? plainToInstance(NotificationEntity, retData['data'][0])
            : [];
        this.logger.log({ requestID, message: '|notifications returned: ' + String(result.length) });
        res.json(result);
    }

    @Post('/read-all')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Mark all notifications as read.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async notificationReadAll(@RequestID() requestID: string, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST notifications/read-all => validationOK' });

        const userID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        await this.notificationsService.notificationMarkAllRead(requestID, userID);
        this.realtime.emitNotificationReadToUser(userID, 'all');
        res.json({ marked: true });
    }

    @Post('/:NotificationID/read')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Mark a notification as read.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async notificationRead(@RequestID() requestID: string, @Param() param: TargetNotificationDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router POST notifications/:id/read => validationOK' });

        const userID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        await this.notificationsService.notificationMarkRead(requestID, param.NotificationID, userID);
        this.realtime.emitNotificationReadToUser(userID, param.NotificationID);
        res.json({ marked: true });
    }

    @Delete('/:NotificationID')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Delete a notification.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async notificationDelete(@RequestID() requestID: string, @Param() param: TargetNotificationDto, @Res() res: Response): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE notifications/:id => validationOK' });

        const userID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        await this.notificationsService.notificationDelete(requestID, param.NotificationID, userID);
        res.json({ deleted: true });
    }
}
