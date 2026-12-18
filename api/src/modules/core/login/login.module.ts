import { Module, Logger } from '@nestjs/common';

import { LoginController } from './login.controller';
import { UserService } from '../user/user.service';

@Module({
    controllers: [LoginController],
    providers: [
        UserService,
        Logger
    ]
})
export class CoreLoginModule {}
