import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database/mysql2.db.service';
import { ReturnData } from '../../../common/database/mysql.db.return';
import { AnnouncementSaveDto } from './dto/announcements.dto';

/**
 * The Home screen's announcement card (DB 25, devel-PLAN 3B.1). Staff write it in the
 * console; every app build reads the current one. It is how the paid launch is
 * announced to builds that know nothing about it -- so the app side must ship in the
 * first public build.
 */
@Injectable()
export class AnnouncementsService {

    constructor(
        @Inject(DatabaseService) private dbService: DatabaseService,
    ) { }
    private readonly logger = new Logger('AnnouncementsService');

    private call(requestID: string, proc: string, params: unknown[]): Promise<ReturnData> {
        this.logger.log({ requestID, message: `|Db=> ${proc}` });
        return this.dbService.procedureExecute(
            requestID, `CALL ${proc}(${params.map(() => '?').join(', ')})`, params,
        );
    }

    /** The live announcement in the caller's language (else EN), or none. */
    public current(requestID: string, userID: number): Promise<ReturnData> {
        return this.call(requestID, 'AnnouncementCurrentGet', [userID]);
    }

    public adminList(requestID: string, actorUserID: number): Promise<ReturnData> {
        return this.call(requestID, 'AdminAnnouncementsList', [actorUserID]);
    }

    public adminSave(requestID: string, actorUserID: number, body: AnnouncementSaveDto): Promise<ReturnData> {
        const texts = body.Texts.map((t) => ({ LangISO: t.LangISO, Title: t.Title.trim(), Body: (t.Body ?? '').trim() }));
        return this.call(requestID, 'AdminAnnouncementSave', [
            actorUserID,
            body.AnnouncementID ?? 0,
            body.LinkTarget,
            // Dates go in as Date objects: the pool runs with timezone 'local', so mysql2
            // writes them in the server's zone -- the same zone NOW() compares them with.
            new Date(body.StartsAt),
            body.EndsAt ? new Date(body.EndsAt) : null,
            body.IsActive,
            JSON.stringify(texts),
        ]);
    }
}
