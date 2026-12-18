import { Module, Logger } from '@nestjs/common';

import { RefreshController } from './refresh.controller';
import { UserService } from '../user/user.service';

@Module({
    controllers: [RefreshController],
    providers: [
        UserService,
        Logger
    ]
})
export class CoreRefreshModule {}
