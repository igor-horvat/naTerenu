import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type RawLine, lineRows, lineTotals } from '../statements/statementRules';
import { addMonths, monthOf, negativeDays, paymentEntryParts, periodTotals } from './treasuryRules';
import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';

const API_ROOT = join(__dirname, '../../../..');

/**
 * THE TREASURY ON THE REAL DATABASE (task 22's checks: "the counter under parallel inserts, storno, a closed month, the
 * negative-cash warning, the entry made and reversed with a match, transfers in neither total"). On a MySQL of its own:
 *
 *   npx jest treasury.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo (common/testing/throwawayMysql.helperspec.ts)
 *
 * It makes a throw-away ACTIVE club with a treasurer, an account, two plans and members, works its treasury through the public
 * procs exactly as the API calls them, and deletes the club at the end. Days are counted from today (Zagreb): LAST MONTH is
 * the one that gets closed.
 */
const IBAN = 'HR1210010051863000160';

const zagrebToday = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

describeWithMysql('treasury: entries, cash documents, storno, closing (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0; let userID = 0; let bankAccountID = 0; let cash = 0; let bank = 0;
    const m: Record<string, number> = {};
    const plan: Record<string, number> = {};
    const today = zagrebToday();
    const thisMonth = monthOf(today);
    const lastMonth = addMonths(thisMonth, -1);
    const lm = (d: number) => `${lastMonth.slice(0, 4)}-${lastMonth.slice(4)}-${String(d).padStart(2, '0')}`;
    const year = Number(lastMonth.slice(0, 4));
    let fileNo = 0;

    type Sets = Record<string, Array<Record<string, unknown>>>;
    const call = async (c: Connection, sql: string, params: unknown[]): Promise<Sets & { exit: number }> => {
        const [res] = await c.query<RowDataPacket[][]>(sql, params);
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
    const rows = async (sql: string, params: unknown[] = []) => (await conn.query<RowDataPacket[]>(sql, params))[0] as Array<Record<string, unknown>>;
    const one = async <T>(sql: string, params: unknown[] = []): Promise<T> => Object.values((await rows(sql, params))[0] ?? {})[0] as T;
    /** ClubTreasuryEntrySave as the API calls it for a new entry. */
    const add = (c: Connection, e: { acc?: number; to?: number | null; day: string; kind: string; cents: number; type?: string; desc?: string }) =>
        call(c, 'CALL `ClubTreasuryEntrySave`(?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, 0, 0)',
            [userID, clubID, e.acc ?? cash, e.to ?? null, e.day, e.kind, e.cents, e.type ?? '', e.desc ?? 'spec', 'Partner d.o.o.', 'R-1']);
    const edit = (id: number, type: string | null, desc: string | null, link = 0) =>
        call(conn, 'CALL `ClubTreasuryEntrySave`(?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?, NULL, 0, NULL, NULL, NULL, NULL, ?)', [userID, clubID, id, type, desc, link]);
    const storno = (id: number, reason = 'Pogrešan iznos') => call(conn, 'CALL `ClubTreasuryEntryStorno`(?, ?, ?)', [userID, id, reason]);
    const entry = async (id: number) => (await rows('SELECT * FROM `TreasuryEntries` WHERE `EntryID` = ?', [id]))[0];
    const list = (q: { acc?: number; from?: string; to?: string; kind?: string } = {}) =>
        call(conn, 'CALL `ClubTreasuryEntriesList`(?, ?, ?, ?, ?, ?, ?, ?, ?)', [userID, clubID, q.acc ?? 0, q.kind ?? '', '', '', q.from ?? null, q.to ?? null, '']);
    const importLines = async (lines: RawLine[]) => {
        fileNo++;
        const t = lineTotals(lines);
        return call(conn, 'CALL `ClubStatementImport`(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
            userID, clubID, bankAccountID, 'camt053', `tr-spec-${String(fileNo)}.xml`, '', `${String(Date.now()).padStart(20, '0')}${String(fileNo).padStart(44, '1')}`, 100, IBAN,
            String(fileNo), fileNo, lm(1), today, 0, t.creditCents - t.debitCents, t.creditCents, t.debitCents, 0,
            JSON.stringify(lineRows(lines, (i) => `tr-hash-${String(fileNo)}-${String(i)}`)), null, '', null, 0,
        ]);
    };
    const line = (o: Partial<RawLine>): RawLine => ({
        bankRef: '', bookingDate: today, valueDate: null, direction: 'in', amountCents: 3500, partyName: 'Petra Primjerić', partyIban: '',
        model: '', reference: '', description: '', ...o,
    });
    const lineOf = async (statementID: number, n: number) =>
        (await rows('SELECT * FROM `BankTransactions` WHERE `StatementID` = ? ORDER BY `TransactionID` LIMIT 1 OFFSET ?', [statementID, n]))[0];

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({
            ...server().connectOptions, dateStrings: true, multipleStatements: false,
        });
        const stamp = String(Date.now());
        const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '6'), `Treasury spec ${stamp}`, `Tr spec ${stamp}`, `tr-spec-${stamp}`, 'active']);
        userID = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`) VALUES (?, 'Spec', 'Blagajnica')", [`tr-spec-${stamp}@example.com`]);
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'treasurer', CURDATE())", [clubID, userID]);
        bankAccountID = await ins("INSERT INTO `ClubBankAccounts` (`ClubID`, `Iban`, `BankName`, `IsDefault`, `OpeningBalance`, `OpeningDate`) VALUES (?, ?, 'Spec', 1, 50000, ?)",
            [clubID, IBAN, lm(1)]);
        const season = await ins("INSERT INTO `Seasons` (`ClubID`, `Name`, `StartDate`, `EndDate`, `IsCurrent`) VALUES (?, 'Sezona', ?, ?, 1)", [clubID, `${String(year - 1)}-08-01`, `${String(year + 1)}-07-31`]);
        plan.training = await ins("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 1, 'Trenarina', 'training', 3500, 'monthly', '', 15)", [clubID, season]);
        plan.membership = await ins("INSERT INTO `FeePlans` (`ClubID`, `SeasonID`, `PlanNo`, `Name`, `IncomeType`, `AmountCents`, `Rhythm`, `Months`, `DueDay`) VALUES (?, ?, 2, 'Članarina', 'membership', 2000, 'monthly', '', 20)", [clubID, season]);
        for (const [key, no, name] of [['ana', 1, 'Ana'], ['bo', 2, 'Bo']] as const) {
            m[key] = await ins('INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`) VALUES (?, ?, ?, ?)', [clubID, no, name, 'Specić']);
        }
        const g = await call(conn, 'CALL `ClubTreasuryGet`(?, ?)', [userID, clubID]);
        expect(g.exit).toBe(0);
        cash = Number(g['accounts'].find((a) => a['Kind'] === 'cash')?.['AccountID'] ?? 0);
        bank = Number(g['accounts'].find((a) => a['Kind'] === 'bank')?.['AccountID'] ?? 0);
        expect(cash).toBeGreaterThan(0);
        expect(bank).toBeGreaterThan(0);
        expect((await call(conn, 'CALL `ClubTreasuryAccountSave`(?, ?, ?, ?, ?)', [userID, clubID, cash, 10000, lm(1)])).exit).toBe(0);
    }, 240000);

    afterAll(async () => {
        if (clubID) await conn.query('DELETE FROM `Clubs` WHERE `ClubID` = ?', [clubID]);
        if (userID) await conn.query('DELETE FROM `Users` WHERE `UserID` = ?', [userID]);
        await conn.end();
        await mysqlServer?.stop();
    }, 60000);

    it('THE COUNTER UNDER PARALLEL INSERTS: five cash entries at once get isplatnice 1..5 of the year, no gap, no twin; a refused one takes no number', async () => {
        const extra = await Promise.all([0, 1, 2, 3].map(() => createConnection({
            ...server().connectOptions, dateStrings: true,
        })));
        try {
            const res = await Promise.all([conn, ...extra].map((c, i) => add(c, { day: lm(3), kind: 'out', cents: 100 + i, type: 'equipment' })));
            expect(res.map((r) => r.exit)).toEqual([0, 0, 0, 0, 0]);
            const nos = res.map((r) => Number(r['entry'][0]['CashDocNo'])).sort((a, b) => a - b);
            expect(nos).toEqual([1, 2, 3, 4, 5]);
            expect(res.every((r) => r['entry'][0]['CashDocKind'] === 'isplatnica' && Number(r['entry'][0]['CashDocYear']) === year)).toBe(true);
        } finally {
            await Promise.all(extra.map((c) => c.end()));
        }
        // refused: a bank account typed by hand (117923), an unknown type (117924), the future (117926) -- no number burnt
        expect((await add(conn, { acc: bank, day: lm(3), kind: 'out', cents: 100, type: 'equipment' })).exit).toBe(117923);
        expect((await add(conn, { day: lm(3), kind: 'out', cents: 100, type: 'nonsense' })).exit).toBe(117924);
        expect((await add(conn, { day: '2099-01-01', kind: 'out', cents: 100, type: 'equipment' })).exit).toBe(117926);
        const sixth = await add(conn, { day: lm(4), kind: 'in', cents: 5000, type: 'donation' });
        expect(sixth['entry'][0]).toMatchObject({ CashDocKind: 'uplatnica', CashDocNo: 1 });
        expect(Number(await one('SELECT `LastNo` FROM `CashCounters` WHERE `ClubID` = ? AND `Year` = ? AND `Kind` = ?', [clubID, year, 'isplatnica']))).toBe(5);
    });

    let toStorno = 0;
    it('STORNO keeps both rows: the same kind, the amount negative, dated today, the next number of its kind; not twice; a reason needed', async () => {
        const r = await add(conn, { day: lm(5), kind: 'out', cents: 2500, type: 'travel', desc: 'Put na turnir' });
        toStorno = Number(r['entry'][0]['EntryID']);
        expect((await storno(toStorno, 'x')).exit).toBe(117931);
        const s = await storno(toStorno);
        expect(s.exit).toBe(0);
        const st = s['storno'][0];
        expect(st).toMatchObject({ Kind: 'out', AmountCents: -2500, StornoOfEntryID: toStorno, CashDocKind: 'isplatnica', CashDocNo: 7, EntryDate: today });
        expect(await entry(toStorno)).toMatchObject({ AmountCents: 2500, StornoByEntryID: st['EntryID'], StornoReason: 'Pogrešan iznos' });
        expect((await storno(toStorno)).exit).toBe(117929);
        expect((await storno(Number(st['EntryID']))).exit).toBe(117929);
        expect((await edit(toStorno, null, 'drugo')).exit).toBe(117929);
        // the pair nets to zero
        const pair = await rows('SELECT `Kind`, `AmountCents` FROM `TreasuryEntries` WHERE `EntryID` IN (?, ?)', [toStorno, st['EntryID']]);
        expect(periodTotals(pair as never).outCents).toBe(0);
        expect(Number(await one('SELECT COUNT(*) FROM `TreasuryEntries` WHERE `EntryID` IN (?, ?)', [toStorno, st['EntryID']]))).toBe(2);
    });

    it('THE NEGATIVE-CASH WARNING: an expense bigger than the box saves and says on which day it goes below zero (its twin agrees)', async () => {
        const r = await add(conn, { day: lm(6), kind: 'out', cents: 20000, type: 'rent', desc: 'Dvorana' });
        expect(r.exit).toBe(0);
        expect(Number(r['cash'][0]['NegativeDays'])).toBeGreaterThan(0);
        expect(r['cash'][0]['FirstNegativeDay']).toBe(lm(6));
        const all = await rows('SELECT `AccountID`, `ToAccountID`, `Kind`, `AmountCents`, DATE_FORMAT(`EntryDate`, \'%Y-%m-%d\') AS `EntryDate` FROM `TreasuryEntries` WHERE `ClubID` = ?', [clubID]);
        const twin = negativeDays(10000, lm(1), all as never, cash);
        expect(twin[0]?.day).toBe(lm(6));
        expect(twin.length).toBe(Number(r['cash'][0]['NegativeDays']));
        // the box comes back above zero
        const back = await add(conn, { day: lm(7), kind: 'in', cents: 20000, type: 'bar', desc: 'Šank na turniru' });
        expect(back.exit).toBe(0);
    });

    it('TRANSFERS ARE IN NEITHER TOTAL: a deposit moves the cash box down and the bank up, the totals count receipts and expenditures only', async () => {
        const t = await add(conn, { acc: cash, to: bank, day: lm(8), kind: 'transfer', cents: 3000, desc: 'Polog' });
        expect(t.exit).toBe(0);
        expect(t['entry'][0]).toMatchObject({ Kind: 'transfer', Type: '', CashDocKind: 'isplatnica' });
        expect((await add(conn, { acc: bank, to: bank, day: lm(8), kind: 'transfer', cents: 1 })).exit).toBe(117928);
        const l = await list({ from: lm(1), to: lm(28) });
        const sql = l['totals'][0];
        const twin = periodTotals(l['entries'] as never);
        expect(Number(sql['InCents'])).toBe(twin.inCents);
        expect(Number(sql['OutCents'])).toBe(twin.outCents);
        expect(Number(sql['TransferCents'])).toBe(3000);
        expect(twin.inCents).toBe(5000 + 20000);                                   // the donation and the bar, never the transfer
        // the running balance: the cash box ends at its opening + in - out - the deposit
        const c = await list({ acc: cash });
        const last = c['entries'][c['entries'].length - 1];
        expect(Number(last['BalanceCents'])).toBe(Number(c['totals'][0]['ClosingCents']));
        const b = await list({ acc: bank, kind: 'transfer' });
        expect(Number(b['entries'][0]['MovementCents'])).toBe(3000);
    });

    it('THE ENTRY MADE AND REVERSED WITH A MATCH: the exact reference pays with no click -> the bank entry with the plan\'s type; two plans = two entries; undo = their storno', async () => {
        const c1 = await call(conn, 'CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [userID, m.ana, plan.training, thisMonth]);
        const c2 = await call(conn, 'CALL `ClubChargeIssueOne`(?, ?, ?, ?, NULL, NULL)', [userID, m.ana, plan.membership, thisMonth]);
        const ref1 = String(c1['charge'][0]['Reference']);
        const imp = await importLines([line({ model: 'HR01', reference: ref1, amountCents: 3500 }), line({ amountCents: 9999, partyName: 'Nitko', description: 'xx' })]);
        expect(imp.exit).toBe(0);
        const st = Number(imp['statement'][0]['StatementID']);
        const l0 = await lineOf(st, 0);
        expect(l0['Status']).toBe('matched');
        const e = await rows('SELECT * FROM `TreasuryEntries` WHERE `PaymentID` = ?', [l0['PaymentID']]);
        expect(e).toHaveLength(1);
        expect(e[0]).toMatchObject({ AccountID: bank, Kind: 'in', Type: 'training', Source: 'payment', AmountCents: 3500, TransactionID: l0['TransactionID'], CashDocNo: null });
        expect(Number(l0['TreasuryEntryID'])).toBe(Number(e[0]['EntryID']));
        // cash paying both charges and 500 more: two entries (membership 2000 + training 3500 + the rest 500 with the largest)
        const cash1 = await call(conn, 'CALL `ClubCashPaymentAdd`(?, ?, ?, NULL, ?, NULL, ?)', [userID, m.bo, 6000, 'Otac', '']);
        expect(cash1.exit).toBe(0);
        // Bo had nothing open: all of it is his credit, typed as membership (no fee yet)
        const bo = await rows('SELECT `Type`, `AmountCents`, `CashDocKind` FROM `TreasuryEntries` WHERE `PaymentID` = ?', [cash1['payment'][0]['PaymentID']]);
        expect(bo).toEqual([{ Type: 'membership', AmountCents: 6000, CashDocKind: 'uplatnica' }]);
        expect(paymentEntryParts(6000, [], null)).toEqual([{ type: 'membership', cents: 6000 }]);
        // undo the bank match: its entry is storno'd (dated today), the line is free
        const u = await call(conn, 'CALL `ClubPaymentUndo`(?, ?, ?)', [userID, l0['PaymentID'], 'Krivi član']);
        expect(u.exit).toBe(0);
        const after = await rows('SELECT `EntryID`, `AmountCents`, `StornoOfEntryID`, DATE_FORMAT(`EntryDate`, \'%Y-%m-%d\') AS `Day` FROM `TreasuryEntries` WHERE `PaymentID` = ? ORDER BY `EntryID`', [l0['PaymentID']]);
        expect(after.map((x) => Number(x['AmountCents']))).toEqual([3500, -3500]);
        expect(after[1]).toMatchObject({ StornoOfEntryID: e[0]['EntryID'], Day: today });
        expect((await lineOf(st, 0))['TreasuryEntryID']).toBeNull();
        // a payment's entry is never storno'd from Blagajna
        const boEntry = Number(await one('SELECT `EntryID` FROM `TreasuryEntries` WHERE `PaymentID` = ?', [cash1['payment'][0]['PaymentID']]));
        expect((await storno(boEntry)).exit).toBe(117930);
        // assigned again by hand to Ana's two charges: training + membership -> two entries, the largest first
        const assign = await call(conn, 'CALL `ClubBankLineAssign`(?, ?, ?, ?)', [userID, l0['TransactionID'], m.ana, JSON.stringify([
            { ChargeID: c1['charge'][0]['ChargeID'], AmountCents: 1500 }, { ChargeID: c2['charge'][0]['ChargeID'], AmountCents: 2000 }])]);
        expect(assign.exit).toBe(0);
        const pid = (await lineOf(st, 0))['PaymentID'];
        const two = await rows('SELECT `Type`, `AmountCents` FROM `TreasuryEntries` WHERE `PaymentID` = ? ORDER BY `EntryID`', [pid]);
        expect(two).toEqual([{ Type: 'membership', AmountCents: 2000 }, { Type: 'training', AmountCents: 1500 }]);
    });

    it('A STATEMENT\'S OTHER LINES: outgoing = a suggested expense typed later; "not a fee" = an income; a deposit links the hand-typed transfer; "Vratite" stornos', async () => {
        const imp = await importLines([
            line({ direction: 'out', amountCents: 530, partyName: '', description: 'Naknada banke' }),
            line({ amountCents: 10000, partyName: 'Sponzor d.o.o.', description: 'sponzorstvo' }),
            line({ amountCents: 3000, partyName: 'Klub', description: 'polog gotovine' }),
            line({ direction: 'out', amountCents: 4000, partyName: '', description: 'isplata gotovine' }),
        ]);
        expect(imp.exit).toBe(0);
        const st = Number(imp['statement'][0]['StatementID']);
        const out = await lineOf(st, 0);
        const sug = await entry(Number(out['TreasuryEntryID']));
        expect(sug).toMatchObject({ Status: 'suggested', Kind: 'out', Type: '', AccountID: bank, Source: 'bank_line', AmountCents: 530 });
        // closing last month is refused while a suggestion of it waits? (this one is today's: it does not block last month)
        // typed: booked
        expect((await edit(Number(sug['EntryID']), 'bank_fees', null)).exit).toBe(0);
        expect(await entry(Number(sug['EntryID']))).toMatchObject({ Status: 'booked', Type: 'bank_fees' });
        // not a fee: an income of that type on the bank account
        const sp = await lineOf(st, 1);
        expect((await call(conn, 'CALL `ClubBankLineNotFee`(?, ?, ?, ?, ?)', [userID, sp['TransactionID'], 'sponsorship', 'Sponzor dresova', 0])).exit).toBe(0);
        const spe = await entry(Number((await lineOf(st, 1))['TreasuryEntryID']));
        expect(spe).toMatchObject({ Kind: 'in', Type: 'sponsorship', Source: 'bank_line', AmountCents: 10000, AccountID: bank });
        // the deposit: the hand-typed transfer of last month (3000, cash -> bank) is LINKED, not typed twice
        const dep = await lineOf(st, 2);
        const handTransfer = Number(await one("SELECT `EntryID` FROM `TreasuryEntries` WHERE `ClubID` = ? AND `Kind` = 'transfer' AND `Source` = 'hand'", [clubID]));
        // more than 10 days apart? then name it
        expect((await call(conn, 'CALL `ClubBankLineNotFee`(?, ?, ?, ?, ?)', [userID, dep['TransactionID'], 'transfer', '', handTransfer])).exit).toBe(0);
        expect(Number((await lineOf(st, 2))['TreasuryEntryID'])).toBe(handTransfer);
        expect(Number(await one('SELECT `TransactionID` FROM `TreasuryEntries` WHERE `EntryID` = ?', [handTransfer]))).toBe(Number(dep['TransactionID']));
        // the withdrawal: its suggested expense becomes a transfer bank -> cash with an uplatnica (no hand-typed one exists)
        const wd = await lineOf(st, 3);
        const wsug = Number(wd['TreasuryEntryID']);
        const tr = await edit(wsug, 'transfer', null);
        expect(tr.exit).toBe(0);
        expect(tr['entry'][0]).toMatchObject({ Kind: 'transfer', AccountID: bank, CashDocKind: 'uplatnica', TransactionID: wd['TransactionID'] });
        expect(await entry(wsug)).toBeUndefined();                                 // the suggestion went (never numbered)
        // "Vratite" on the sponsorship line: its entry is storno'd, the line is open again
        expect((await call(conn, 'CALL `ClubBankLineReopen`(?, ?)', [userID, sp['TransactionID']])).exit).toBe(0);
        expect(Number((await entry(Number(spe['EntryID'])))['StornoByEntryID'])).toBeGreaterThan(0);
        expect((await lineOf(st, 1))['TreasuryEntryID']).toBeNull();
        // storno of an outgoing line's expense from Blagajna: the line gets a NEW suggestion to type again
        const s2 = await storno(Number(sug['EntryID']), 'Kriva vrsta');
        expect(s2.exit).toBe(0);
        const again = await entry(Number((await lineOf(st, 0))['TreasuryEntryID']));
        expect(again).toMatchObject({ Status: 'suggested', AmountCents: 530 });
        expect(Number(again['EntryID'])).not.toBe(Number(sug['EntryID']));
    });

    it('A CLOSED MONTH changes only by storno: closing refuses a suggestion, then closes; an edit, a hand entry, a file, the opening are refused; a late line is dated the first open day', async () => {
        // a suggested expense booked LAST MONTH blocks the closing
        const imp = await importLines([line({ direction: 'out', amountCents: 777, bookingDate: lm(20), description: 'Kasna naknada' })]);
        const late = await lineOf(Number(imp['statement'][0]['StatementID']), 0);
        const check = await call(conn, 'CALL `ClubTreasuryMonthClose`(?, ?, 0, ?, 0)', [userID, clubID, lastMonth]);
        expect(check.exit).toBe(0);
        expect(check['result'][0]).toMatchObject({ Blocked: 1, Applied: 0 });
        expect((await call(conn, 'CALL `ClubTreasuryMonthClose`(?, ?, 0, ?, 1)', [userID, clubID, lastMonth])).exit).toBe(117934);
        expect((await edit(Number(late['TreasuryEntryID']), 'bank_fees', null)).exit).toBe(0);
        // this month has not ended
        expect((await call(conn, 'CALL `ClubTreasuryMonthClose`(?, ?, 0, ?, 1)', [userID, clubID, thisMonth])).exit).toBe(117933);
        const closed = await call(conn, 'CALL `ClubTreasuryMonthClose`(?, ?, 0, ?, 1)', [userID, clubID, lastMonth]);
        expect(closed.exit).toBe(0);
        expect(Number(closed['result'][0]['Closed'])).toBe(2);                    // the cash box and the bank, one month each
        expect((await call(conn, 'CALL `ClubTreasuryMonthClose`(?, ?, ?, ?, 1)', [userID, clubID, cash, lastMonth])).exit).toBe(117935);
        // an entry of last month: no edit, no attachment; no new hand entry dated in it; the opening is fixed
        const old = Number(await one("SELECT `EntryID` FROM `TreasuryEntries` WHERE `ClubID` = ? AND `Source` = 'hand' AND `Kind` = 'in' AND `StornoByEntryID` IS NULL ORDER BY `EntryID` LIMIT 1", [clubID]));
        expect((await edit(old, null, 'Ispravak')).exit).toBe(117927);
        expect((await call(conn, 'CALL `ClubTreasuryFileAdd`(?, ?, 1, \'\', \'\', \'\', 0)', [userID, old])).exit).toBe(117927);
        expect((await add(conn, { day: lm(15), kind: 'in', cents: 100, type: 'bar' })).exit).toBe(117927);
        expect((await call(conn, 'CALL `ClubTreasuryAccountSave`(?, ?, ?, ?, ?)', [userID, clubID, cash, 1, lm(1)])).exit).toBe(117936);
        // ... but a storno of it goes, dated today
        const s = await storno(old, 'Ispravak nakon zaključenja');
        expect(s.exit).toBe(0);
        expect(s['storno'][0]['EntryDate']).toBe(today);
        // a line that arrives for the closed month is dated the first open day
        const imp2 = await importLines([line({ direction: 'out', amountCents: 888, bookingDate: lm(25), description: 'Još kasnija naknada' })]);
        const late2 = await lineOf(Number(imp2['statement'][0]['StatementID']), 0);
        const e2 = await rows('SELECT DATE_FORMAT(`EntryDate`, \'%Y-%m-%d\') AS `Day` FROM `TreasuryEntries` WHERE `EntryID` = ?', [late2['TreasuryEntryID']]);
        expect(e2[0]['Day']).toBe(`${thisMonth.slice(0, 4)}-${thisMonth.slice(4)}-01`);
    });

    it('THE BACKFILL runs once: again it adds nothing', async () => {
        const before = Number(await one('SELECT COUNT(*) FROM `TreasuryEntries` WHERE `ClubID` = ?', [clubID]));
        await conn.query('CALL `TreasuryBackfill`(?)', [clubID]);
        await conn.query('CALL `TreasuryBackfill`(?)', [clubID]);
        expect(Number(await one('SELECT COUNT(*) FROM `TreasuryEntries` WHERE `ClubID` = ?', [clubID]))).toBe(before);
    });
});
