import { Module } from '@nestjs/common';
import { PushTokensController } from './pushTokens.controller';
import { PushTokensService } from './pushTokens.service';

@Module({
    controllers: [PushTokensController],
    providers: [PushTokensService],
    exports: [PushTokensService],
})
export class CorePushTokensModule { }
