import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { randomUUID } from 'crypto';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../..');

/**
 * TASK 33 -- A REFUSAL LEAVES NO TRANSACTION OPEN, ON A REAL MySQL (procTransactions.spec.ts reads every proc for the same
 * rule; this proves the two it found, as myMails' task 03 accountDb.spec proved its four). UserSendVerification (POST
 * /user/sendverification, public) and UserVerifyEmailToken (POST /user/verifyemail and GET /user/verifyemail/:uuid, public)
 * said START TRANSACTION and refused with LEAVE: the pooled connection went back to the API inside the open transaction.
 * THE PROBE: after the refusal, connection A writes a row outside any transaction of its own and connection B looks for it.
 * With autocommit working B sees it; with a transaction still open on A it does not -- and a token row the refusal read FOR
 * UPDATE stays locked against B. Then the successful calls still commit. A throwaway MySQL of its own, cloned from the run's
 * one template (the demo is in it too; the accounts here are this test's own).
 *
 *   npx jest procTransactions.db     # in every `pnpm test`
 */
describeWithMysql('a refusal leaves no transaction open: UserSendVerification and UserVerifyEmailToken (the real procedures)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    let a: Connection;
    let b: Connection;
    let probes = 0;
    const active = `tx-active-${String(Date.now())}@example.com`;
    const inactive = `tx-inactive-${String(Date.now())}@example.com`;
    let activeID = 0;
    let inactiveID = 0;
    const activeToken = randomUUID();

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        a = await createConnection({ ...mysqlServer.connectOptions, dateStrings: true });
        b = await createConnection({ ...mysqlServer.connectOptions, dateStrings: true });
        const user = async (email: string, activity: number): Promise<number> => ((await b.query(
            "INSERT INTO `Users` (`Email`, `Name`, `Surname`, `PassUuid`, `Activity`, `Role`, `FirstDate`) VALUES (?, 'Tx', 'Spec', UUID(), ?, 2, NOW())",
            [email, activity]))[0] as { insertId: number }).insertId;
        activeID = await user(active, 1);
        inactiveID = await user(inactive, 0);
        await b.query("INSERT INTO `UserTokens` (`UserID`, `Token`, `Purpose`) VALUES (?, ?, 'verifyemail')", [activeID, activeToken]);
    });

    afterAll(async () => {
        await a?.end();
        await b?.end();
        await mysqlServer?.stop();
    }, 60000);

    /** CALL on A; its exit_code. */
    const call = async (sql: string, params: unknown[]): Promise<number> => {
        const [sets] = await a.query(sql, params);
        const rows = (sets as unknown[]).filter((s): s is RowDataPacket[] => Array.isArray(s)).flat();
        const exit = rows.find((r) => 'exit_code' in r) as { exit_code?: unknown } | undefined;
        return Number(exit?.exit_code ?? -1);
    };
    /** THE PROBE: a row written on A outside a transaction -- does B see it? (Then A's open transaction, if any, is closed.) */
    const aCommits = async (): Promise<boolean> => {
        probes += 1;
        const tag = `tx-probe-${String(probes)}`;
        await a.query('INSERT INTO `Log4Procedures` (`Log`) VALUES (?)', [tag]);
        const [r] = await b.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM `Log4Procedures` WHERE `Log` = ?', [tag]);
        await a.query('ROLLBACK');
        return Number(r[0]['n']) === 1;
    };
    /** Can B lock the active account's token row at once (NOWAIT)? */
    const bLocksToken = async (): Promise<boolean> => {
        await b.query('START TRANSACTION');
        try {
            await b.query('SELECT `UserTokenID` FROM `UserTokens` WHERE `Token` = ? FOR UPDATE NOWAIT', [activeToken]);
            return true;
        } catch (err) {
            if ((err as { code?: string }).code === 'ER_LOCK_NOWAIT') return false;
            throw err;
        } finally {
            await b.query('ROLLBACK');
        }
    };

    it('the probe itself: an open transaction on A hides its write from B; a closed one does not', async () => {
        expect(await aCommits()).toBe(true);
        await a.query('START TRANSACTION');
        const tag = 'tx-probe-open';
        await a.query('INSERT INTO `Log4Procedures` (`Log`) VALUES (?)', [tag]);
        const [r] = await b.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM `Log4Procedures` WHERE `Log` = ?', [tag]);
        expect(Number(r[0]['n'])).toBe(0);
        await a.query('ROLLBACK');
    });

    it('UserSendVerification: an unknown address (102701) and an active account (102702) roll back', async () => {
        expect(await call('CALL UserSendVerification(?, ?, ?)', [`nobody-${String(Date.now())}@example.com`, randomUUID(), 'verifyemail'])).toBe(102701);
        expect(await aCommits()).toBe(true);
        expect(await call('CALL UserSendVerification(?, ?, ?)', [active, randomUUID(), 'verifyemail'])).toBe(102702);
        expect(await aCommits()).toBe(true);
    });

    it('UserVerifyEmailToken: an unknown token (102501), and an active account\'s token (102502) -- the row it read FOR UPDATE not left locked', async () => {
        expect(await call('CALL UserVerifyEmailToken(?, ?)', [randomUUID(), 'verifyemail'])).toBe(102501);
        expect(await aCommits()).toBe(true);
        expect(await call('CALL UserVerifyEmailToken(?, ?)', [activeToken, 'verifyemail'])).toBe(102502);
        expect(await bLocksToken()).toBe(true);
        expect(await aCommits()).toBe(true);
    });

    it('the successful calls still commit: a new token for the inactive account, then its verification', async () => {
        const token = randomUUID();
        expect(await call('CALL UserSendVerification(?, ?, ?)', [inactive, token, 'verifyemail'])).toBe(0);
        const [t] = await b.query<RowDataPacket[]>("SELECT COUNT(*) AS n FROM `UserTokens` WHERE `UserID` = ? AND `Token` = ? AND `Activity` = 1", [inactiveID, token]);
        expect(Number(t[0]['n'])).toBe(1);
        expect(await call('CALL UserVerifyEmailToken(?, ?)', [token, 'verifyemail'])).toBe(0);
        const [u] = await b.query<RowDataPacket[]>('SELECT `Activity` FROM `Users` WHERE `UserID` = ?', [inactiveID]);
        expect(Number(u[0]['Activity'])).toBe(1);
        expect(await aCommits()).toBe(true);
    });
});
