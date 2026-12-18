import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '../../../common/database';
import { ReturnData } from '../../../common/database/mysql.db.return';

@Injectable()
export class DefaultService {
    constructor(
        @Inject(DatabaseService) private dbService: DatabaseService
    ) { }
    private readonly logger = new Logger(DefaultService.name);

    public async themesGet(requestID: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> ThemesGet' })
        return this.dbService.procedureExecute(requestID, 'CALL ThemesGet()', []);
    }

    public async languagesGet(requestID: string): Promise<ReturnData> {
        this.logger.log({ requestID, message: '|Db=> LanguagesGet' })
        return this.dbService.procedureExecute(requestID, 'CALL LanguagesGet()', []);
    }
}
