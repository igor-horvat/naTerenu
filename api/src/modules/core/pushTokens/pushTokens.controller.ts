import { Response } from 'express';
import { Logger, Controller, Res, Post, Delete, Body, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiUnauthorizedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Roles, RequestID } from '../../../common/decorators';
import { PushTokensService } from './pushTokens.service';
import { RegisterPushTokenDto, DeletePushTokenDto } from './dto';

@ApiTags('notifications')
@Controller('notifications')
export class PushTokensController {

    constructor(private pushTokensService: PushTokensService) { }
    private readonly logger = new Logger(PushTokensController.name);

    @Post('/register-token')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Register a push notification token for the current user.' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async registerToken(
        @RequestID() requestID: string,
        @Body() body: RegisterPushTokenDto,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router POST notifications/register-token => validationOK' });

        const userID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        await this.pushTokensService.upsertToken(
            requestID,
            userID,
            body.PushToken,
            body.Platform,
            body.DeviceID ?? null,
            body.AppVersion ?? null,
        );
        res.json({ registered: true });
    }

    @Delete('/register-token')
    @Roles('user')
    @ApiBearerAuth()
    @ApiOkResponse({ description: 'Delete a push notification token (called on logout).' })
    @ApiUnauthorizedResponse({ description: 'Forbidden.' })
    async deleteToken(
        @RequestID() requestID: string,
        @Query() query: DeletePushTokenDto,
        @Res() res: Response,
    ): Promise<void> {
        this.logger.log({ requestID, message: '|router DELETE notifications/register-token => validationOK' });

        const userID = Number((res.locals as { decoded?: { userID?: unknown } }).decoded?.userID ?? 0);
        await this.pushTokensService.deleteToken(requestID, userID, query.PushToken);
        res.json({ deleted: true });
    }
}
