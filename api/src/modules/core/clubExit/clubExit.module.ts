import { Logger, Module } from '@nestjs/common';

import { CoreClubsModule } from '../clubs/clubs.module';
import { ClubExitAdminController, ClubExitController } from './clubExit.controller';
import { ClubExitService } from './clubExit.service';
import { ClubExportWorker } from './clubExport.worker';

/**
 * DATA RIGHTS AND THE CLUB'S EXIT (task 26; PLAN §3.1 "When a club leaves", §5.1, §5.8): the club's export (one ZIP of CSV, Excel and
 * PDF, built by the jobs worker), closing a club (the president asks behind the step-up, our admin confirms once the export is
 * ready), and our admin's read-only support view (audited, without health, criminal-record data, chat texts or OIBs). The person's own
 * export and the erase are the user module's (UserDataExportGet, AdminUserErase); the rule per table is api/docs/DATA-rights.md.
 */
@Module({
    imports: [CoreClubsModule],
    controllers: [ClubExitController, ClubExitAdminController],
    providers: [ClubExitService, ClubExportWorker, Logger],
})
export class CoreClubExitModule { }
