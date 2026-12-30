import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { Readable } from 'stream';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { SWEPT_PREFIXES } from '../storage/s3Sweep';
import { NOT_FEE_TYPES } from '../statements/statementRules';
import { attachmentPaths, exportCells, treasuryCsv, treasuryXlsx, treasuryZip } from './treasuryExport';
import {
    EXPORT_COLUMNS, addMonths, balanceDays, cashDocKind, cashDocLabel, closeRefusal, csvCell, eurText, lastDayOf, movement, negativeDays, openDayFor,
    paymentEntryParts, periodTotals, stornoOf, treasuryFileKey, zipSafe,
} from './treasuryRules';

/**
 * THE TREASURY (task 22): the pure rules, the exports, and THE PROCS HELD TO THEIR RULES by reading the SQL. The same rules run on
 * the database in treasury.db.spec.ts (TREASURY_DB_SPEC=1).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const tr = (name: string): string => proc('Treasury', name);
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .flatMap((dir) => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ dir, name: f.replace(/\.sql$/, ''), sql: strip(readFileSync(join(API, 'mysql/proc', dir, f), 'utf8')) })));
const treasuryProcs = readdirSync(join(API, 'mysql/proc/Treasury')).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, ''));

const CASH = 1; const BANK = 2;
const e = (o: { AccountID?: number; ToAccountID?: number | null; Kind: string; AmountCents: number; EntryDate: string }) =>
    ({ AccountID: CASH, ToAccountID: null, ...o });

describe('THE RULES (PLAN §4.14)', () => {
    it('a movement: + in, - out, a transfer - out of an account and + into the other; nothing on a third', () => {
        expect(movement(e({ Kind: 'in', AmountCents: 500, EntryDate: '2026-10-01' }), CASH)).toBe(500);
        expect(movement(e({ Kind: 'out', AmountCents: 500, EntryDate: '2026-10-01' }), CASH)).toBe(-500);
        const t = e({ Kind: 'transfer', ToAccountID: BANK, AmountCents: 300, EntryDate: '2026-10-01' });
        expect([movement(t, CASH), movement(t, BANK), movement(t, 3)]).toEqual([-300, 300, 0]);
    });

    it('TRANSFERS ARE IN NEITHER TOTAL; a storno pair nets to zero', () => {
        const entries = [
            e({ Kind: 'in', AmountCents: 2000, EntryDate: '2026-10-02' }), e({ Kind: 'out', AmountCents: 700, EntryDate: '2026-10-03' }),
            e({ Kind: 'transfer', ToAccountID: BANK, AmountCents: 1000, EntryDate: '2026-10-04' }),
        ];
        expect(periodTotals(entries)).toEqual({ inCents: 2000, outCents: 700, transferCents: 1000 });
        const bad = e({ Kind: 'out', AmountCents: 999, EntryDate: '2026-10-05' });
        expect(periodTotals([...entries, bad, stornoOf(bad)])).toEqual({ inCents: 2000, outCents: 700, transferCents: 1000 });
        expect(stornoOf(bad)).toMatchObject({ Kind: 'out', AmountCents: -999 });
    });

    it('the balance day by day from the opening, and THE NEGATIVE-CASH WARNING: the days below zero', () => {
        const entries = [
            e({ Kind: 'in', AmountCents: 1000, EntryDate: '2026-10-02' }),
            e({ Kind: 'out', AmountCents: 2500, EntryDate: '2026-10-05' }),
            e({ Kind: 'out', AmountCents: 100, EntryDate: '2026-10-05' }),
            e({ Kind: 'transfer', AccountID: BANK, ToAccountID: CASH, AmountCents: 2000, EntryDate: '2026-10-07' }),
            e({ Kind: 'in', AmountCents: 9999, EntryDate: '2026-09-01' }),           // before the opening: not counted
        ];
        expect(balanceDays(1000, '2026-10-01', entries, CASH)).toEqual([
            { day: '2026-10-02', net: 1000, balance: 2000 }, { day: '2026-10-05', net: -2600, balance: -600 }, { day: '2026-10-07', net: 2000, balance: 1400 },
        ]);
        expect(negativeDays(1000, '2026-10-01', entries, CASH)).toEqual([{ day: '2026-10-05', balance: -600 }]);
        expect(negativeDays(5000, '2026-10-01', entries, CASH)).toEqual([]);
        // a balance carried over a long list (the books' page break, task 23): the sum of the parts is the whole
        const many = Array.from({ length: 120 }, (_, i) => e({ Kind: i % 3 === 0 ? 'out' : 'in', AmountCents: 100 + i, EntryDate: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}` }));
        const days = balanceDays(0, null, many, CASH);
        expect(days[days.length - 1].balance).toBe(many.reduce((s, x) => s + movement(x, CASH), 0));
    });

    it('A CLOSED MONTH NEVER CHANGES: a day inside it becomes the first open day; only an ended month closes, once, with no suggestion left', () => {
        expect(openDayFor(null, '2026-10-15')).toBe('2026-10-15');
        expect(openDayFor('202610', '2026-10-15')).toBe('2026-11-01');
        expect(openDayFor('202610', '2026-09-01')).toBe('2026-11-01');
        expect(openDayFor('202610', '2026-11-03')).toBe('2026-11-03');
        expect(openDayFor('202612', '2026-12-31')).toBe('2027-01-01');
        expect([addMonths('202612', 1), addMonths('202601', -1), lastDayOf('202602'), lastDayOf('202812')]).toEqual(['202701', '202512', '2026-02-28', '2028-12-31']);
        expect(closeRefusal('202611', '2026-11-13', null, 0)).toBe(117933);
        expect(closeRefusal('202610', '2026-11-13', '202610', 0)).toBe(117935);
        expect(closeRefusal('202610', '2026-11-13', '202609', 2)).toBe(117934);
        expect(closeRefusal('202610', '2026-11-13', null, 0)).toBe(0);
    });

    it('THE CASH DOCUMENT: cash in = uplatnica, out = isplatnica, a transfer by the cash box\'s side; none off the box', () => {
        expect(cashDocKind({ AccountID: CASH, Kind: 'in' }, CASH)).toBe('uplatnica');
        expect(cashDocKind({ AccountID: CASH, Kind: 'out' }, CASH)).toBe('isplatnica');
        expect(cashDocKind({ AccountID: CASH, ToAccountID: BANK, Kind: 'transfer' }, CASH)).toBe('isplatnica');
        expect(cashDocKind({ AccountID: BANK, ToAccountID: CASH, Kind: 'transfer' }, CASH)).toBe('uplatnica');
        expect(cashDocKind({ AccountID: BANK, Kind: 'in' }, CASH)).toBeNull();
        expect([cashDocLabel('uplatnica', 3, 2026), cashDocLabel('isplatnica', 1, 2026), cashDocLabel(null, null, null)]).toEqual(['U-3/2026', 'I-1/2026', '']);
    });

    it('A PAYMENT\'S ENTRIES: one per income type, largest first; the rest (credit) with the largest, else the last fee\'s type, else membership', () => {
        expect(paymentEntryParts(5500, [{ type: 'training', cents: 3500 }, { type: 'membership', cents: 2000 }], null))
            .toEqual([{ type: 'training', cents: 3500 }, { type: 'membership', cents: 2000 }]);
        expect(paymentEntryParts(6000, [{ type: 'training', cents: 1500 }, { type: 'membership', cents: 2000 }, { type: 'training', cents: 1500 }], null))
            .toEqual([{ type: 'training', cents: 4000 }, { type: 'membership', cents: 2000 }]);
        expect(paymentEntryParts(4000, [], 'camp')).toEqual([{ type: 'camp', cents: 4000 }]);
        expect(paymentEntryParts(4000, [], null)).toEqual([{ type: 'membership', cents: 4000 }]);
        expect(paymentEntryParts(3000, [{ type: 'other', cents: 3000 }], null)).toEqual([{ type: 'other', cents: 3000 }]);
    });
});

describe('THE ACCOUNTANT\'S EXPORT (PLAN §4.14 step 7, §5.12)', () => {
    const accounts = [{ AccountID: 1, Kind: 'cash' }, { AccountID: 2, Kind: 'bank', Iban: 'HR2923600001102345678', BankName: 'Banka' }];
    const entries = [
        { EntryID: 7, EntryDate: '2026-10-20', AccountID: 1, Kind: 'out', AmountCents: 4590, Type: 'equipment', TypeNameHr: 'Oprema', Status: 'booked', Source: 'hand',
            Description: '=HYPERLINK("x")', PartnerName: 'Sport d.o.o.', PartnerOib: '12345678903', DocumentNo: '12-1-1', CashDocKind: 'isplatnica', CashDocNo: 1, CashDocYear: 2026, CreatedByName: 'Blaženka' },
        { EntryID: 8, EntryDate: '2026-10-21', AccountID: 1, Kind: 'out', AmountCents: -4590, Type: 'equipment', TypeNameHr: 'Oprema', Status: 'booked', Source: 'hand',
            Description: 'Storno: x', StornoOfEntryID: 7, CashDocKind: 'isplatnica', CashDocNo: 2, CashDocYear: 2026 },
        { EntryID: 9, EntryDate: '2026-10-22', AccountID: 1, ToAccountID: 2, Kind: 'transfer', AmountCents: 10000, Type: '', Status: 'booked', Source: 'hand' },
    ];
    const files = [{ FileID: 3, EntryID: 7, S3Key: 'treasury/1/a.jpg', FileName: 'račun.jpg', MimeType: 'image/jpeg' }, { FileID: 4, EntryID: 7, S3Key: 'treasury/1/b.pdf', FileName: 'račun.jpg', MimeType: 'application/pdf' }];
    const input = { club: { LegalName: 'NK Primjer', ShortName: 'NK Primjer', Oib: '58204193762' }, accounts, entries, files, from: '2026-10-01', to: '2026-10-31', printedOn: '2026-11-13' };

    it('every row has every column; amounts with a comma, a storno negative, receipts and expenditures in their columns, a transfer in neither', () => {
        const [a, s, t] = entries.map((x) => exportCells(x, accounts));
        expect(a).toHaveLength(EXPORT_COLUMNS.length);
        expect([a[0], a[1], a[3], a[4], a[5], a[7], a[12]]).toEqual(['20.10.2026.', 'Blagajna', 'izdatak', 'Oprema', '45,90', '45,90', 'I-1/2026']);
        expect([s[5], s[7], s[17]]).toEqual(['-45,90', '-45,90', '7']);
        expect([t[2], t[3], t[6], t[7]]).toEqual(['HR2923600001102345678 (Banka)', 'prijenos', '', '']);
        expect([eurText(5), eurText(-123456)]).toEqual(['0,05', '-1234,56']);
    });

    it('THE CSV escapes a formula (= + - @), never a plain number; quotes what must be; starts with a BOM', () => {
        expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
        expect(csvCell('@cmd')).toBe("'@cmd");
        expect(csvCell('-45,90')).toBe('-45,90');
        expect(csvCell('a;b')).toBe('"a;b"');
        const csv = treasuryCsv(input).toString('utf8');
        expect(csv.charCodeAt(0)).toBe(0xFEFF);
        expect(csv.slice(1).split('\r\n')[0]).toBe(EXPORT_COLUMNS.join(';'));
        expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
        expect(csv).toContain('12345678903');
    });

    it('THE EXCEL and THE ZIP: the attachments under prilozi/ with unique names, the readme, a missing file noted (never a broken ZIP)', async () => {
        const xlsx = await treasuryXlsx(input);
        expect(xlsx.subarray(0, 2).toString()).toBe('PK');
        const { byFile, byEntry } = attachmentPaths(entries, files);
        expect(byFile.get(3)).toBe('prilozi/2026-10-20_7_1_račun.jpg');
        expect(byFile.get(4)).toBe('prilozi/2026-10-20_7_2_račun.jpg');
        expect(byEntry.get(7)).toHaveLength(2);
        expect(treasuryFileKey(5, 'u', 'pdf')).toBe('treasury/5/u.pdf');
        expect(zipSafe('../a/b:c.pdf')).toBe('.._a_b_c.pdf');
        const zip = await treasuryZip(input, (key) => Promise.resolve(key.endsWith('a.jpg') ? Readable.from([Buffer.from('JPEGDATA')]) : null));
        const chunks: Buffer[] = [];
        for await (const c of zip) chunks.push(c as Buffer);
        const all = Buffer.concat(chunks);
        expect(all.subarray(0, 2).toString()).toBe('PK');
        const names = all.toString('latin1');
        for (const n of ['unosi.csv', 'unosi.xlsx', 'PROCITAJ-ME.txt']) expect(names).toContain(n);
        expect(all.includes(Buffer.from('prilozi/2026-10-20_7_1_račun.jpg', 'utf8'))).toBe(true);
        expect(all.includes(Buffer.from('JPEGDATA'))).toBe(true);
    });
});

describe('THE PROCS, HELD TO THEIR RULES (PLAN §4.14, §5.12)', () => {
    it('THE ONE WRITER: only TreasuryEntryInsert inserts an entry; it alone asks the cash counter for an uplatnica / isplatnica, after the open day', () => {
        const inserters = allProcs().filter((p) => /INSERT INTO `TreasuryEntries`/.test(p.sql)).map((p) => p.name);
        expect(inserters).toEqual(['TreasuryEntryInsert']);
        const ins = tr('TreasuryEntryInsert');
        expect(ins.indexOf('CALL `TreasuryOpenDayGet`(_AccountID')).toBeLessThan(ins.indexOf('CALL `CashNumberNext`('));
        expect(ins).toMatch(/SET mydockind = IF\(_Kind = 'in', 'uplatnica', 'isplatnica'\);/);
        expect(ins).toMatch(/ELSEIF mycash > 0 AND _Kind = 'transfer' AND IFNULL\(_ToAccountID, 0\) = mycash THEN\s+SET mydockind = 'uplatnica';/);
        expect(ins).toMatch(/CALL `CashNumberNext`\(_ClubID, myyear, mydockind, myno\);/);
    });

    it('NOTHING IS DELETED but a never-numbered suggestion; a correction never moves the amount, the day, the account, the kind or the number', () => {
        const deleters = allProcs().filter((p) => /DELETE FROM `TreasuryEntries`/.test(p.sql));
        expect(deleters.map((p) => p.name)).toEqual(['TreasuryLineEntryMake']);
        expect(deleters[0].sql).toMatch(/DELETE FROM `TreasuryEntries` WHERE `EntryID` = myold AND `Status` = 'suggested' AND `CashDocNo` IS NULL;/);
        for (const t of ['MonthClosings', 'CashCounters']) expect(allProcs().filter((p) => new RegExp(`DELETE FROM \`${t}\``).test(p.sql)).map((p) => p.name)).toEqual([]);
        const updates = allProcs().flatMap((p) => (p.sql.match(/UPDATE `TreasuryEntries` SET[\s\S]*?;/g) ?? []).map((u) => ({ n: p.name, u })));
        expect(updates.length).toBeGreaterThan(0);
        for (const { n, u } of updates) {
            expect({ n, bad: /`(AmountCents|EntryDate|AccountID|ToAccountID|Kind|CashDocNo|CashDocKind|CashDocYear|ClubID)`\s*=/.test(u) }).toEqual({ n, bad: false });
        }
    });

    it('A STORNO is a new entry: the amount negative, dated today (Zagreb), the original names it; a payment\'s entries are storno\'d by undoing the payment', () => {
        const s = tr('TreasuryEntryStornoDo');
        expect(s).toMatch(/DECLARE mytoday DATE DEFAULT DATE\(CONVERT_TZ\(UTC_TIMESTAMP\(\), 'UTC', 'Europe\/Zagreb'\)\);/);
        expect(s).toMatch(/CALL `TreasuryEntryInsert`\(myclub, myacc, NULLIF\(mytoacc, 0\), mytoday, mykind, -myamount,/);
        expect(s).toMatch(/UPDATE `TreasuryEntries` SET `StornoByEntryID` = _StornoID/);
        expect(tr('ClubTreasuryEntryStorno')).toMatch(/IF mysource = 'payment' THEN\s+SELECT 117930 AS exit_code;/);
        const hook = proc('Statements', 'TreasuryPaymentHook');
        expect(hook).toMatch(/CALL `TreasuryEntryStornoDo`\(myentry,/);
        expect(hook).toMatch(/GROUP BY ch\.`IncomeType`/);
    });

    it('A CLOSED MONTH: every hand write and correction asks MonthClosings; the day rule is TreasuryOpenDayGet\'s', () => {
        for (const n of ['ClubTreasuryEntrySave', 'ClubTreasuryFileAdd']) expect({ n, c: /FROM `MonthClosings` mc WHERE mc\.`AccountID` IN \(myacc, mytoacc\) AND mc\.`Month` >= DATE_FORMAT\(/.test(tr(n)) }).toEqual({ n, c: true });
        expect(tr('ClubTreasuryEntrySave')).toMatch(/SELECT 117927 AS exit_code;/);
        expect(tr('ClubTreasuryFileDelete')).toMatch(/SELECT 117940 AS exit_code;/);
        expect(tr('ClubTreasuryAccountSave')).toMatch(/IF EXISTS \(SELECT 1 FROM `MonthClosings` mc WHERE mc\.`AccountID` = _AccountID\) THEN\s+SELECT 117936/);
        expect(proc('Clubs', 'ClubBankAccountSave')).toMatch(/SELECT 117936 AS exit_code;/);
        expect(tr('TreasuryOpenDayGet')).toMatch(/SET _Open = DATE_ADD\(STR_TO_DATE\(CONCAT\(mylast, '01'\), '%Y%m%d'\), INTERVAL 1 MONTH\);/);
        expect(tr('ClubTreasuryMonthClose')).toMatch(/_Month >= DATE_FORMAT\(mytoday, '%Y%m'\) THEN\s+SELECT 117933/);
    });

    it('A BANK ENTRY IS NEVER TYPED: a hand entry on a bank account is refused; a line gets its entry once (TreasuryEntryID), from BankLineMatch and the decisions', () => {
        expect(tr('ClubTreasuryEntrySave')).toMatch(/IF mykind IN \('in', 'out'\) AND myacc <> mycash THEN\s+SELECT 117923 AS exit_code;/);
        expect(tr('TreasuryLineEntryMake')).toMatch(/IF myold > 0 THEN\s+SET _EntryID = myold; LEAVE MyProc;/);
        expect(proc('Statements', 'BankLineMatch')).toMatch(/UPDATE `BankTransactions` SET `Status` = 'outgoing'[^;]*;\s+CALL `TreasuryLineEntryMake`\(_TransactionID, 'auto', 0,/);
        expect(proc('Statements', 'ClubBankLineNotFee')).toMatch(/CALL `TreasuryLineEntryMake`\(_TransactionID, 'auto', IFNULL\(_LinkEntryID, 0\)/);
        expect(proc('Statements', 'ClubBankLineReopen')).toMatch(/START TRANSACTION;\s+CALL `TreasuryLineTakeBack`\(_TransactionID,/);
        // the not-a-fee types are the treasury's income types (and 'transfer', a deposit)
        expect(proc('Statements', 'ClubBankLineNotFee')).toContain(`NOT IN (${NOT_FEE_TYPES.map((x) => `'${x}'`).join(', ')})`);
    });

    it('WHO: every Club* treasury proc asks TreasuryAccess (the president or the treasurer, (Uprava), the guard for a write); 117921 is a 403', () => {
        const a = tr('TreasuryAccess');
        expect(a).toMatch(/IF mypres = 0 AND mytreas = 0 THEN\s+SET _Code = 117002;/);
        expect(a).toMatch(/IF IFNULL\(_Write, 0\) = 1 THEN\s+CALL `ClubFeatureWriteCheck`\(_ClubID, 'treasury', mycode\);/);
        const club = treasuryProcs.filter((n) => n.startsWith('Club'));
        expect(club.sort()).toEqual(['ClubTreasuryAccountSave', 'ClubTreasuryBooksGet', 'ClubTreasuryEntriesList', 'ClubTreasuryEntryGet', 'ClubTreasuryEntrySave', 'ClubTreasuryEntryStorno',
            'ClubTreasuryExportGet', 'ClubTreasuryFileAdd', 'ClubTreasuryFileDelete', 'ClubTreasuryFileGet', 'ClubTreasuryGet', 'ClubTreasuryMonthClose']);
        for (const n of club) {
            const sql = tr(n);
            expect({ n, access: /CALL `TreasuryAccess`\(_UserID, (_ClubID|myclub), /.test(sql) }).toEqual({ n, access: true });
            if (/\b(INSERT INTO|DELETE FROM|UPDATE) `(?!tmp)|CALL `(TreasuryEntryInsert|TreasuryEntryStornoDo)`/.test(sql)) {
                expect({ n, write: /CALL `TreasuryAccess`\(_UserID, (_ClubID|myclub), (1|IF\(IFNULL\(_Apply, 0\) = 1, 1, 0\)), mycode\);/.test(sql) }).toEqual({ n, write: true });
            }
        }
        expect(FORBIDDEN_EXIT_CODES.has(117921)).toBe(true);
    });

    it('THE TYPES: the income types are the fee plans\' and the not-a-fee ones; the seed file and the transform carry the same rows; the files are swept and referenced', () => {
        const seed = readFileSync(join(API, 'mysql/defaultData/treasuryTypes.sql'), 'utf8');
        const inCodes = [...seed.matchAll(/\('in',\s+'(\w+)'/g)].map((m) => m[1]).sort();
        // the charges' income types: the fee plans' five + task 71's 'court' (a court's charge has no plan)
        const fee = /`IncomeType`\s+enum\(([^)]*)\)/.exec(readFileSync(join(API, 'mysql/tables/233_Charges.sql'), 'utf8'))![1].split(',').map((x) => x.replace(/'/g, '').trim());
        expect(fee).toEqual(expect.arrayContaining(/`IncomeType`\s+enum\(([^)]*)\)/.exec(readFileSync(join(API, 'mysql/tables/228_FeePlans.sql'), 'utf8'))![1].split(',').map((x) => x.replace(/'/g, '').trim())));
        expect(inCodes).toEqual([...new Set([...fee, ...NOT_FEE_TYPES.filter((x) => x !== 'transfer')])].sort());
        // task 77: 'refund' (a member's credit paid back: CreditRefunds, by the plan, not the accountant's list)
        // task 83: 'volunteer' (a volunteer's cost paid back, never a reward: VolunteerCosts, by the plan)
        expect([...seed.matchAll(/\('out',\s+'(\w+)'/g)].map((m) => m[1])).toEqual(['rent', 'equipment', 'competition', 'travel', 'coach_fees', 'bank_fees', 'refund', 'volunteer', 'other']);
        const transform = readFileSync(join(API, 'mysql/transform/ver16_to_ver17.sql'), 'utf8');
        const rowsOf = (s: string) => s.slice(s.indexOf('INSERT INTO `tmpTreasuryTypeSeed`'), s.indexOf('INSERT INTO `TreasuryTypes`'));
        // the v17 transform carries the seed's rows as they were then; task 71's court row came with ver22_to_ver23 (an upsert of its own)
        const court = /^\s*\('in',\s+'court',[^\n]*\n/m;
        const refund = /^\s*\('out',\s+'refund',[^\n]*\n/m;
        const volunteer = /^\s*\('out',\s+'volunteer',[^\n]*\n/m;
        expect(rowsOf(transform)).toBe(rowsOf(seed).replace(court, '').replace(refund, '').replace(volunteer, ''));
        expect(readFileSync(join(API, 'mysql/transform/ver32_to_ver33.sql'), 'utf8')).toContain("VALUES ('out', 'volunteer', 'Naknada troškova volontera', 'Volunteer costs', 'plan', 67, 1)");
        expect(readFileSync(join(API, 'mysql/transform/ver26_to_ver27.sql'), 'utf8')).toContain("'out', 'refund', 'Povrat preplate članu', 'Refund to a member', 'plan', 65");
        expect(readFileSync(join(API, 'mysql/transform/ver22_to_ver23.sql'), 'utf8')).toContain("VALUES ('in', 'court', 'Najam terena', 'Court rental', 'plan', 75, 1)");
        for (const t of ['TreasuryTypes', 'TreasuryAccounts', 'TreasuryEntries', 'TreasuryFiles', 'MonthClosings']) expect(transform).toContain(`CREATE TABLE IF NOT EXISTS \`${t}\``);
        expect(SWEPT_PREFIXES).toContain('treasury/');
        expect(readFileSync(join(API, 'mysql/proc/Admin/S3ReferencedKeysGet.sql'), 'utf8')).toContain("'TreasuryFiles.S3Key'");
        // the treasury came with v17; a later task's version keeps it (task 24 made it 18)
        expect(Number(readFileSync(join(API, 'mysql/currentDBversion.txt'), 'utf8').trim())).toBeGreaterThanOrEqual(17);
    });
});
