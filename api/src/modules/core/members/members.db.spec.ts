import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE MEMBER NUMBER UNDER PARALLEL INSERTS, AGAINST THE REAL DATABASE (task 08's check). It runs the real
 * procedures, on a MySQL of its own:
 *
 *   npx jest members.db        # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 * It makes a throw-away club, opens several connections and lets each do what ClubMemberSave does -- START TRANSACTION,
 * MemberNumberNext, the member's row, a short wait, COMMIT -- all at once. Every connection must get its own number,
 * with no gap and no duplicate-key error; then two wanted numbers; then the club (and everything under it) is deleted.
 */
const PARALLEL = 8;

describeWithMysql('the member number counter under parallel inserts (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    const conns: Connection[] = [];
    let clubID = 0;

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        for (let i = 0; i < PARALLEL; i++) {
            conns.push(await createConnection({
                ...server().connectOptions,
            }));
        }
        const stamp = String(Date.now());
        const [res] = await conns[0].query(
            'INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '9'), `Spec ${stamp}`, `Spec ${stamp}`, `spec-${stamp}`, 'setup']);
        clubID = (res as { insertId: number }).insertId;
    }, 240000);

    afterAll(async () => {
        if (clubID) await conns[0].query('DELETE FROM `Clubs` WHERE `ClubID` = ?', [clubID]);       // members and the counter go with it
        await Promise.all(conns.map((c) => c.end()));
        await mysqlServer?.stop();
    }, 60000);

    const insertOne = async (c: Connection, i: number, wanted = 0): Promise<number> => {
        await c.query('START TRANSACTION');
        await c.query('CALL `MemberNumberNext`(?, ?, @no)', [clubID, wanted]);
        const [rows] = await c.query<RowDataPacket[]>('SELECT @no AS `No`');
        const no = Number(rows[0]['No']);
        if (no === 0) { await c.query('ROLLBACK'); return 0; }
        await c.query('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`) VALUES (?, ?, ?)', [clubID, no, `Spec ${String(i)}`]);
        await new Promise((r) => setTimeout(r, 60));      // hold the transaction open: the others must wait, not read the same number
        await c.query('COMMIT');
        return no;
    };

    it(`${String(PARALLEL)} inserts at once get ${String(PARALLEL)} different numbers, 1..${String(PARALLEL)}`, async () => {
        const numbers = await Promise.all(conns.map((c, i) => insertOne(c, i)));
        expect([...numbers].sort((a, b) => a - b)).toEqual(Array.from({ length: PARALLEL }, (_, k) => k + 1));
        const [rows] = await conns[0].query<RowDataPacket[]>('SELECT COUNT(*) AS n, COUNT(DISTINCT `MemberNo`) AS d FROM `ClubMembers` WHERE `ClubID` = ?', [clubID]);
        expect(Number(rows[0]['n'])).toBe(PARALLEL);
        expect(Number(rows[0]['d'])).toBe(PARALLEL);
    });

    it('two parallel inserts, again: the next two numbers; a number is never given twice, even after a rollback', async () => {
        const [a, b] = await Promise.all([insertOne(conns[0], 100), insertOne(conns[1], 101)]);
        expect([a, b].sort((x, y) => x - y)).toEqual([PARALLEL + 1, PARALLEL + 2]);
        // an insert that fails after it took a number: the number is not handed out again
        await conns[2].query('START TRANSACTION');
        await conns[2].query('CALL `MemberNumberNext`(?, 0, @no)', [clubID]);
        await conns[2].query('COMMIT');                   // the counter moved, no member was written
        expect(await insertOne(conns[3], 102)).toBe(PARALLEL + 4);
    });

    it('a wanted number: taken when free (the counter jumps to it), refused when it is somebody\'s', async () => {
        expect(await insertOne(conns[0], 200, 500)).toBe(500);
        expect(await insertOne(conns[1], 201, 500)).toBe(0);
        expect(await insertOne(conns[2], 202)).toBe(501);
        expect(await insertOne(conns[3], 203, 3)).toBe(0);            // number 3 is a member's
    });
});
