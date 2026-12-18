import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

/**
 * The four Notifications procs: the read/mark/delete half of the inbox.
 *
 * What creates a notification is the club and guardian procs (club_role_added, guardian_added,
 * guardian_invite ...), which INSERT the rows themselves inside their transaction; ClubsNotifyService and
 * PersonsNotifyService then put them
 * on the socket and pushes them. Nothing here fans a
 * notification OUT.
 */
@Injectable()
export class NotificationsService {
    constructor(@Inject(DatabaseService) private dbService: DatabaseService) { }
    private readonly logger = new Logger(NotificationsService.name);

    /**
     * Raise a notification from a request handler or a worker. Returns the new
     * NotificationID so the caller can put it on the socket -- the app needs it to mark
     * the row read.
     */
    public notificationCreate(
        requestID: string, userID: number, fromUserID: number | null,
        type: string, refID: number | null, message: string,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> NotificationCreate' });
        return this.dbService.procedureExecute(
            requestID, 'CALL NotificationCreate(?,?,?,?,?)', [userID, fromUserID, type, refID, message],
        );
    }

    public notificationGetAll(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> NotificationGetAll' });
        return this.dbService.procedureExecute(requestID, 'CALL NotificationGetAll(?)', [userID]);
    }

    public notificationMarkRead(requestID: string, notificationID: number, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> NotificationMarkRead' });
        return this.dbService.procedureExecute(requestID, 'CALL NotificationMarkRead(?,?)', [notificationID, userID]);
    }

    public notificationMarkAllRead(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> NotificationMarkAllRead' });
        return this.dbService.procedureExecute(requestID, 'CALL NotificationMarkAllRead(?)', [userID]);
    }

    public notificationDelete(requestID: string, notificationID: number, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> NotificationDelete' });
        return this.dbService.procedureExecute(requestID, 'CALL NotificationDelete(?,?)', [notificationID, userID]);
    }
}
