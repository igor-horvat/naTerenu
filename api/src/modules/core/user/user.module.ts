import { Module, Logger } from '@nestjs/common';

import { UserController } from './user.controller';
import { UserService } from './user.service';

@Module({
    controllers: [UserController],
    providers: [UserService, Logger],
    exports: [UserService],
})
export class CoreUserModule {}
