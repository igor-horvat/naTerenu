/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable no-prototype-builtins */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Inject, Logger, Injectable, HttpException, HttpStatus } from '@nestjs/common';

import { exitCodeStatus } from './exitStatus';
import { performance } from 'perf_hooks';

import * as mysql from 'mysql2';

import { ReturnData } from './mysql.db.return';

@Injectable()
export class DatabaseService {

    constructor(
        @Inject('CONNECTION_POOL') private readonly pool: mysql.Pool
    ) { }
    private readonly logger = new Logger('DBservice');

    private async runProcedure(requestID: string, pattern: string, inserts: unknown[]): Promise<ReturnData> {
        return await new Promise<ReturnData>((resolve, reject) => {

            const startTime = performance.now();
            const queryString = mysql.format(pattern, inserts as mysql.SqlValue[]);

            this.pool.getConnection((err: NodeJS.ErrnoException | null, connection: mysql.PoolConnection) => {

                if (err !== null) {
                    this.logger.log({ requestID, message: '|MYSQL POOL reject!!!' });
                    return reject(err);
                }
                connection.query(queryString, (error, rows: mysql.RowDataPacket[][]) => {
                    connection.release();
                    if (error !== null) {
                        this.logger.log({ requestID, message: '|MYSQL EXECUTE error!!!' });
                        return reject(error);
                    } else {
                        const returnData = new ReturnData();
                        let returnBr = 0;
                        for (let y = 0; y < Number(rows.length); y++) {
                            if ( rows[y] === undefined) {
                                continue;
                            }
                            if (typeof rows[y] !== 'object') {
                                continue;
                            }
                            // moguce su svi ovi tipovi u rows!!!
                            // | OkPacket
                            // | ResultSetHeader
                            // | ResultSetHeader[]
                            // | RowDataPacket[]
                            // | RowDataPacket[][]
                            // | OkPacket[]
                            // | ProcedureCallPacket
                            if ( rows[y].constructor.name === 'ResultSetHeader') {
                                continue;
                            }
                            if (rows[y].hasOwnProperty('message') === true) {
                                continue;
                            }
                            // NE preskakati prazan result set. Prazan SELECT je i dalje
                            // SELECT: preskakanjem se svaki sljedeci indeks pomakne, pa je
                            // proc koji vraca "clanovi, pa pozivnice" vracao pozivnice u
                            // data[0] kad clanova nije bilo. data[n] mora uvijek znaciti
                            // n-ti SELECT koji je procedura izvrsila; prazno je `[]`, a
                            // pozivatelj to vidi kao length === 0.
                            const arr: unknown[] = rows[y];

                            // exit_code set uvijek ima tocno jedan red, pa je prazan set
                            // po definiciji podatkovni set, a ne izlazni kod.
                            if (arr.length > 0 && (arr[0] as any).exit_code !== undefined) {
                                returnData.exitCode = (arr[0] as any).exit_code;
                                // returnData.exit_message = rows[y][0]['exit_message'];
                            } else {
                                returnData.data.push(arr);
                                returnBr += 1;
                            }
                        }
                        returnData.exitDataBr = returnBr;
                        const endTime = performance.now();
                        const execTime = (endTime - startTime).toFixed(4);
                        this.logger.log({ requestID: requestID, message: `|=DB Query ended:  ${execTime} ms` });
                        return resolve(returnData);
                    }
                });
            });
        });
    }

    public async procedureExecute(requestID: string, procedure: string, parameters: unknown[]) {
        let iHaveProcError = false;
        try {
            const rows = await this.runProcedure(requestID, procedure, parameters)
            if (rows.exitCode > 9) {
                // 0 je sucess
                // 1-9 je ostavljeno za spec povratne kodove
                iHaveProcError = true;
                // 406, or 403 for the access refusals (exitStatus.ts).
                throw new HttpException(String(rows.exitCode), exitCodeStatus(rows.exitCode));
            } else {
                return Promise.resolve(rows);
            }
        } catch (err) {
            if (iHaveProcError) {
                throw err;
            } else {
                if (typeof err === 'object' && err !== null) {
                    const newErr: Record<string, any> = err;
                    this.printMysqlErrorIntoLog(requestID, newErr);
                }
                throw new HttpException('4009', HttpStatus.UNPROCESSABLE_ENTITY);
            }
        }
    }

    private async runQuery(requestID: string, pattern: string, inserts: unknown[]): Promise<unknown[]> {
        return await new Promise<unknown[]>((resolve, reject) => {

            const startTime = performance.now();
            const queryString = mysql.format(pattern, inserts as mysql.SqlValue[]);

            this.pool.getConnection((err: NodeJS.ErrnoException | null, connection: mysql.PoolConnection) => {

                if (err !== null) {
                    this.logger.log({ requestID, message: `|MYSQL POOL reject!!!` });
                    return reject(err);
                }
                connection.query(queryString, (error, rows: mysql.RowDataPacket[][]) => {
                    connection.release();
                    if (error !== null) {
                        this.logger.log({ requestID, message: `|MYSQL EXECUTE error!!!` });
                        return reject(error);
                    } else {
                        const endTime = performance.now();
                        const execTime = (endTime - startTime).toFixed(4);
                        this.logger.log({ requestID, message: `|=DB Query ended:  ${execTime} ms` });
                        return resolve(rows);
                    }
                });
            });
        });
    }

    public async queryExecute(requestID: string, query: string, parameteres: unknown[]): Promise<unknown[]> {
        try {
            const rows = await this.runQuery(requestID, query, parameteres);
            return Promise.resolve(rows);
        } catch (err) {
            if (typeof err === 'object' && err !== null) {
                const newErr: Record<string, any> = err;
                this.printMysqlErrorIntoLog(requestID, newErr);
            }
            throw new HttpException('4009', HttpStatus.UNPROCESSABLE_ENTITY);
        }
    }

    /**
     * Task 25 (GET /check/health, the uptime check): one `SELECT 1` through the pool -- no log line (the check comes every few
     * seconds), never a throw: false on any error or after `timeoutMs` (Route 53 waits 2 s for the answer).
     */
    public ping(timeoutMs = 1500): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            let done = false;
            const finish = (ok: boolean): void => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                resolve(ok);
            };
            const timer = setTimeout(() => finish(false), timeoutMs);
            try {
                this.pool.query('SELECT 1 AS ok', (error) => finish(error === null));
            } catch {
                finish(false);
            }
        });
    }

    private printMysqlErrorIntoLog(requestID: string, newErr: Record<string, any>) {
        if (newErr.hasOwnProperty('code') === true) {
            this.logger.log({ requestID, message: '|CODE=' + JSON.stringify(newErr.code) });
        }
        if (newErr.hasOwnProperty('errno') === true) {
            this.logger.log({ requestID, message: '|ERRNO=' + JSON.stringify(newErr.errno) });
        }
        if (newErr.hasOwnProperty('sqlMessage') === true) {
            this.logger.log({ requestID, message: '|SQLMESSAGE=' + JSON.stringify(newErr.sqlMessage) });
        }
    }

}
