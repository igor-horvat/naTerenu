import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { familyReference, splitFamily } from './familyFeesRules';
import { type RawLine, lineRows, lineTotals } from '../statements/statementRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * ONE PAYMENT FOR SEVERAL CHILDREN, INSTALMENTS AND CREDITS, ON THE REAL DATABASE (task 77; PLAN §4.22). The task's four
 * cases -- A FAMILY OF THREE WITH ONE PARTIAL PAYMENT, THE SAME PAYMENT IMPORTED TWICE, A CHARGE CANCELLED AFTER AN INSTALMENT
 * WAS PAID, A MEMBER WHO LEAVES WITH A CREDIT -- and around them: the exact family payment with no click, a charge paid
 * separately (the slip says so and is made again), the parent's request for instalments, cash for a family in one entry, two
 * parents, the transfer to a brother, the refunds by cash and by bank, undo of a group.
 *
 *   npx jest familyFees.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 * A throw-away ACTIVE club with a treasurer, an account, a plan; a mother and a father, guardians of three children (Ana,
 * Bruno, Cvita), a grandmother as a helper, a stranger, and a fourth member of another family.
 */
const IBAN = 'HR1210010051863000160';
const PAYER_IBAN = 'HR5723600001100000005';

describeWithMysql('familyFees: family slips, instalments, credits (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let accountID = 0; let planID = 0; let plan2ID = 0;
    const u: Record<string, number> = {};
    const m: Record<string, number> = {};
    const ch: Record<string, number> = {};
    let T = '';
    let fileNo = 0;

    type Sets = Record<string, Array<Record<string, unknown>>>;
    const call = async (sql: string, params: unknown[]): Promise<Sets & { exit: number }> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out: Sets & { exit: number } = { exit: -1 } as Sets & { exit: number };
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Record<string, unknown>;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = typeof first['_set'] === 'string' ? first['_set'] : '';
            if (name) out[name] = rs as Array<Record<string, unknown>>;
        }
        if (out.exit === 117010) {
            const [log] = await conn.query<RowDataPacket[]>('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 3');
            throw new Error(`117010 from ${sql}: ${JSON.stringify(log)}`);
        }
        return out;
    };
    const rows = async (sql: string, p: unknown[] = []) => (await conn.query<RowDataPacket[]>(sql, p))[0] as Array<Record<string, unknown>>;
    const one = async (sql: string, p: unknown[] = []): Promise<unknown> => Object.values((await rows(sql, p))[0] ?? {})[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const js = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;
    const chargeRow = async (id: number) => (await rows('SELECT `AmountCents`, `PaidCents`, `Status`, `Reference`, `Kind` FROM `Charges` WHERE `ChargeID` = ?', [id]))[0];
    const credit = async (member: number): Promise<number> => Number(await one('SELECT IFNULL((SELECT `CreditCents` FROM `MemberCredits` WHERE `MemberID` = ?), 0)', [member]));
    const issue = async (member: number, period: string, plan = planID): Promise<number> => {
        const r = await call('CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [u.treasurer, member, plan, period]);
        expect(r.exit).toBe(0);
        return Number(r['charge'][0]['ChargeID']);
    };
    const line = (o: Partial<RawLine>): RawLine => ({
        bankRef: '', bookingDate: T, valueDate: null, direction: 'in', amountCents: 0, partyName: 'Marija Obitelj', partyIban: PAYER_IBAN,
        model: '', reference: '', description: '', ...o,
    });
    const importLines = async (lines: RawLine[], sha?: string) => {
        fileNo++;
        const t = lineTotals(lines);
        return call('CALL `ClubStatementImport`(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
            u.treasurer, clubID, accountID, 'camt053', `fam-${String(fileNo)}.xml`, '', sha ?? `${String(Date.now()).padStart(20, '0')}${String(fileNo).padStart(44, '0')}`, 100, IBAN,
            String(fileNo), fileNo, T.slice(0, 8) + '01', T, 0, t.creditCents - t.debitCents, t.creditCents, t.debitCents, 0,
            JSON.stringify(lineRows(lines, (i) => `hash-${i}`)), null, '', null, 0,
        ]);
    };
    const linesOf = async (statementID: number) => rows('SELECT * FROM `BankTransactions` WHERE `StatementID` = ? ORDER BY `TransactionID`', [statementID]);
    const makeSlip = async (user: number, charges: number[]) => call('CALL `FamilySlipMake`(?, ?)', [user, JSON.stringify(charges)]);

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, dateStrings: true, multipleStatements: false });
        T = String(await one('SELECT CURDATE()'));
        const stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`, `Address`, `PostalCode`, `City`) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '6'), `Obitelj spec ${stamp}`, `Ob spec ${stamp}`, `ob-spec-${stamp}`, 'active', 'Ulica 1', '10000', 'Zagreb']);
        const user = async (key: string, name: string): Promise<number> => {
            u[key] = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`) VALUES (?, ?, 'Obitelj', 5, 1)", [`fam-${key}-${stamp}@example.com`, name]);
            await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, ?, ?)', [u[key], name, 'Obitelj', '1985-03-03']);
            return u[key];
        };
        await user('treasurer', 'Blaga'); await user('mama', 'Marija'); await user('tata', 'Tomo'); await user('baka', 'Baka'); await user('stranger', 'Stranac');
        await user('other', 'Drugi'); await user('secretary', 'Tajnica');
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'treasurer', CURDATE()), (?, ?, 'secretary', CURDATE())",
            [clubID, u.treasurer, clubID, u.secretary]);
        accountID = await ins("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `IsDefault`) VALUES (?, ?, 'Spec', 1)", [clubID, IBAN]);
        const season = await ins("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, '2026/27', '2026-08-01', '2027-07-31', 1)", [clubID]);
        planID = await ins("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 1, 'Trenarina', 'training', 3000, 'monthly', '', 15)", [clubID, season]);
        plan2ID = await ins("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 2, 'Članarina', 'membership', 12000, 'monthly', '', 20)", [clubID, season]);
        let no = 0;
        for (const [key, name, parents] of [['ana', 'Ana', true], ['bruno', 'Bruno', true], ['cvita', 'Cvita', true], ['dora', 'Dora', false]] as const) {
            no++;
            const person = await ins('INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (NULL, ?, ?, ?)', [name, 'Obitelj', '2016-05-05']);
            if (parents) {
                await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full'), (?, ?, 'father', 'full'), (?, ?, 'grandmother', 'helper')",
                    [person, u.mama, person, u.tata, person, u.baka]);
            } else {
                await conn.query("INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`) VALUES (?, ?, 'mother', 'full')", [person, u.other]);
            }
            m[key] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `PersonID`, `BirthDate`, `JoinedDate`) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [clubID, no, name, 'Obitelj', person, '2016-05-05', '2026-09-01']);
        }
    }, 240000);

    afterAll(async () => {
        // the whole MySQL is thrown away: nothing to delete (the club's conversations would hold it anyway)
        if (conn) await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    it('THE FAMILY REFERENCE: FamilyReference in SQL = familyReference() on random numbers and months; the reader finds it back', async () => {
        for (let i = 0; i < 60; i++) {
            const no = 10000 + Math.floor(Math.random() * 9989999);
            const period = `20${String(26 + (i % 4))}${String((i % 12) + 1).padStart(2, '0')}`;
            await conn.query('CALL `FamilyReference`(?, ?, @r)', [no, period]);
            const sql = String(await one('SELECT @r'));
            expect(sql).toBe(familyReference(no, period));
            const r = lineRows([line({ model: 'HR01', reference: sql, amountCents: 100 })], () => '')[0];
            expect(r['ff']).toBe(no);
            expect(r['fv']).toBe(0);
        }
        await conn.query('CALL `FamilyReference`(?, ?, @r)', [9999, '202612']);
        expect(await one('SELECT @r')).toBeNull();
        expect(familyReference(9999, '202612')).toBeNull();
    });

    let slipA = 0; let refA = '';
    it('A FAMILY SLIP: two to thirty open charges of members the payer pays for, in one club -- one amount, one reference; each charge keeps its own', async () => {
        ch.anaNov = await issue(m.ana, '202611'); ch.brunoNov = await issue(m.bruno, '202611'); ch.cvitaNov = await issue(m.cvita, '202611');
        ch.dora = await issue(m.dora, '202611');
        expect((await makeSlip(u.mama, [ch.anaNov])).exit).toBe(118161);                       // one is not a family
        expect((await makeSlip(u.mama, [ch.anaNov, ch.dora])).exit).toBe(118162);              // not hers to pay for
        expect((await makeSlip(u.stranger, [ch.anaNov, ch.brunoNov])).exit).toBe(118162);
        expect((await makeSlip(u.baka, [ch.anaNov, ch.brunoNov])).exit).toBe(118162);          // a helper who is not the named payer
        const r = await makeSlip(u.mama, [ch.anaNov, ch.brunoNov, ch.cvitaNov]);
        expect(r.exit).toBe(0);
        const s = r['slip'][0];
        slipA = Number(s['FamilySlipID']); refA = String(s['Reference']);
        expect(Number(s['AmountCents'])).toBe(9000);
        expect(s['State']).toBe('open');
        expect(refA).toBe(familyReference(Number(s['No']), String(s['Period'])));
        expect(Number(s['No'])).toBeGreaterThanOrEqual(10000);
        expect(r['charges'].map((c) => Number(c['ChargeID']))).toEqual([ch.anaNov, ch.brunoNov, ch.cvitaNov]);
        // each charge keeps its own reference and slip
        expect((await chargeRow(ch.anaNov))['Reference']).toMatch(/^1-202611-1\d$/);
        // only the maker sees it
        expect((await call('CALL `FamilySlipGet`(?, ?)', [u.tata, slipA])).exit).toBe(118163);
        expect((await call('CALL `FamilySlipGet`(?, ?)', [u.mama, slipA])).exit).toBe(0);
        // the options: her children's open charges
        const o = await call('CALL `FamilySlipOptions`(?)', [u.mama]);
        expect(o.exit).toBe(0);
        expect(o['charges'].map((c) => Number(c['ChargeID'])).sort()).toEqual([ch.anaNov, ch.brunoNov, ch.cvitaNov].sort());
    });

    it('EXACT: a payment with the family reference and the slip\'s amount closes its charges with no click -- one group, a payment per child', async () => {
        const r = await importLines([line({ model: 'HR01', reference: refA, amountCents: 9000 })]);
        expect(r.exit).toBe(0);
        const [l] = await linesOf(Number(r['statement'][0]['StatementID']));
        expect([l['Status'], l['MatchKind']]).toEqual(['matched', 'family']);
        expect(l['DecidedByUserID']).toBeNull();
        const group = Number(l['PaymentGroupID']);
        expect(group).toBeGreaterThan(0);
        for (const id of [ch.anaNov, ch.brunoNov, ch.cvitaNov]) expect((await chargeRow(id))['Status']).toBe('paid');
        const pays = await rows('SELECT `MemberID`, `AmountCents`, `TransactionID`, `ConfirmationNo` FROM `Payments` WHERE `GroupID` = ? ORDER BY `MemberID`', [group]);
        expect(pays.map((p) => [Number(p['MemberID']), Number(p['AmountCents'])])).toEqual([[m.ana, 3000], [m.bruno, 3000], [m.cvita, 3000]]);
        expect(pays.every((p) => Number(p['TransactionID']) === Number(l['TransactionID']) && p['ConfirmationNo'] === null)).toBe(true);
        // the treasury: one entry for the line (one income type), the group's anchor payment on it
        const entries = await rows("SELECT `AmountCents`, `PaymentID`, `TransactionID` FROM `TreasuryEntries` WHERE `ClubID` = ? AND `Source` = 'payment' AND `StornoOfEntryID` IS NULL", [clubID]);
        expect(entries.map((e) => Number(e['AmountCents']))).toEqual([9000]);
        expect((await call('CALL `FamilySlipGet`(?, ?)', [u.mama, slipA]))['slip'][0]['State']).toBe('paid');
    });

    let slipB = 0; let refB = ''; let shortLine = 0; let shortSha = '';
    it('A FAMILY OF THREE WITH ONE PARTIAL PAYMENT: less than the slip is spread oldest due first, SUGGESTED; the treasurer sees the split and confirms', async () => {
        ch.anaDec = await issue(m.ana, '202612'); ch.brunoDec = await issue(m.bruno, '202612'); ch.cvitaDec = await issue(m.cvita, '202612');
        ch.anaJan = await issue(m.ana, '202701');
        const r = await makeSlip(u.tata, [ch.anaJan, ch.cvitaDec, ch.brunoDec, ch.anaDec]);
        expect(r.exit).toBe(0);
        slipB = Number(r['slip'][0]['FamilySlipID']); refB = String(r['slip'][0]['Reference']);
        expect(Number(r['slip'][0]['AmountCents'])).toBe(12000);
        shortSha = `${String(Date.now()).padStart(20, '0')}${'7'.repeat(44)}`;
        const imp = await importLines([line({ model: 'HR01', reference: refB, amountCents: 7500, bankRef: `short-${String(Date.now())}` })], shortSha);
        const [l] = await linesOf(Number(imp['statement'][0]['StatementID']));
        shortLine = Number(l['TransactionID']);
        expect([l['Status'], l['MatchKind']]).toEqual(['suggested', 'family']);
        const sug = js<{ Why: string; Allocations: Array<{ ChargeID: number; AmountCents: number; MemberID: number }>; CreditCents: number }>(l['Suggestion']);
        expect(sug.Why).toBe('familyShort');
        // the written order: December's three (the oldest due, by charge id), then January's -- what is short is the last
        expect(sug.Allocations.map((a) => [a.ChargeID, a.AmountCents])).toEqual([[ch.anaDec, 3000], [ch.brunoDec, 3000], [ch.cvitaDec, 1500]]);
        expect(sug.CreditCents).toBe(0);
        // the twin agrees
        const open = [ch.anaDec, ch.brunoDec, ch.cvitaDec, ch.anaJan].map((id, i) => ({ chargeID: id, memberID: [m.ana, m.bruno, m.cvita, m.ana][i], openCents: 3000,
            dueDate: i === 3 ? '2027-01-15' : '2026-12-15' }));
        expect(splitFamily(open, 7500).allocations.map((a) => [a.chargeID, a.amountCents])).toEqual(sug.Allocations.map((a) => [a.ChargeID, a.AmountCents]));
        // the treasurer's statement shows the members of the split
        const st = await call('CALL `ClubStatementGet`(?, ?)', [u.treasurer, Number(imp['statement'][0]['StatementID'])]);
        expect(st.exit).toBe(0);
        expect((st['familyMembers'] ?? []).map((x) => Number(x['MemberID'])).sort()).toEqual([m.ana, m.bruno, m.cvita].sort());
        // confirm
        const acc = await call('CALL `ClubBankLineFamilyAccept`(?, ?, ?)', [u.treasurer, shortLine, 0]);
        expect(acc.exit).toBe(0);
        expect([(await chargeRow(ch.anaDec))['Status'], (await chargeRow(ch.brunoDec))['Status'], (await chargeRow(ch.cvitaDec))['Status'], (await chargeRow(ch.anaJan))['Status']])
            .toEqual(['paid', 'paid', 'partly', 'open']);
        expect(Number((await chargeRow(ch.cvitaDec))['PaidCents'])).toBe(1500);
        expect(Number(acc['line'][0]['PaymentGroupID'])).toBeGreaterThan(0);
        // the slip now says what is left, and is changed (made again for the rest)
        expect((await call('CALL `FamilySlipGet`(?, ?)', [u.tata, slipB]))['slip'][0]['State']).toBe('changed');
    });

    it('THE SAME PAYMENT IMPORTED TWICE adds nothing: the same file, and the same line in another file', async () => {
        const before = Number(await one('SELECT COUNT(*) FROM `Payments` WHERE `ClubID` = ?', [clubID]));
        const again = await importLines([line({ model: 'HR01', reference: refB, amountCents: 7500 })], shortSha);
        expect(Number(again['statement'][0]['Known'])).toBe(1);
        const bankRef = String(await one('SELECT `BankRef` FROM `BankTransactions` WHERE `TransactionID` = ?', [shortLine]));
        const other = await importLines([line({ model: 'HR01', reference: refB, amountCents: 7500, bankRef })]);
        expect(Number(other['statement'][0]['LinesNew'])).toBe(0);
        expect(Number(await one('SELECT COUNT(*) FROM `Payments` WHERE `ClubID` = ?', [clubID]))).toBe(before);
        expect(Number((await chargeRow(ch.cvitaDec))['PaidCents'])).toBe(1500);
    });

    let slipC = 0;
    it('A CHARGE PAID SEPARATELY: the family slip says so; made again it holds the rest, the old one is replaced; the old reference paid in full = suggested, the rest a credit', async () => {
        const r = await call('CALL `FamilySlipRemake`(?, ?)', [u.tata, slipB]);
        expect(r.exit).toBe(0);
        slipC = Number(r['slip'][0]['FamilySlipID']);
        expect(slipC).not.toBe(slipB);
        expect(Number(r['slip'][0]['AmountCents'])).toBe(4500);   // Cvita's 1500 + Ana's January 3000
        expect((await call('CALL `FamilySlipGet`(?, ?)', [u.tata, slipB]))['slip'][0]['State']).toBe('replaced');
        // cash for Ana's January alone: the new slip changes too
        const cash = await call('CALL `ClubCashPaymentAdd`(?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 3000, JSON.stringify([{ ChargeID: ch.anaJan, AmountCents: 3000 }]), 'Tomo', '']);
        expect(cash.exit).toBe(0);
        const g = await call('CALL `FamilySlipGet`(?, ?)', [u.tata, slipC]);
        expect([g['slip'][0]['State'], Number(g['slip'][0]['Changed'])]).toEqual(['changed', 1]);
        // fewer than two still open: no remake
        expect((await call('CALL `FamilySlipRemake`(?, ?)', [u.tata, slipC])).exit).toBe(118184);
        // the father pays the new slip's full 4500 anyway: suggested (changed); confirmed with the rest as Bruno's credit
        const imp = await importLines([line({ model: 'HR01', reference: String(g['slip'][0]['Reference']), amountCents: 4500 })]);
        const [l] = await linesOf(Number(imp['statement'][0]['StatementID']));
        const sug = js<{ Why: string; CreditCents: number; CreditMemberID: number }>(l['Suggestion']);
        expect([l['Status'], sug.Why, sug.CreditCents]).toEqual(['suggested', 'familyChanged', 3000]);
        expect((await call('CALL `ClubBankLineFamilyAccept`(?, ?, ?)', [u.treasurer, Number(l['TransactionID']), m.dora])).exit).toBe(118166);
        expect((await call('CALL `ClubBankLineFamilyAccept`(?, ?, ?)', [u.treasurer, Number(l['TransactionID']), m.cvita])).exit).toBe(0);
        expect((await chargeRow(ch.cvitaDec))['Status']).toBe('paid');
        expect(await credit(m.cvita)).toBe(3000);
    });

    it('UNDO OF ONE PAYMENT OF A GROUP undoes the whole group; the line is only suggested again', async () => {
        const pid = Number(await one('SELECT `PaymentID` FROM `Payments` WHERE `TransactionID` = ? AND `Status` = \'active\' ORDER BY `PaymentID` LIMIT 1', [shortLine]));
        const u1 = await call('CALL `ClubPaymentUndo`(?, ?, ?)', [u.treasurer, pid, 'Krivo povezano']);
        expect(u1.exit).toBe(0);
        expect(Number(await one("SELECT COUNT(*) FROM `Payments` WHERE `TransactionID` = ? AND `Status` = 'active'", [shortLine]))).toBe(0);
        expect([(await chargeRow(ch.anaDec))['Status'], (await chargeRow(ch.brunoDec))['Status']]).toEqual(['open', 'open']);
        const l = (await rows('SELECT `Status`, `AutoOff`, `PaymentGroupID` FROM `BankTransactions` WHERE `TransactionID` = ?', [shortLine]))[0];
        expect([l['Status'], Number(l['AutoOff']), l['PaymentGroupID']]).toEqual(['unmatched', 1, null]);
        expect(await one('SELECT `Status` FROM `PaymentGroups` WHERE `TransactionID` = ? ORDER BY `GroupID` DESC LIMIT 1', [shortLine])).toBe('undone');
        // the treasury: the group's entry has its storno
        expect(Number(await one("SELECT COUNT(*) FROM `TreasuryEntries` WHERE `ClubID` = ? AND `StornoOfEntryID` IS NOT NULL", [clubID]))).toBeGreaterThanOrEqual(1);
    });

    let groupCash = 0;
    it('CASH FOR A FAMILY in one entry, with one confirmation; the mail goes to the payers of every child', async () => {
        const alloc = [{ ChargeID: ch.anaDec, AmountCents: 3000 }, { ChargeID: ch.brunoDec, AmountCents: 3000 }];
        expect((await call('CALL `ClubCashFamilyPaymentAdd`(?, ?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 6000, JSON.stringify([...alloc, { ChargeID: ch.dora, AmountCents: 3000 }]), 0, 'Marija', ''])).exit).toBe(118182);
        const r = await call('CALL `ClubCashFamilyPaymentAdd`(?, ?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 6500, JSON.stringify(alloc), m.bruno, 'Marija', 'za dvoje']);
        expect(r.exit).toBe(0);
        groupCash = Number(r['group'][0]['GroupID']);
        expect(Number(r['group'][0]['ConfirmationNo'])).toBeGreaterThan(0);
        expect(r['payments'].length).toBe(2);
        expect(Number(await one('SELECT COUNT(*) FROM `Payments` WHERE `GroupID` = ? AND `ConfirmationNo` IS NOT NULL', [groupCash]))).toBe(0);
        expect([(await chargeRow(ch.anaDec))['Status'], (await chargeRow(ch.brunoDec))['Status']]).toEqual(['paid', 'paid']);
        expect(await credit(m.bruno)).toBe(500);
        expect((r['mail'] ?? []).map((x) => Number(x['UserID'])).sort()).toEqual([u.mama, u.tata].sort());
        // one uplatnica in the cash box for the whole group
        expect(Number(await one("SELECT COUNT(*) FROM `TreasuryEntries` WHERE `ClubID` = ? AND `PaymentID` IN (SELECT `PaymentID` FROM `Payments` WHERE `GroupID` = ?) AND `StornoOfEntryID` IS NULL", [clubID, groupCash]))).toBe(1);
    });

    it('TWO PARENTS: each sees what is open and who paid; neither sees the other\'s request; the group\'s confirmation needs every child', async () => {
        const mine = await call('CALL `MemberFeesMineGet`(?, ?)', [u.mama, m.bruno]);
        expect(mine.exit).toBe(0);
        expect((mine['payments'] ?? []).some((p) => Number(p['GroupID']) === groupCash)).toBe(true);
        const theirs = await call('CALL `MemberFeesMineGet`(?, ?)', [u.tata, m.bruno]);
        expect((theirs['payments'] ?? []).some((p) => Number(p['GroupID']) === groupCash)).toBe(true);
        expect((await call('CALL `PaymentGroupMineGet`(?, ?)', [u.tata, groupCash])).exit).toBe(0);
        expect((await call('CALL `PaymentGroupMineGet`(?, ?)', [u.stranger, groupCash])).exit).toBe(118183);
        expect((await call('CALL `PaymentGroupMineGet`(?, ?)', [u.other, groupCash])).exit).toBe(118183);
        const club = await call('CALL `ClubPaymentGroupGet`(?, ?)', [u.treasurer, groupCash]);
        expect(club.exit).toBe(0);
        expect(Number(club['payment'][0]['AmountCents'])).toBe(6500);
        // no contact of the other parent anywhere in the parent's answers
        for (const set of Object.values(mine)) {
            if (!Array.isArray(set)) continue;
            expect(JSON.stringify(set)).not.toContain(`fam-tata-`);
        }
    });

    let request = 0; let parent = 0; const parts: number[] = [];
    it('INSTALMENTS: the mother asks, the club decides; the parts add up to the cent and each has its reference', async () => {
        parent = await issue(m.ana, '202612', plan2ID);
        expect((await call('CALL `InstalmentRequestAdd`(?, ?, ?, ?)', [u.baka, parent, 3, ''])).exit).toBeGreaterThan(0);
        const q = await call('CALL `InstalmentRequestAdd`(?, ?, ?, ?)', [u.mama, parent, 3, 'Molim na tri rate']);
        expect(q.exit).toBe(0);
        request = Number(q['request'][0]['RequestID']);
        expect((q['alerts'] ?? []).map((a) => [Number(a['UserID']), a['Type']])).toEqual([[u.treasurer, 'instalment_asked']]);
        expect((await call('CALL `InstalmentRequestAdd`(?, ?, ?, ?)', [u.tata, parent, 2, ''])).exit).toBe(118169);
        // the father does not see the mother's request
        expect(((await call('CALL `MemberFeesMineGet`(?, ?)', [u.tata, m.ana]))['instalmentRequests'] ?? []).length).toBe(0);
        expect(((await call('CALL `MemberFeesMineGet`(?, ?)', [u.mama, m.ana]))['instalmentRequests'] ?? []).length).toBe(1);
        const day = (n: number) => String(new Date(Date.parse(`${T}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10));
        const bad = [{ DueDate: day(5), AmountCents: 4000 }, { DueDate: day(35), AmountCents: 4000 }, { DueDate: day(65), AmountCents: 3999 }];
        expect((await call('CALL `ClubChargeInstalmentsSet`(?, ?, ?, ?)', [u.treasurer, parent, JSON.stringify(bad), request])).exit).toBe(118168);
        const back = [{ DueDate: day(5), AmountCents: 4000 }, { DueDate: day(3), AmountCents: 4000 }, { DueDate: day(65), AmountCents: 4000 }];
        expect((await call('CALL `ClubChargeInstalmentsSet`(?, ?, ?, ?)', [u.treasurer, parent, JSON.stringify(back), request])).exit).toBe(118168);
        const good = [{ DueDate: day(5), AmountCents: 4000 }, { DueDate: day(35), AmountCents: 4000 }, { DueDate: day(65), AmountCents: 4000 }];
        const r = await call('CALL `ClubChargeInstalmentsSet`(?, ?, ?, ?)', [u.treasurer, parent, JSON.stringify(good), request]);
        expect(r.exit).toBe(0);
        parts.push(...r['parts'].map((p) => Number(p['ChargeID'])));
        expect(parts.length).toBe(3);
        expect(r['parts'].every((p) => /^1-202612-9\d{3}\d$/.test(String(p['Reference'])))).toBe(true);
        expect(r['parts'].reduce((s, p) => s + Number(p['AmountCents']), 0)).toBe(12000);
        expect((await chargeRow(parent))['Status']).toBe('cancelled');
        expect(await one('SELECT `Status` FROM `InstalmentRequests` WHERE `RequestID` = ?', [request])).toBe('approved');
        expect((r['alerts'] ?? []).map((a) => [Number(a['UserID']), a['Type']])).toEqual([[u.mama, 'instalment_decided']]);
        // a split charge cannot be split again, nor issued again by the run
        expect((await call('CALL `ClubChargeInstalmentsSet`(?, ?, ?, ?)', [u.treasurer, parent, JSON.stringify(good), 0])).exit).toBe(118167);
        expect((await call('CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [u.treasurer, m.ana, plan2ID, '202612'])).exit).not.toBe(0);
        // the slips follow the parts: the parent's is replaced
        expect(Number(await one("SELECT COUNT(*) FROM `Slips` WHERE `ChargeID` IN (?, ?, ?)", parts))).toBeGreaterThan(0);
        expect(await one('SELECT `SlipState` FROM `SlipCharges` WHERE `ChargeID` = ? LIMIT 1', [parent])).toBe('replaced');
    });

    it('A CHARGE CANCELLED AFTER AN INSTALMENT WAS PAID: the parts go, what was paid becomes the member\'s credit', async () => {
        expect(await credit(m.ana)).toBe(0);
        const cash = await call('CALL `ClubCashPaymentAdd`(?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 4000, JSON.stringify([{ ChargeID: parts[0], AmountCents: 4000 }]), 'Marija', '']);
        expect(cash.exit).toBe(0);
        expect((await chargeRow(parts[0]))['Status']).toBe('paid');
        // the plain status change still refuses a part with a payment
        expect((await call('CALL `ClubChargeStatusSet`(?, ?, ?, ?)', [u.treasurer, parts[0], 'cancel', 'Ispisala se'])).exit).toBe(117621);
        const r = await call('CALL `ClubChargeCancelToCredit`(?, ?, ?)', [u.treasurer, parent, 'Ispisala se iz programa']);
        expect(r.exit).toBe(0);
        for (const p of parts) expect((await chargeRow(p))['Status']).toBe('cancelled');
        expect(await credit(m.ana)).toBe(4000);
        expect(Number(await one("SELECT COUNT(*) FROM `PaymentAllocations` WHERE `ChargeID` = ? AND `Status` = 'active'", [parts[0]]))).toBe(0);
    });

    it('A MEMBER WHO LEAVES WITH A CREDIT: listed first; paid back in cash (an isplatnica), moved to a brother with the payer\'s consent, paid back by bank', async () => {
        expect((await call('CALL `ClubMemberLeftSet`(?, ?, ?, ?)', [u.secretary, m.ana, T, 'Preselila se'])).exit).toBe(0);
        const list = await call('CALL `ClubCreditsList`(?, ?)', [u.treasurer, clubID]);
        expect(list.exit).toBe(0);
        expect(Number(list['credits'][0]['MemberID'])).toBe(m.ana);
        expect(Number(list['credits'][0]['CreditCents'])).toBe(4000);
        // cash: more than the credit refused; 1500 back, an isplatnica of type refund
        expect((await call('CALL `ClubCreditRefund`(?, ?, ?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 'cash', 5000, 'Marija Obitelj', '', '', ''])).exit).toBe(118174);
        expect((await call('CALL `ClubCreditRefund`(?, ?, ?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 'bank', 1000, 'Marija Obitelj', 'HR12', '', ''])).exit).toBe(118175);
        const cash = await call('CALL `ClubCreditRefund`(?, ?, ?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 'cash', 1500, 'Marija Obitelj', '', '', '']);
        expect(cash.exit).toBe(0);
        const rf = cash['refund'][0];
        expect([rf['Status'], rf['CashDocKind']]).toEqual(['paid', 'isplatnica']);
        expect(Number(rf['CreditLeftCents'])).toBe(2500);
        expect(await one("SELECT `Source` FROM `TreasuryEntries` WHERE `EntryID` = ?", [Number(rf['TreasuryEntryID'])])).toBe('refund');
        // its storno in Blagajna is refused: the refund is cancelled instead
        expect((await call('CALL `ClubTreasuryEntryStorno`(?, ?, ?)', [u.treasurer, Number(rf['TreasuryEntryID']), 'Krivo uneseno'])).exit).toBe(118181);
        // the transfer: a payer who is not theirs refused, a member who is no sibling refused, more than the credit refused
        const tr = (to: number, amount: number, agreed: number, how = 'phone') =>
            call('CALL `ClubCreditTransfer`(?, ?, ?, ?, ?, ?, ?, ?)', [u.treasurer, m.ana, to, amount, agreed, how, T, 'Majka pristala telefonom']);
        expect((await tr(m.dora, 1000, u.mama)).exit).toBe(118178);
        expect((await tr(m.bruno, 1000, u.stranger)).exit).toBe(118178);
        expect((await tr(m.bruno, 1000, u.mama, 'smoke')).exit).toBe(118180);
        expect((await tr(m.bruno, 9000, u.mama)).exit).toBe(118179);
        expect((await tr(m.ana, 1000, u.mama)).exit).toBe(118177);
        const bruno0 = await credit(m.bruno);
        const t = await tr(m.bruno, 1000, u.mama);
        expect(t.exit).toBe(0);
        expect(await credit(m.ana)).toBe(1500);
        expect(await credit(m.bruno)).toBe(bruno0 + 1000);
        expect(await one('SELECT `AgreedByName` FROM `CreditTransfers` WHERE `TransferID` = ?', [Number(t['transfer'][0]['TransferID'])])).toBe('Marija Obitelj');
        // the bank refund: prepared, then the statement's outgoing line pays it
        const bank = await call('CALL `ClubCreditRefund`(?, ?, ?, ?, ?, ?, ?, NULL, ?)', [u.treasurer, m.ana, 'bank', 1500, 'Marija Obitelj', 'HR17 2360 0001 1012 3456 5', '', '']);
        expect(bank.exit).toBe(0);
        expect(bank['refund'][0]['Status']).toBe('prepared');
        expect(await credit(m.ana)).toBe(0);
        const imp = await importLines([line({ direction: 'out', amountCents: 1500, partyName: 'Marija Obitelj', partyIban: 'HR1723600001101234565', description: 'Povrat preplate' })]);
        expect(imp.exit).toBe(0);
        const r2 = (await rows('SELECT `Status`, `TransactionID` FROM `CreditRefunds` WHERE `RefundID` = ?', [Number(bank['refund'][0]['RefundID'])]))[0];
        expect(r2['Status']).toBe('paid');
        expect(Number(r2['TransactionID'])).toBeGreaterThan(0);
        // the cash refund cancelled: its isplatnica reversed, the credit back
        const cancel = await call('CALL `ClubCreditRefundCancel`(?, ?, ?)', [u.treasurer, Number(rf['RefundID']), 'Nije isplaćeno']);
        expect(cancel.exit).toBe(0);
        expect(await credit(m.ana)).toBe(1500);
    });

    it('THE ACCOUNT\'S EXPORT names what the mother did; the erase keeps the club\'s records with a former user\'s name', async () => {
        const ex = await call('CALL `UserDataExportGet`(?, 0)', [u.mama]);
        expect((ex['familySlipsByYou'] ?? []).length).toBe(1);
        expect((ex['instalmentRequestsByYou'] ?? []).length).toBe(1);
        expect((ex['creditTransfersAgreedByYou'] ?? []).length).toBe(1);
        const tex = await call('CALL `UserDataExportGet`(?, 0)', [u.treasurer]);
        expect((tex['paymentGroupsHandledByYou'] ?? []).length).toBeGreaterThanOrEqual(1);
        expect((tex['creditRefundsHandledByYou'] ?? []).length).toBe(2);
        // the erase (our admin, with the export taken): the ids go, the club's rows stay with "Bivši korisnik"
        const admin = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `Role`, `Activity`) VALUES (?, 'Admin', 'Spec', 0, 1)", [`fam-admin-${String(Date.now())}@example.com`]);
        await conn.query("INSERT INTO `DataDeletionRequests` (`UserID`, `Reason`, `Source`, `ExportedAt`) VALUES (?, 'familyFees.db.spec', 'console', NOW())", [u.mama]);
        const email = String(await one('SELECT `Email` FROM `Users` WHERE `UserID` = ?', [u.mama]));
        expect((await call('CALL `AdminUserErase`(?, ?, ?, 0, 1)', [admin, u.mama, email])).exit).toBe(0);
        expect(await rows('SELECT `ByUserID`, `ByName` FROM `FamilySlips` WHERE `FamilySlipID` = ?', [slipA])).toEqual([{ ByUserID: null, ByName: 'Bivši korisnik' }]);
        expect(await rows('SELECT `AskedByUserID`, `AskedByName`, `Note` FROM `InstalmentRequests` WHERE `RequestID` = ?', [request]))
            .toEqual([{ AskedByUserID: null, AskedByName: 'Bivši korisnik', Note: '' }]);
        expect(Number(await one('SELECT COUNT(*) FROM `CreditTransfers` WHERE `AgreedByUserID` = ?', [u.mama]))).toBe(0);
        expect(Number(await one("SELECT COUNT(*) FROM `CreditTransfers` WHERE `ClubID` = ? AND `AgreedByName` = 'Bivši korisnik'", [clubID]))).toBe(1);
    });
});
