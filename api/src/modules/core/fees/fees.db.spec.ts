import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { feeReference, isValidHr01, mod11ini } from './feeReference';
import { type FeeRule, chargeAmount, runPeriodFor } from './feeRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE REFERENCE AND THE AMOUNTS, SQL AGAINST TYPESCRIPT, ON THE REAL DATABASE (task 12's check: "computed in a proc
 * and, by the same algorithm, in TypeScript; jest checks both against FINA's examples and against each other on random
 * input"). It runs the real procedures, on a MySQL of its own:
 *
 *   npx jest fees.db        # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 * It makes a throw-away club with a season, a group, plans, members and rules, and deletes it at the end.
 */
describeWithMysql('fees: the procs against the TypeScript twins (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let seasonID = 0; let groupID = 0;
    const one = async <T>(sql: string, params: unknown[] = []): Promise<T> => {
        const [rows] = await conn.query<RowDataPacket[]>(sql, params);
        return Object.values(rows[0] ?? {})[0] as T;
    };
    let seed = 987654321;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, dateStrings: true,
        });
        const stamp = String(Date.now());
        const [club] = await conn.query('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '8'), `Fees spec ${stamp}`, `Fees spec ${stamp}`, `fees-spec-${stamp}`, 'setup']);
        clubID = (club as { insertId: number }).insertId;
        const [season] = await conn.query("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, '2026/27', '2026-08-01', '2027-07-31', 1)", [clubID]);
        seasonID = (season as { insertId: number }).insertId;
        const [section] = await conn.query("INSERT INTO `Sections` (`ClubID`, `SportID`, `Sport`) VALUES (?, (SELECT `SportID` FROM `Sports` WHERE `Code` = 'ostalo'), 'Spec')", [clubID]);
        const [group] = await conn.query("INSERT INTO `ClubGroups` (`ClubID`, `SeasonID`, `SectionID`, `Name`) VALUES (?, ?, ?, 'G')", [clubID, seasonID, (section as { insertId: number }).insertId]);
        groupID = (group as { insertId: number }).insertId;
    }, 240000);

    afterAll(async () => {
        if (clubID) await conn.query('DELETE FROM `Clubs` WHERE `ClubID` = ?', [clubID]);       // plans, members, runs and charges go with it
        await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    const sqlReference = async (memberNo: number, period: string, planNo: number): Promise<string | null> => {
        await conn.query('CALL `FeeReference`(?, ?, ?, @ref)', [memberNo, period, planNo]);
        return one<string | null>('SELECT @ref');
    };

    const sqlMod11 = async (digits: string): Promise<number | null> => {
        await conn.query('CALL `FeeMod11Ini`(?, @k)', [digits]);
        const k = await one<number | null>('SELECT @k');
        return k === null ? null : Number(k);
    };

    it('FINA\'s examples in SQL and in TypeScript: 10230578901 -> 6, 33444555666 -> 9', async () => {
        expect(await sqlMod11('10230578901')).toBe(6);            // "HR01 102 - 3057 - 89016"
        expect(mod11ini('10230578901')).toBe(6);
        expect(await sqlMod11('33444555666')).toBe(9);
        expect(mod11ini('33444555666')).toBe(9);
        expect(await sqlMod11('0')).toBe(0);                      // remainder 0 or 1 -> 0
        expect(await sqlMod11('')).toBeNull();
        expect(await sqlMod11('12a')).toBeNull();
        // and the plan's own example, through the whole reference
        expect(await sqlReference(1042, '202703', 3)).toBe('1042-202703-36');
    });

    it('the check digit: SQL and TypeScript agree on 400 random digit strings of 1 to 20 digits', async () => {
        for (let i = 0; i < 400; i++) {
            let digits = '';
            for (let n = 1 + rnd(20); n > 0; n--) digits += String(rnd(10));
            expect({ digits, k: await sqlMod11(digits) }).toEqual({ digits, k: mod11ini(digits) });
        }
    });

    it('the proc and feeReference() agree on 600 random inputs, and on the limits', async () => {
        for (let i = 0; i < 600; i++) {
            const memberNo = 1 + rnd(i % 4 === 0 ? 999_999_999 : 20_000);
            const planNo = rnd(i % 6 === 0 ? 10_000 : 40);
            const period = `${String(2024 + rnd(30))}${String(1 + rnd(12)).padStart(2, '0')}`;
            const ts = feeReference(memberNo, period, planNo);
            const sql = await sqlReference(memberNo, period, planNo);
            expect({ memberNo, period, planNo, sql }).toEqual({ memberNo, period, planNo, sql: ts });
            expect(isValidHr01(sql ?? '')).toBe(true);
        }
        expect(await sqlReference(1_000_000_000, '202611', 1)).toBeNull();
        expect(feeReference(1_000_000_000, '202611', 1)).toBeNull();
        expect(await sqlReference(5, '202611', 10_000)).toBeNull();
        expect(await sqlReference(5, '202613', 1)).toBeNull();
        expect(await sqlReference(0, '202611', 1)).toBeNull();
    });

    it('FeeMemberPlanAmount and chargeAmount() agree on 150 random plans and rule sets', async () => {
        const [plan] = await conn.query("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `AmountCents`) VALUES (?, ?, 1, 'A', 1)", [clubID, seasonID]);
        const planID = (plan as { insertId: number }).insertId;
        const [other] = await conn.query("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `AmountCents`) VALUES (?, ?, 2, 'B', 1)", [clubID, seasonID]);
        const otherID = (other as { insertId: number }).insertId;
        const [member] = await conn.query("INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`) VALUES (?, 1, 'Spec')", [clubID]);
        const memberID = (member as { insertId: number }).insertId;
        const days = [null, '2026-09-10', '2026-11-01', '2026-11-30', '2027-01-31'];
        for (let i = 0; i < 150; i++) {
            const base = 1 + rnd(i % 3 === 0 ? 20_000 : 99_999);
            await conn.query('UPDATE `FeePlans` SET `AmountCents` = ? WHERE `FeePlanID` = ?', [base, planID]);
            await conn.query('DELETE FROM `MemberFeeRules` WHERE `MemberID` = ?', [memberID]);
            const rules: FeeRule[] = [];
            for (let k = rnd(4); k > 0; k--) {
                const kind = rnd(9) === 0 ? 'exempt' : 'discount';
                const r: FeeRule = {
                    Kind: kind, FeePlanID: [null, planID, otherID][rnd(3)], Percent: kind === 'discount' && rnd(2) ? rnd(101) : 0,
                    AmountCents: kind === 'discount' && rnd(2) ? rnd(base + 500) : 0, FromDate: days[rnd(days.length)], ToDate: days[rnd(days.length)],
                    EndedAt: rnd(6) === 0 ? '2026-11-02 10:00:00' : null,
                };
                rules.push(r);
                await conn.query('INSERT INTO `MemberFeeRules` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `Percent`, `AmountCents`, `Reason`, `FromDate`, `ToDate`, `EndedAt`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [clubID, memberID, r.Kind, r.FeePlanID, r.Percent, r.AmountCents, 'other', r.FromDate, r.ToDate, r.EndedAt]);
            }
            const period = ['202609', '202611', '202612', '202702'][rnd(4)];
            await conn.query('CALL `FeeMemberPlanAmount`(?, ?, ?, @b, @d, @a, @e, @r)', [memberID, planID, period]);
            const [rows] = await conn.query<RowDataPacket[]>('SELECT @b AS b, @d AS d, @a AS a, @e AS e');
            const ts = chargeAmount(base, rules, planID, period);
            expect({ i, period, base: Number(rows[0]['b']), discount: Number(rows[0]['d']), amount: Number(rows[0]['a']), exempt: Number(rows[0]['e']) === 1 })
                .toEqual({ i, period, base, discount: ts.discount, amount: ts.amount, exempt: ts.exempt });
        }
        await conn.query('DELETE FROM `MemberFeeRules` WHERE `MemberID` = ?', [memberID]);
        await conn.query('DELETE FROM `ClubMembers` WHERE `MemberID` = ?', [memberID]);
        await conn.query('DELETE FROM `FeePlans` WHERE `ClubID` = ?', [clubID]);
    });

    it('a run: the amounts with a sibling discount and an exemption; issued once; a second run adds nothing; a member who left gets none', async () => {
        const insert = async (sql: string, params: unknown[]): Promise<number> => ((await conn.query(sql, params))[0] as { insertId: number }).insertId;
        const planID = await insert("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 1, 'Trenarina', 'training', 3500, 'monthly', '', 15)", [clubID, seasonID]);
        await conn.query('INSERT INTO `FeePlanGroups` (`FeePlanID`, `GroupID`) VALUES (?, ?)', [planID, groupID]);
        const members: number[] = [];
        for (let no = 1; no <= 5; no++) {
            const id = await insert('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `LeftDate`) VALUES (?, ?, ?, ?)', [clubID, 100 + no, `M${String(no)}`, no === 5 ? '2026-10-01' : null]);
            members.push(id);
            await conn.query("INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`) VALUES (?, ?, '2026-09-01')", [id, groupID]);
        }
        await conn.query("INSERT INTO `MemberFeeRules` (`ClubID`, `MemberID`, `Kind`, `FeePlanID`, `Percent`, `Reason`) VALUES (?, ?, 'discount', ?, 20, 'sibling')", [clubID, members[1], planID]);
        await conn.query("INSERT INTO `MemberFeeRules` (`ClubID`, `MemberID`, `Kind`, `Reason`, `FromDate`, `ToDate`) VALUES (?, ?, 'exempt', 'social', '2026-11-01', '2026-12-31')", [clubID, members[2]]);

        await conn.query("CALL `ChargeRunDraftDo`(?, '202611', NULL, '', @run, @lines)", [clubID]);
        const runID = Number(await one<number>('SELECT @run'));
        expect(Number(await one<number>('SELECT @lines'))).toBe(4);              // the member who left has no line
        const [lines] = await conn.query<RowDataPacket[]>('SELECT m.`MemberNo`, l.`BaseCents`, l.`DiscountCents`, l.`AmountCents`, l.`Exempt`, l.`DueDate` FROM `ChargeRunLines` l INNER JOIN `ClubMembers` m ON m.`MemberID` = l.`MemberID` WHERE l.`RunID` = ? ORDER BY m.`MemberNo`', [runID]);
        expect(lines.map((l) => [Number(l['MemberNo']), Number(l['BaseCents']), Number(l['DiscountCents']), Number(l['AmountCents']), Number(l['Exempt']), String(l['DueDate'])])).toEqual([
            [101, 3500, 0, 3500, 0, '2026-11-15'],
            [102, 3500, 700, 2800, 0, '2026-11-15'],     // the sibling discount
            [103, 3500, 3500, 0, 1, '2026-11-15'],       // exempt: shown, never issued
            [104, 3500, 0, 3500, 0, '2026-11-15'],
        ]);
        expect(Number(await one<number>('SELECT COUNT(*) FROM `Charges` WHERE `ClubID` = ?', [clubID]))).toBe(0);     // nobody owes a draft

        await conn.query("CALL `ChargeRunIssueDo`(?, NULL, '', 0, @issued, @total)", [runID]);
        expect([Number(await one<number>('SELECT @issued')), Number(await one<number>('SELECT @total'))]).toEqual([3, 9800]);
        const [charges] = await conn.query<RowDataPacket[]>('SELECT m.`MemberNo`, c.`AmountCents`, c.`Reference`, c.`Status`, c.`IncomeType`, c.`PlanNo` FROM `Charges` c INNER JOIN `ClubMembers` m ON m.`MemberID` = c.`MemberID` WHERE c.`ClubID` = ? ORDER BY m.`MemberNo`', [clubID]);
        expect(charges.map((c) => [Number(c['MemberNo']), Number(c['AmountCents']), String(c['Reference']), String(c['Status']), String(c['IncomeType'])])).toEqual([
            [101, 3500, feeReference(101, '202611', 1), 'open', 'training'],
            [102, 2800, feeReference(102, '202611', 1), 'open', 'training'],
            [104, 3500, feeReference(104, '202611', 1), 'open', 'training'],
        ]);

        // the same period again: nothing to charge, no draft kept, no new charge
        await conn.query("CALL `ChargeRunDraftDo`(?, '202611', NULL, '', @run2, @lines2)", [clubID]);
        expect([Number(await one<number>('SELECT @run2')), Number(await one<number>('SELECT @lines2'))]).toEqual([0, 0]);
        expect(Number(await one<number>('SELECT COUNT(*) FROM `Charges` WHERE `ClubID` = ?', [clubID]))).toBe(3);
        // and the table itself refuses a second live charge for the member, the plan and the period
        await expect(conn.query("INSERT INTO `Charges` (`ClubID`, `MemberID`, `PlanNo`, `Period`, `AmountCents`, `DueDate`, `EntryDate`) VALUES (?, ?, 1, '202611', 100, '2026-11-15', '2026-11-01')", [clubID, members[0]]))
            .rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
        // cancelled: the slot is free again
        await conn.query("UPDATE `Charges` SET `Status` = 'cancelled' WHERE `MemberID` = ? AND `Period` = '202611'", [members[0]]);
        await conn.query("CALL `ChargeRunDraftDo`(?, '202611', NULL, '', @run3, @lines3)", [clubID]);
        expect(Number(await one<number>('SELECT @lines3'))).toBe(2);             // member 101 again, and the exempt line
        await conn.query("CALL `ChargeRunIssueDo`(@run3, NULL, '', 1, @issued3, @total3)");
        expect(Number(await one<number>('SELECT @issued3'))).toBe(1);
        expect(Number(await one<number>("SELECT COUNT(*) FROM `Charges` WHERE `ClubID` = ? AND `Live` = 1 AND `Period` = '202611'", [clubID]))).toBe(3);

        // the ledger and the state: member 102 owes 28,00, due 15.11.
        expect(Number(await one<number>('SELECT `BalanceCents` FROM `MemberFeeState` WHERE `MemberID` = ?', [members[1]]))).toBe(2800);
        expect(Number(await one<number>('SELECT SUM(`DebitCents`) FROM `MemberLedger` WHERE `MemberID` = ?', [members[0]]))).toBe(3500);    // the cancelled one counts nothing
    });

    it('the daily step drafts by runPeriodFor(), only for an ACTIVE club, once per period', async () => {
        await conn.query("UPDATE `Clubs` SET `Status` = 'active', `ChargeRunDay` = 25, `AutoIssueCharges` = 1 WHERE `ClubID` = ?", [clubID]);
        expect(runPeriodFor('2026-11-24', 25)).toBeNull();
        await conn.query("CALL `ChargeRunsDaily`('2026-11-24')");
        expect(Number(await one<number>("SELECT COUNT(*) FROM `ChargeRuns` WHERE `ClubID` = ? AND `Period` = '202612'", [clubID]))).toBe(0);
        expect(runPeriodFor('2026-11-25', 25)).toBe('202612');
        await conn.query("CALL `ChargeRunsDaily`('2026-11-25')");
        const [runs] = await conn.query<RowDataPacket[]>("SELECT `Status`, `Auto`, `Lines`, `TotalCents`, `IssuedByUserID` FROM `ChargeRuns` WHERE `ClubID` = ? AND `Period` = '202612'", [clubID]);
        expect(runs.map((r) => [String(r['Status']), Number(r['Auto']), Number(r['Lines']), Number(r['TotalCents']), r['IssuedByUserID']])).toEqual([['issued', 1, 3, 9800, null]]);
        await conn.query("CALL `ChargeRunsDaily`('2026-11-26')");                // again: nothing
        expect(Number(await one<number>("SELECT COUNT(*) FROM `ChargeRuns` WHERE `ClubID` = ? AND `Period` = '202612'", [clubID]))).toBe(1);
        expect(Number(await one<number>("SELECT COUNT(*) FROM `Charges` WHERE `ClubID` = ? AND `Period` = '202612'", [clubID]))).toBe(3);
        await conn.query("UPDATE `Clubs` SET `Status` = 'setup' WHERE `ClubID` = ?", [clubID]);
        await conn.query("CALL `ChargeRunsDaily`('2026-12-27')");                // in setup: skipped
        expect(Number(await one<number>("SELECT COUNT(*) FROM `ChargeRuns` WHERE `ClubID` = ? AND `Period` = '202701'", [clubID]))).toBe(0);
    });
});
