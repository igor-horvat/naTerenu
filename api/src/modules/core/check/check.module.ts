import { Module, Logger } from '@nestjs/common';

import { CheckController } from './check.controller';
import { UserService } from '../user/user.service';

@Module({
    controllers: [CheckController],
    providers: [
        UserService,
        Logger
    ]
})
export class CoreCheckModule {}
