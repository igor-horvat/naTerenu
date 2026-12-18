import { Logger, Module } from '@nestjs/common';

import { AnnouncementMailWorker } from './announcementMail.worker';
import { AnnouncementNotifyService } from './announcementNotify.service';
import { ClubAnnouncementsController } from './announcements.controller';
import { ClubAnnouncementsService } from './announcements.service';

/**
 * A club's announcements (obavijesti; PLAN §4.10, §5.6; task 19): written by the board to anyone and by a coach to own
 * groups, sent at once (the alert, the push by the person's switch, the mail through the minute job announcement-mails;
 * important ones always by mail), "seen by", corrected (never silently) and withdrawn; attachments private under
 * announcements/<ClubID>/. The rules are announcementRules.ts, the twins of mysql/proc/ClubAnnouncements/. Not the platform's
 * announcements to all users (modules/core/announcements, ours).
 */
@Module({
    controllers: [ClubAnnouncementsController],
    providers: [ClubAnnouncementsService, AnnouncementNotifyService, AnnouncementMailWorker, Logger],
    exports: [ClubAnnouncementsService],
})
export class CoreClubAnnouncementsModule { }
