import { Global, Module } from '@nestjs/common';
import { PushService } from './push.service';
import { CorePushTokensModule } from '../../modules/core/pushTokens/pushTokens.module';

@Global()
@Module({
    imports: [CorePushTokensModule],
    providers: [PushService],
    exports: [PushService],
})
export class PushModule { }
