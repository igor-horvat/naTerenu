import { Inject, Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

@Injectable()
export class PushTokensService {
    constructor(
        @Inject(DatabaseService) private dbService: DatabaseService
    ) { }
    private readonly logger = new Logger(PushTokensService.name);

    public upsertToken(
        requestID: string,
        userID: number,
        pushToken: string,
        platform: string,
        deviceID: string | null,
        appVersion: string | null,
    ): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> PushTokenUpsert' });
        return this.dbService.procedureExecute(
            requestID,
            'CALL PushTokenUpsert(?,?,?,?,?)',
            [userID, pushToken, platform, deviceID, appVersion],
        );
    }

    public deleteToken(requestID: string, userID: number, pushToken: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> PushTokenDelete' });
        return this.dbService.procedureExecute(
            requestID,
            'CALL PushTokenDelete(?,?)',
            [userID, pushToken],
        );
    }

    public deleteTokenByValue(requestID: string, pushToken: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> PushTokenDeleteByValue' });
        return this.dbService.procedureExecute(
            requestID,
            'CALL PushTokenDeleteByValue(?)',
            [pushToken],
        );
    }

    public getTokensForUser(requestID: string, userID: number): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> PushTokenGetForUser' });
        return this.dbService.procedureExecute(
            requestID,
            'CALL PushTokenGetForUser(?)',
            [userID],
        );
    }
}
