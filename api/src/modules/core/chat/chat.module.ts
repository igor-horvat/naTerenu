import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { ChatController } from './chat.controller';
import { ChatJobsWorker } from './chatJobs.worker';
import { ChatNotifyService } from './chatNotify.service';
import { ChatSafeguardingController } from './chatSafeguarding.controller';
import { ChatService } from './chat.service';

/**
 * The chat with the safeguarding rules (Svlačionica; PLAN §4.9, §5.6, §5.7; task 18), on weAndMe's messages hung on the
 * club: the conversations the roster keeps (ChatRosterSync, called in the same call by every proc that moves people), the
 * ones staff make, "Poruka igraču i roditeljima", private chats between adults; texts encrypted at rest (ChatService); the
 * safeguarding contact's reports, kept copies and concerns (ChatSafeguardingController); the roster's notifications, the
 * daily resync and the 90-day purge (ChatJobsWorker).
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [ChatController, ChatSafeguardingController],
    providers: [ChatService, ChatNotifyService, ChatJobsWorker, Logger],
    exports: [ChatService, ChatJobsWorker],
})
export class CoreChatModule { }
