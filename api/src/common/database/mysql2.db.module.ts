/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { Global, Module, OnApplicationShutdown, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import * as mysql from 'mysql2';

import { DatabaseService } from './mysql2.db.service';
import { IEnvConfigDatabase } from '../../configs/configEnv.interface';

@Global()
@Module({
    providers: [
        DatabaseService,
        {
            provide: 'CONNECTION_POOL',
            inject: [ConfigService],
            useFactory: (config: ConfigService) => {
                const dbConfig: IEnvConfigDatabase = config.get('database')!;
                const newPool = mysql.createPool({
                    host: dbConfig.host, // + '?flags,
                    // DB_PORT, else MySQL's 3306. Optional: RDS and the local server
                    // both listen on the default.
                    port: dbConfig.port ?? 3306,
                    user: dbConfig.user,
                    password: dbConfig.password,
                    database: dbConfig.db,
                    charset: 'utf8mb4',
                    timezone: 'local',
                    // DATE columns come back as 'YYYY-MM-DD' STRINGS, not Date objects.
                    //
                    // A DATE is a calendar day: a birth date, the day a test was
                    // taken. Without this, mysql2 turns 1982-01-01 into a
                    // Date at local midnight, res.json() serialises it as an instant,
                    // and CET sends 1981-12-31T23:00:00.000Z over the wire -- the
                    // day moves to the previous one for anyone parsing it as UTC,
                    // and moves again depending on where the reader is. That is the
                    // "never let a calendar day cross a JSON boundary as a DATETIME"
                    // rule in devel-PLAN section 7, enforced in one place rather than
                    // by remembering to DATE_FORMAT every column in every proc.
                    //
                    // Only DATE. DATETIME and TIMESTAMP are genuine instants (StartsAt,
                    // NextBillingAt, SentAt) and keep their existing behaviour.
                    dateStrings: ['DATE'],
                    // A down database answers in 5 s, not after mysql2's 10 s default
                    // (weAndMe's pool, task 34 there, from myTasks): the public GET /health
                    // gives up on it after 3 s, and a request waiting on a dead pool fails sooner.
                    connectTimeout: 5000,
                })
                return newPool;
            }
        }
    ],
    exports: [DatabaseService],
})
export default class DatabaseModule implements OnApplicationShutdown {
    private readonly logger = new Logger(DatabaseModule.name);

    constructor(
        private readonly moduleRef: ModuleRef
    ) { }
    onApplicationShutdown(signal?: string  ) {
        this.logger.log({ requestID: 9999999, message: 'Mysql pool shutting down on signal ' + String(signal) });
        const pool: mysql.PoolConnection = this.moduleRef.get('CONNECTION_POOL');
        return pool.end();
    }
}
