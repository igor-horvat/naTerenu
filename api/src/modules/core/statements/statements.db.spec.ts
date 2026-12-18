import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type RawLine, lineRows, lineTotals } from './statementRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * MATCHING, ON THE REAL DATABASE (task 14's checks: "idempotency, each matching case, undo, the credit paying the next
 * charge"). It runs the real procedures, on a MySQL of its own:
 *
 *   npx jest statements.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 * It makes a throw-away ACTIVE club with a treasurer, a group, four members, two plans, an account and November's charges,
 * imports lines through ClubStatementImport exactly as the API does (lineRows), and deletes the club at the end.
 */
const IBAN = 'HR1210010051863000160';
const PAYER_IBAN = 'HR5723600001100000005';

describeWithMysql('statements: matching, payments, undo, credit (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let userID = 0; let accountID = 0;
    const m: Record<string, number> = {};
    const charge: Record<string, number> = {};
    const ref: Record<string, string> = {};
    /** The same reference with its control digit changed. */
    const wrongDigit = (r: string): string => `${r.slice(0, -1)}${String((Number(r.slice(-1)) + 1) % 10)}`;
    /** A JSON column arrives parsed or as text, by the driver's mood. */
    const js = <T>(v: unknown): T => (typeof v === 'string' ? JSON.parse(v) : v) as T;
    let fileNo = 0;

    type Sets = Record<string, Array<Record<string, unknown>>>;
    const call = async (sql: string, params: unknown[]): Promise<Sets & { exit: number }> => {
        const [res] = await conn.query<RowDataPacket[][]>(sql, params);
        const out: Sets & { exit: number } = { exit: -1 } as Sets & { exit: number };
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Record<string, unknown>;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const name = String(first['_set'] ?? '');
            if (name) out[name] = rs as Array<Record<string, unknown>>;
        }
        return out;
    };
    const one = async <T>(sql: string, params: unknown[] = []): Promise<T> => {
        const [rows] = await conn.query<RowDataPacket[]>(sql, params);
        return Object.values(rows[0] ?? {})[0] as T;
    };
    const line = (o: Partial<RawLine>): RawLine => ({
        bankRef: '', bookingDate: '2026-11-05', valueDate: null, direction: 'in', amountCents: 3500, partyName: 'Petra Primjerić', partyIban: PAYER_IBAN,
        model: '', reference: '', description: '', ...o,
    });
    /** One import, as the controller makes it (sha = a new file unless given). */
    const importLines = async (lines: RawLine[], sha?: string) => {
        fileNo++;
        const t = lineTotals(lines);
        return call('CALL `ClubStatementImport`(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
            userID, clubID, accountID, 'camt053', `spec-${String(fileNo)}.xml`, '', sha ?? `${String(Date.now()).padStart(20, '0')}${String(fileNo).padStart(44, '0')}`, 100, IBAN,
            String(fileNo), fileNo, '2026-11-01', '2026-11-30', 0, t.creditCents - t.debitCents, t.creditCents, t.debitCents, 0,
            JSON.stringify(lineRows(lines, (i) => `hash-${i}`)), null, '', null, 0,
        ]);
    };
    const lineOf = async (statementID: number, n: number) => {
        const [rows] = await conn.query<RowDataPacket[]>('SELECT * FROM `BankTransactions` WHERE `StatementID` = ? ORDER BY `TransactionID` LIMIT 1 OFFSET ?', [statementID, n]);
        return rows[0] as Record<string, unknown>;
    };
    const chargeRow = async (id: number) => {
        const [rows] = await conn.query<RowDataPacket[]>('SELECT `PaidCents`, `Status` FROM `Charges` WHERE `ChargeID` = ?', [id]);
        return rows[0] as { PaidCents: number; Status: string };
    };
    const credit = async (memberID: number): Promise<number> => Number(await one('SELECT IFNULL((SELECT `CreditCents` FROM `MemberCredits` WHERE `MemberID` = ?), 0)', [memberID]));

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, dateStrings: true, multipleStatements: false,
        });
        const stamp = String(Date.now());
        const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '7'), `Statements spec ${stamp}`, `St spec ${stamp}`, `st-spec-${stamp}`, 'active']);
        userID = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`) VALUES (?, 'Spec', 'Blagajnik')", [`st-spec-${stamp}@example.com`]);
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'treasurer', CURDATE())", [clubID, userID]);
        accountID = await ins("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `IsDefault`) VALUES (?, ?, 'Spec', 1)", [clubID, IBAN]);
        const season = await ins("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, '2026/27', '2026-08-01', '2027-07-31', 1)", [clubID]);
        const p1 = await ins("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 1, 'Trenarina', 'training', 3500, 'monthly', '', 15)", [clubID, season]);
        const p2 = await ins("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 2, 'Članarina', 'membership', 2000, 'monthly', '', 20)", [clubID, season]);
        for (const [key, no, name, surname] of [['ana', 1, 'Ana', 'Prva'], ['bo', 2, 'Bo', 'Drugi'], ['lana', 3, 'Lana', 'Matić'], ['dino', 4, 'Dino', 'Četvrti']] as const) {
            m[key] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`) VALUES (?, ?, ?, ?)', [clubID, no, name, surname]);
        }
        for (const [key, member, plan] of [['ana1', m.ana, p1], ['ana2', m.ana, p2], ['bo1', m.bo, p1], ['lana1', m.lana, p1], ['dino1', m.dino, p1]] as const) {
            const r = await call('CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [userID, member, plan, '202611']);
            charge[key] = Number(r['charge']?.[0]?.['ChargeID'] ?? 0);
            ref[key] = String(r['charge']?.[0]?.['Reference'] ?? '');
        }
        charge.p1 = p1; charge.p2 = p2;
    }, 240000);

    afterAll(async () => {
        if (clubID) await conn.query('DELETE FROM `Clubs` WHERE `ClubID` = ?', [clubID]);
        if (userID) await conn.query('DELETE FROM `Users` WHERE `UserID` = ?', [userID]);
        await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    it('the charges are there with their references (member - 202611 - plan + K)', async () => {
        expect(Object.values(charge).every((c) => c > 0)).toBe(true);
        expect(ref.ana1).toMatch(/^1-202611-1\d$/);
        expect(ref.ana2).toMatch(/^1-202611-2\d$/);
    });

    let first = 0;
    it('EACH CASE: exact (structured, in the text) = paid with no click; a wrong digit, a short amount, an overpayment, twice = suggested; a name in the text = suggested; nothing = unmatched; outgoing kept', async () => {
        const r = await importLines([
            line({ model: 'HR01', reference: ref.ana1, partyName: 'Ana Prva st.' }),                              // 0 exact
            line({ description: `clanarina HR01 ${ref.ana2}`, amountCents: 2000, partyName: 'Neki Drugi', partyIban: '' }), // 1 exact, typed
            line({ model: 'HR01', reference: wrongDigit(ref.bo1), partyName: 'Bo Otac', partyIban: '' }),        // 2 wrong digit
            line({ model: 'HR01', reference: ref.lana1, amountCents: 2000, partyName: 'X', partyIban: '' }),     // 3 short
            line({ model: 'HR01', reference: ref.dino1, amountCents: 5000, partyName: 'Y', partyIban: '' }),     // 4 overpaid
            line({ model: 'HR01', reference: ref.ana1, bookingDate: '2026-11-06', partyName: 'Ana Prva st.' }), // 5 twice
            line({ description: 'za Lana Matić studeni', partyName: 'Z', partyIban: '' }),                         // 6 a name
            line({ description: 'donacija', amountCents: 10000, partyName: 'Sponzor d.o.o.', partyIban: '' }),    // 7 nothing
            line({ direction: 'out', amountCents: 530, partyName: '', partyIban: '', description: 'naknada' }),   // 8 out
        ]);
        expect(r.exit).toBe(0);
        const s = r['statement'][0];
        first = Number(s['StatementID']);
        expect([s['LinesNew'], s['Matched'], s['Suggested'], s['Unmatched'], s['Outgoing']].map(Number)).toEqual([9, 2, 5, 1, 1]);
        const got = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => lineOf(first, i)));
        expect(got.map((l) => `${String(l['Status'])}/${String(l['MatchKind'])}`)).toEqual([
            'matched/exact', 'matched/exact', 'suggested/member', 'suggested/member', 'suggested/member', 'suggested/member', 'suggested/name', 'unmatched/', 'outgoing/',
        ]);
        expect(got.slice(2, 7).map((l) => (js<{ Why: string }>(l['Suggestion'])).Why)).toEqual(['wrongDigit', 'amountDiffers', 'amountDiffers', 'chargePaid', 'nameInText']);
        // no click: nobody decided the exact ones
        expect(got[0]['DecidedByUserID']).toBeNull();
        expect(await chargeRow(charge.ana1)).toEqual({ PaidCents: 3500, Status: 'paid' });
        expect(await chargeRow(charge.ana2)).toEqual({ PaidCents: 2000, Status: 'paid' });
        // the suggestions: the named charge first, then the oldest open, the rest a credit; NOTHING paid yet
        const sug = (l: Record<string, unknown>) => js<{ Allocations: Array<{ ChargeID: number; AmountCents: number }>; CreditCents: number }>(l['Suggestion']);
        expect(Number(got[2]['SuggestChargeID'])).toBe(charge.bo1);
        expect(sug(got[3])).toMatchObject({ Allocations: [{ ChargeID: charge.lana1, AmountCents: 2000 }], CreditCents: 0 });
        expect(sug(got[4])).toMatchObject({ Allocations: [{ ChargeID: charge.dino1, AmountCents: 3500 }], CreditCents: 1500 });
        expect(sug(got[5])).toMatchObject({ Allocations: [], CreditCents: 3500 });                  // Ana owes nothing more: all credit
        expect(Number(got[6]['SuggestMemberID'])).toBe(m.lana);
        expect(await chargeRow(charge.bo1)).toEqual({ PaidCents: 0, Status: 'open' });
        // exact matches teach the payer
        expect(Number(await one('SELECT COUNT(*) FROM `PayerHints` WHERE `ClubID` = ? AND `MemberID` = ? AND `IbanHash` = ?', [clubID, m.ana, `hash-${PAYER_IBAN}`]))).toBe(1);
    });

    it('THE SAME FILE TWICE adds nothing (its SHA-256); another file with the same lines adds nothing either (the lines\' keys)', async () => {
        const sha = 'f'.repeat(64);
        const lines = [line({ model: 'HR01', reference: ref.ana1, bankRef: 'BANK-1' }), line({ amountCents: 100, bankRef: 'BANK-2' })];
        const a = await importLines(lines, sha);
        expect(Number(a['statement'][0]['LinesNew'])).toBe(2);
        const again = await importLines(lines, sha);
        expect([again['statement'][0]['Known'], again['statement'][0]['LinesNew']].map(Number)).toEqual([1, 0]);
        expect(Number(again['statement'][0]['StatementID'])).toBe(Number(a['statement'][0]['StatementID']));
        const other = await importLines(lines);                                                       // a new file, the same lines
        expect([other['statement'][0]['Known'], other['statement'][0]['LinesNew'], other['statement'][0]['LinesKnown']].map(Number)).toEqual([0, 0, 2]);
        // and the first file's lines without a bank reference: the hash
        const hashed = await importLines([line({ model: 'HR01', reference: ref.ana1, partyName: 'Ana Prva st.' })]);
        expect(Number(hashed['statement'][0]['LinesNew'])).toBe(0);
    });

    it('ACCEPT a suggestion: the payment by the default rule worked out NOW; the payer is learned and THE NEXT LINE OF THAT PAYER IS SUGGESTED BY THE HINT', async () => {
        const l = await lineOf(first, 2);                                                             // Bo, wrong digit
        const acc = await call('CALL `ClubBankLineAccept`(?, ?)', [userID, l['TransactionID']]);
        expect(acc.exit).toBe(0);
        expect(acc['line'][0]).toMatchObject({ Status: 'matched', MatchKind: 'member' });
        expect(await chargeRow(charge.bo1)).toEqual({ PaidCents: 3500, Status: 'paid' });
        // Lana's name line, accepted: her IBAN (this payer's) is now hers too
        const nameLine = await lineOf(first, 6);
        await conn.query('UPDATE `BankTransactions` SET `PartyIbanHash` = ? WHERE `TransactionID` = ?', ['hash-HR0000LANA', nameLine['TransactionID']]);
        expect((await call('CALL `ClubBankLineAccept`(?, ?)', [userID, nameLine['TransactionID']])).exit).toBe(0);
        const next = await importLines([line({ partyIban: 'HR0000LANA', partyName: 'Neko', description: 'uplata', amountCents: 1000 })]);
        const n = await lineOf(Number(next['statement'][0]['StatementID']), 0);
        expect([n['Status'], n['MatchKind'], Number(n['SuggestMemberID'])]).toEqual(['suggested', 'hint', m.lana]);
        expect(js<{ Why: string }>(n['Suggestion']).Why).toBe('hintIban');
        // a suggestion is never a payment by itself
        expect(n['PaymentID']).toBeNull();
    });

    it('THE CREDIT PAYS THE NEXT CHARGE: Dino\'s overpayment accepted leaves 15,00; December\'s charge is paid 15,00 of it by itself, before its slip', async () => {
        const over = await lineOf(first, 4);
        expect((await call('CALL `ClubBankLineAccept`(?, ?)', [userID, over['TransactionID']])).exit).toBe(0);
        expect(await chargeRow(charge.dino1)).toEqual({ PaidCents: 3500, Status: 'paid' });
        expect(await credit(m.dino)).toBe(1500);
        const dec = await call('CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [userID, m.dino, charge.p1, '202612']);
        expect(Number(dec['charge'][0]['CreditCents'])).toBe(1500);
        expect(await chargeRow(Number(dec['charge'][0]['ChargeID']))).toEqual({ PaidCents: 1500, Status: 'partly' });
        expect(await credit(m.dino)).toBe(0);
        // Ana's twice-paid line accepted: all 35,00 a credit (nothing open) -- then her next charge is paid in full
        const twice = await lineOf(first, 5);
        expect((await call('CALL `ClubBankLineAccept`(?, ?)', [userID, twice['TransactionID']])).exit).toBe(0);
        expect(await credit(m.ana)).toBe(3500);
        const anaDec = await call('CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [userID, m.ana, charge.p1, '202612']);
        expect(await chargeRow(Number(anaDec['charge'][0]['ChargeID']))).toEqual({ PaidCents: 3500, Status: 'paid' });
        expect(Number(anaDec['charge'][0]['Slips'])).toBe(0);                                        // paid: no slip
    });

    it('UNDO a match: the payment and its allocations reversed (the credit\'s too), the line unmatched and never paid automatically again; audited by the API', async () => {
        const twice = await lineOf(first, 5);
        const payment = Number(twice['PaymentID']);
        expect((await call('CALL `ClubPaymentUndo`(?, ?, ?)', [userID, payment, 'x'])).exit).toBe(117612);       // a reason
        const u = await call('CALL `ClubPaymentUndo`(?, ?, ?)', [userID, payment, 'Pogrešno povezano']);
        expect(u.exit).toBe(0);
        expect(u['payment'][0]).toMatchObject({ Status: 'undone' });
        const anaDec = Number(await one("SELECT `ChargeID` FROM `Charges` WHERE `MemberID` = ? AND `Period` = '202612'", [m.ana]));
        expect(await chargeRow(anaDec)).toEqual({ PaidCents: 0, Status: 'open' });                  // the credit it was is gone
        const after = await lineOf(first, 5);
        expect([after['Status'], after['PaymentID'], Number(after['AutoOff'])]).toEqual(['unmatched', null, 1]);
        expect((await call('CALL `ClubPaymentUndo`(?, ?, ?)', [userID, payment, 'opet'])).exit).toBe(117639);
        // the exact line undone, then matched again: only SUGGESTED now
        const exact = await lineOf(first, 0);
        expect((await call('CALL `ClubPaymentUndo`(?, ?, ?)', [userID, Number(exact['PaymentID']), 'Provjera'])).exit).toBe(0);
        expect(await chargeRow(charge.ana1)).toEqual({ PaidCents: 0, Status: 'open' });
        const re = await call('CALL `ClubStatementRematch`(?, ?)', [userID, first]);
        expect(re.exit).toBe(0);
        const again = await lineOf(first, 0);
        expect([again['Status'], again['MatchKind']]).toEqual(['suggested', 'member']);
        expect(js<{ Why: string }>(again['Suggestion']).Why).toBe('manualOnly');
    });

    it('NOT A FEE keeps the type and makes its treasury entry (task 22); IGNORE needs a reason; REOPEN only suggests; a decided line takes no other decision', async () => {
        const donation = await lineOf(first, 7);
        const id = donation['TransactionID'];
        expect((await call('CALL `ClubBankLineNotFee`(?, ?, ?, ?, 0)', [userID, id, 'lottery', ''])).exit).toBe(117638);
        expect((await call('CALL `ClubBankLineNotFee`(?, ?, ?, ?, 0)', [userID, id, 'donation', 'Oprema'])).exit).toBe(0);
        expect(await one('SELECT CONCAT(`Status`, "/", `NotFeeType`) FROM `BankTransactions` WHERE `TransactionID` = ?', [id])).toBe('not_fee/donation');
        // task 22: the line's treasury entry, an income 'donation' on the account
        const entry = Number(await one('SELECT `TreasuryEntryID` FROM `BankTransactions` WHERE `TransactionID` = ?', [id]));
        expect(await one('SELECT CONCAT(`Kind`, "/", `Type`) FROM `TreasuryEntries` WHERE `EntryID` = ?', [entry])).toBe('in/donation');
        expect((await call('CALL `ClubBankLineIgnore`(?, ?, ?)', [userID, id, 'Vraćeno'])).exit).toBe(117636);
        expect((await call('CALL `ClubBankLineReopen`(?, ?)', [userID, id])).exit).toBe(0);
        // ... and "Vratite" stornos it (both rows stay), the line has none again
        expect(Number(await one('SELECT `StornoByEntryID` FROM `TreasuryEntries` WHERE `EntryID` = ?', [entry]))).toBeGreaterThan(0);
        expect(await one('SELECT `TreasuryEntryID` FROM `BankTransactions` WHERE `TransactionID` = ?', [id])).toBeNull();
        expect((await call('CALL `ClubBankLineIgnore`(?, ?, ?)', [userID, id, 'x'])).exit).toBe(117612);
        expect((await call('CALL `ClubBankLineIgnore`(?, ?, ?)', [userID, id, 'Vraćeno platitelju'])).exit).toBe(0);
        const out = await lineOf(first, 8);
        expect((await call('CALL `ClubBankLineAccept`(?, ?)', [userID, out['TransactionID']])).exit).toBe(117636);
    });

    it('PICK BY HAND: the member and the charges; more than is open, or another member\'s charge, is refused (117641); a member of another club too (117637)', async () => {
        const short = await lineOf(first, 3);                                                        // Lana, 20,00
        const id = short['TransactionID'];
        expect((await call('CALL `ClubBankLineAssign`(?, ?, ?, ?)', [userID, id, m.lana, JSON.stringify([{ ChargeID: charge.lana1, AmountCents: 99999 }])])).exit).toBe(117641);
        expect((await call('CALL `ClubBankLineAssign`(?, ?, ?, ?)', [userID, id, m.lana, JSON.stringify([{ ChargeID: charge.bo1, AmountCents: 100 }])])).exit).toBe(117641);
        expect((await call('CALL `ClubBankLineAssign`(?, ?, ?, ?)', [userID, id, 1, JSON.stringify([])])).exit).toBe(117637);
        // November is paid by now (her name line was accepted): December's charge is the one picked
        expect(await chargeRow(charge.lana1)).toEqual({ PaidCents: 3500, Status: 'paid' });
        const dec = Number((await call('CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [userID, m.lana, charge.p1, '202612']))['charge'][0]['ChargeID']);
        const ok = await call('CALL `ClubBankLineAssign`(?, ?, ?, ?)', [userID, id, m.lana, JSON.stringify([{ ChargeID: dec, AmountCents: 2000 }])]);
        expect(ok.exit).toBe(0);
        expect(ok['line'][0]).toMatchObject({ Status: 'matched', MatchKind: 'manual' });
        expect(await chargeRow(dec)).toEqual({ PaidCents: 2000, Status: 'partly' });
    });

    it('CASH: the confirmation numbers come with no gaps, also two at the same time; a coach or a stranger records none', async () => {
        const c2 = await createConnection({
            ...server().connectOptions, dateStrings: true,
        });
        try {
            const cash = (c: Connection) => c.query<RowDataPacket[][]>('CALL `ClubCashPaymentAdd`(?, ?, ?, NULL, ?, NULL, ?)', [userID, m.bo, 1000, 'Otac', '']);
            const [a, b] = await Promise.all([cash(conn), cash(c2)]);
            // a CALL answers [result sets, fields]; the first set is 'payment'
            const no = (res: unknown): number => Number(((res as unknown[][])[0] as Array<Array<Record<string, unknown>>>)[0][0]['ConfirmationNo']);
            const nums = [no(a), no(b)].sort((x, y) => x - y);
            expect(nums[1]).toBe(nums[0] + 1);
            const year = new Date().getFullYear();
            expect(Number(await one('SELECT `LastNo` FROM `CashCounters` WHERE `ClubID` = ? AND `Year` = ? AND `Kind` = ?', [clubID, year, 'confirmation']))).toBe(nums[1]);
        } finally {
            await c2.end();
        }
        const stranger = await call('CALL `ClubCashPaymentAdd`(?, ?, ?, NULL, ?, NULL, ?)', [1, m.bo, 1000, '', '']);
        expect([117501, 117002]).toContain(stranger.exit);
        // Bo's two cash payments of 10,00 had nothing open to pay: they are his credit
        expect(await credit(m.bo)).toBe(2000);
    });
});
