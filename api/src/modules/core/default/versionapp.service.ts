import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

@Injectable()
export class VersionAppService {
    constructor(
        @Inject(DatabaseService) private dbService: DatabaseService
    ) { }
    private readonly logger = new Logger(VersionAppService.name);

    public getAll(requestID: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> VersionAppGet' })
        return this.dbService.procedureExecute(requestID, 'CALL VersionAppGet()', []);
    }
}
