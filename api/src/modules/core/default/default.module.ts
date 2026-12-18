import { Module, Logger } from '@nestjs/common';

import { DefaultController } from './default.controller';
import { DefaultService } from './default.service';
import { UserService } from '../user/user.service';

@Module({
    controllers: [ DefaultController ],
    providers: [
        DefaultService,
        UserService,
        Logger
    ]
})
export class CoreDefaultModule {}
