import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { isoCents, parseCamt053 } from './camt053';
import { CSV_FIELDS, csvLines, findHeaderRow, guessColumns, headerKey, mappingProblem, readCsvTable } from './statementCsv';
import {
    MAX_STATEMENT_BYTES, NOT_FEE_TYPES, type RawLine, StatementFileError, findFeeReference, lineKeys, lineRows, lineTotals, nameKey, parseCents, parseDay,
    splitModel,
} from './statementRules';
import { xmlEvents } from './xmlEvents';

/**
 * BANK STATEMENTS AND MATCHING (task 14; PLAN §4.5, §5.5, §5.12): the readers on THE SAMPLE FILES and on files that must
 * be refused (AN EXTERNAL ENTITY among them), our reference found where people type it, the lines' keys (the same file
 * twice adds nothing), and the stored procedures HELD TO THEIR RULES by reading their SQL. statements.db.spec.ts runs the
 * matching itself against the local database (each case, idempotency, undo, the credit paying the next charge).
 */
const API = join(__dirname, '../../../..');
const SAMPLES = join(API, 'docs/samples');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const st = (name: string): string => proc('Statements', name);
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .filter((d) => !d.includes('.'))
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir: d, name: f.replace(/\.sql$/, ''), sql: proc(d, f.replace(/\.sql$/, '')) })));
const refused = (fn: () => unknown): string => {
    try { fn(); } catch (e) { if (e instanceof StatementFileError) return e.code; throw e; }
    return 'accepted';
};
const refusedAsync = async (fn: () => Promise<unknown>): Promise<string> => {
    try { await fn(); } catch (e) { if (e instanceof StatementFileError) return `${e.code}${e.row ? `@${String(e.row)}` : ''}`; throw e; }
    return 'accepted';
};
const camtOf = (body: string): Buffer => Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><GrpHdr><MsgId>T</MsgId></GrpHdr>${body}</BkToCstmrStmt></Document>`);
const STMT = (iban: string, ntries: string, ccy = 'EUR'): string => `<Stmt><Id>1</Id><ElctrncSeqNb>7</ElctrncSeqNb><Acct><Id><IBAN>${iban}</IBAN></Id><Ccy>${ccy}</Ccy></Acct>${ntries}</Stmt>`;
const NTRY = (cents: string, ind = 'CRDT', extra = ''): string =>
    `<Ntry><Amt Ccy="EUR">${cents}</Amt><CdtDbtInd>${ind}</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-11-02</Dt></BookgDt>${extra}</Ntry>`;
const IBAN = 'HR2923600001102345678';

describe('THE camt.053 SAMPLE (docs/samples/izvadak-primjer.xml: hand-made, bin/makeStatementSample.js)', () => {
    const s = parseCamt053(readFileSync(join(SAMPLES, 'izvadak-primjer.xml')));

    it('the account, the number, the period and the booked balances; the balance check adds up', () => {
        expect(s.format).toBe('camt053');
        expect(s.iban).toBe(IBAN);
        expect([s.statementNo, s.seqNo, s.fromDate, s.toDate]).toEqual(['45', 45, '2026-11-02', '2026-11-06']);
        expect([s.openingCents, s.closingCents]).toEqual([125000, 220870]);
        const t = lineTotals(s.lines);
        expect(s.openingCents! + t.creditCents - t.debitCents).toBe(s.closingCents);
    });

    it('13 booked lines (11 in, 2 out), the pending one is skipped; payers, IBANs, references and texts as written', () => {
        expect(s.lines).toHaveLength(13);
        expect(s.skipped).toBe(1);
        expect(s.lines.filter((l) => l.direction === 'in')).toHaveLength(11);
        expect(s.lines[0]).toMatchObject({ bookingDate: '2026-11-02', direction: 'in', amountCents: 3500, partyName: 'IVAN HORVAT', model: '', reference: 'HR01 5-202611-27',
            description: 'Trenarina U11 11/2026 Luka H.' });
        expect(s.lines[0].partyIban).toMatch(/^HR\d{19}$/);
        expect(s.lines[0].bankRef).toMatch(/^\d{17}$/);
        expect(s.lines[3]).toMatchObject({ model: 'HR01', reference: '7-202611-13' });     // Tp/CdOrPrtry/Prtry HR01
        expect(s.lines[12]).toMatchObject({ direction: 'out', amountCents: 530, partyName: '' });
        expect(s.lines[11]).toMatchObject({ direction: 'out', amountCents: 12000, partyName: 'ŠPORTSKI CENTAR PRIMJER' }); // the payee of a debit
    });

    it('OUR REFERENCE on each incoming line: exact x3 (structured, in the description, run together), a wrong digit, none, overpaid, twice', () => {
        const found = s.lines.filter((l) => l.direction === 'in').map((l) => findFeeReference(l));
        expect(found.map((f) => (f ? `${f.content}${f.valid ? '' : '!'}@${f.source}` : '-'))).toEqual([
            '5-202611-27@structured', '8-202611-49@description', '12-202611-14@structured', '7-202611-13!@structured', '-', '-', '4-202611-41@structured',
            '5-202611-27@structured', '-', '-', '-',
        ]);
        expect(found[3]).toMatchObject({ valid: false, memberNo: 7, period: '202611', planNo: 1 });   // P1 still finds Filip
    });
});

describe('REFUSED: an external entity, a DTD, not well formed, too big, another currency or account', () => {
    it('A DOCUMENT TYPE WITH AN EXTERNAL ENTITY is refused before anything is read (117644); nothing is fetched or expanded', () => {
        const xxe = Buffer.from(`<?xml version="1.0"?>
<!DOCTYPE Document [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<Document><BkToCstmrStmt>${STMT(IBAN, NTRY('1.00', 'CRDT', '<AddtlNtryInf>&xxe;</AddtlNtryInf>'))}</BkToCstmrStmt></Document>`);
        expect(refused(() => parseCamt053(xxe))).toBe('117644');
        // the same entity used without a declaration: not expanded either
        expect(refused(() => parseCamt053(camtOf(STMT(IBAN, NTRY('1.00', 'CRDT', '<AddtlNtryInf>&xxe;</AddtlNtryInf>')))))).toBe('117644');
        // "billion laughs": a DTD at all is refused
        const laughs = Buffer.from('<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;">]><Document>&lol2;</Document>');
        expect(refused(() => parseCamt053(laughs))).toBe('117644');
        // a parameter entity / an external DTD
        expect(refused(() => parseCamt053(Buffer.from('<?xml version="1.0"?><!DOCTYPE Document SYSTEM "http://example.com/x.dtd"><Document/>')))).toBe('117644');
    });

    it('the five predefined entities and numeric references are text', () => {
        const ev = [...xmlEvents('<a x="&quot;1&quot;">&lt;b&gt; &amp; &apos;&#269;&#x161;</a>')];
        expect(ev).toEqual([{ type: 'open', name: 'a', attrs: { x: '"1"' } }, { type: 'text', text: '<b> & \'čš' }, { type: 'close', name: 'a' }]);
    });

    it('not XML, not well formed, not a statement (117643); too big (117645); not EUR (117646); two accounts (117647); no line (117651)', () => {
        expect(refused(() => parseCamt053(Buffer.from('Datum;Iznos\n1.1.2026;5')))).toBe('117643');
        expect(refused(() => parseCamt053(Buffer.from('<Document><BkToCstmrStmt><Stmt></BkToCstmrStmt></Document>')))).toBe('117643');
        expect(refused(() => parseCamt053(Buffer.from('<Document><Other/></Document>')))).toBe('117643');
        expect(refused(() => parseCamt053(Buffer.from('<a>1</a><b/>')))).toBe('117643');                 // two roots
        expect(refused(() => parseCamt053(Buffer.from('<a>x & y</a>')))).toBe('117643');               // a bare &
        expect(refused(() => parseCamt053(Buffer.from('<?xml version="1.0" encoding="ISO-8859-2"?><Document/>')))).toBe('117643');
        expect(refused(() => parseCamt053(Buffer.alloc(MAX_STATEMENT_BYTES + 1, 32)))).toBe('117645');
        expect(refused(() => parseCamt053(camtOf(STMT(IBAN, NTRY('1.00'), 'USD'))))).toBe('117646');
        expect(refused(() => parseCamt053(camtOf(STMT(IBAN, NTRY('1.00')) + STMT('HR1210010051863000160', NTRY('2.00')))))).toBe('117647');
        expect(refused(() => parseCamt053(camtOf(STMT(IBAN, ''))))).toBe('117651');
        expect(refused(() => parseCamt053(camtOf(STMT(IBAN, NTRY('1.005')))))).toBe('117643');          // not whole cents
        // a v8+ file: Sts/Cd, Dbtr/Pty/Nm, TxDtls/Amt
        const v8 = parseCamt053(camtOf(STMT(IBAN, `<Ntry><Amt Ccy="EUR">12.50</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>2026-11-03</Dt></BookgDt>
            <NtryDtls><TxDtls><Amt Ccy="EUR">12.50</Amt><RltdPties><Dbtr><Pty><Nm>Ana</Nm></Pty></Dbtr></RltdPties><RmtInf><Ustrd>a</Ustrd><Ustrd>b</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>`)));
        expect(v8.lines[0]).toMatchObject({ amountCents: 1250, partyName: 'Ana', description: 'a b' });
        // a batch: one entry, two transactions with their own amounts -> two lines
        const batch = parseCamt053(camtOf(STMT(IBAN, `<Ntry><Amt Ccy="EUR">30.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-11-03</Dt></BookgDt><AcctSvcrRef>B1</AcctSvcrRef>
            <NtryDtls><TxDtls><AmtDtls><TxAmt><Amt Ccy="EUR">10.00</Amt></TxAmt></AmtDtls></TxDtls><TxDtls><AmtDtls><TxAmt><Amt Ccy="EUR">20.00</Amt></TxAmt></AmtDtls></TxDtls></NtryDtls></Ntry>`)));
        expect(batch.lines.map((l) => [l.amountCents, l.bankRef])).toEqual([[1000, 'B1/1'], [2000, 'B1/2']]);
        expect(isoCents('40.00')).toBe(4000);
        expect(isoCents('0.1')).toBe(10);
    });
});

describe('THE CSV SAMPLE (docs/samples/izvadak-primjer.csv): the header found under the bank\'s lines, the columns guessed', () => {
    it('header row 4, every column guessed, the IBAN above it, 8 lines, "Ukupno" passed over', async () => {
        const t = await readCsvTable(readFileSync(join(SAMPLES, 'izvadak-primjer.csv')));
        expect(t.headerRow).toBe(4);
        expect(t.preambleIban).toBe(IBAN);
        const cols = guessColumns(t.headers);
        expect(cols).toEqual({ date: 0, valueDate: 1, partyName: 2, partyIban: 3, description: 4, model: 5, reference: 6, debit: 7, credit: 8, bankRef: 9 });
        expect(mappingProblem(cols, t.headers.length)).toBe('');
        const s = csvLines(t, cols);
        expect(s.lines).toHaveLength(8);
        expect(s.lines.filter((l) => l.direction === 'out').map((l) => l.amountCents)).toEqual([4510]);
        expect(lineTotals(s.lines).creditCents).toBe(39500);
        expect(s.lines.map((l) => { const f = findFeeReference(l); return f ? `${f.content}${f.valid ? '' : '!'}` : '-'; })).toEqual([
            '6-202611-45', '20-202611-20', '21-202611-22!', '23-202611-25', '-', '20-202611-20', '-', '-',
        ]);
        expect(headerKey(t.headers)).toMatch(/^[0-9a-f]{64}$/);
    });

    it('a mapping without a day or an amount cannot be read (117648); a row with a day and no amount refuses the file at its row (117649)', async () => {
        expect(mappingProblem({ amount: 1 }, 3)).toBe('noDate');
        expect(mappingProblem({ date: 0 }, 3)).toBe('noAmount');
        expect(mappingProblem({ date: 0, amount: 9 }, 3)).toBe('badColumn');
        expect(await refusedAsync(async () => csvLines(await readCsvTable(Buffer.from('Datum;Iznos\n01.11.2026.;5,00\n02.11.2026.;pet\n')), { date: 0, amount: 1 }))).toBe('117649@3');
        const signed = csvLines(await readCsvTable(Buffer.from('Datum;Iznos;Opis\n01.11.2026.;-5,30;naknada\n02.11.2026.;1.234,56;uplata\n')), { date: 0, amount: 1, description: 2 });
        expect(signed.lines.map((l) => [l.direction, l.amountCents])).toEqual([['out', 530], ['in', 123456]]);
        expect(findHeaderRow([['x'], ['Datum', 'Iznos']])).toBe(1);
        expect([...CSV_FIELDS]).toContain('bankRef');
    });
});

describe('OUR REFERENCE, wherever it is typed (PLAN §4.5 step 2: hyphens and spaces ignored, the control digit checked)', () => {
    const f = (model: string, reference: string, description = '') => findFeeReference({ model, reference, description });

    it('the structured field, with or without the model, run together or spaced', () => {
        expect(f('HR01', '1042-202703-36')).toMatchObject({ content: '1042-202703-36', valid: true, memberNo: 1042, period: '202703', planNo: 3 });
        expect(f('', 'HR01 1042-202703-36')?.valid).toBe(true);
        expect(f('', 'HR011042-202703-36')?.valid).toBe(true);
        expect(f('HR01', '1042 - 202703 - 36')?.content).toBe('1042-202703-36');
        expect(f('HR01', '104220270336')).toMatchObject({ content: '1042-202703-36', valid: true });
        expect(f('HR01', '5-202610-03')).toMatchObject({ valid: true, planNo: 0 });      // an opening balance
        expect(splitModel('', 'HR 01 5-202611-27')).toEqual({ model: 'HR01', reference: '5-202611-27' });
    });

    it('a wrong control digit is not valid but P1 still names the member; other models are not ours', () => {
        expect(f('HR01', '1042-202703-37')).toMatchObject({ valid: false, memberNo: 1042, period: '202703', planNo: 3 });
        expect(f('HR00', '1042-202703-36')).toBeNull();
        expect(f('', 'RF18539007547034')).toBeNull();
        expect(f('HR01', '12345')).toBeNull();
    });

    it('typed into the description: with the model, without it (the month in the middle), the valid one preferred', () => {
        expect(f('', '', 'Clanarina HR01 8-202611-49 Nika')).toMatchObject({ content: '8-202611-49', valid: true, source: 'description' });
        expect(f('', '', 'uplata 8-202611-49')).toMatchObject({ content: '8-202611-49', valid: true });
        expect(f('', '', 'HR01: 8 - 202611 - 49')?.valid).toBe(true);
        expect(f('', '', 'za studeni HR01 820261149')?.valid).toBe(true);
        expect(f('HR01', '8-202611-48', 'ispravno: 8-202611-49')).toMatchObject({ content: '8-202611-49', valid: true });
        expect(f('', '', 'tel 091-2026111-22 i 3-55')).toBeNull();
        expect(f('', '', 'Racun 2026-11')).toBeNull();
    });
});

describe('THE SAME LINE TWICE ADDS NOTHING: the line keys', () => {
    const line = (o: Partial<RawLine> = {}): RawLine => ({
        bankRef: '', bookingDate: '2026-11-02', valueDate: null, direction: 'in', amountCents: 3500, partyName: 'Ivan Horvat', partyIban: 'HR1210010051863000160',
        model: 'HR01', reference: '5-202611-27', description: 'x', ...o,
    });

    it('the bank\'s own reference when it is unique in the file; else a hash -- the same file gives the same keys', () => {
        const a = lineKeys([line({ bankRef: 'R1' }), line({ bankRef: 'R2' })]);
        expect(a).toEqual(['r:R1', 'r:R2']);
        const twice = lineKeys([line({ bankRef: 'SAME' }), line({ bankRef: 'SAME', amountCents: 100 })]);
        expect(twice.every((k) => k.startsWith('h:'))).toBe(true);
        expect(lineKeys([line(), line({ amountCents: 100 })])).toEqual(lineKeys([line(), line({ amountCents: 100 })]));
    });

    it('two equal payments of one day are two lines; spacing, case and hyphens do not make a new line', () => {
        const k = lineKeys([line(), line()]);
        expect(k[0]).not.toBe(k[1]);
        expect(lineKeys([line({ reference: '5 - 202611 - 27', partyIban: 'hr12 1001 0051 8630 0016 0' })])[0]).toBe(lineKeys([line()])[0]);
    });

    it('the rows the proc takes: cut to their columns, the IBAN hashed, the reference as found', () => {
        const rows = lineRows([line({ description: 'y'.repeat(900) })], (i) => `hash(${i})`);
        expect(rows[0]).toMatchObject({ io: 'in', a: 3500, pi: 'HR1210010051863000160', ph: 'hash(HR1210010051863000160)', pk: 'horvat ivan', m: 'HR01', rf: '5-202611-27',
            f: '5-202611-27', fs: 'structured', fv: 1, fm: 5, fp: '202611', fl: 2 });
        expect(String(rows[0]['ds'])).toHaveLength(500);
        expect(nameKey('HORVAT  Ivan')).toBe(nameKey('Ivan Horvat'));
        expect(nameKey('Đurđa Šimić')).toBe('durda simic');
    });
});

describe('AMOUNTS AND DAYS as banks print them', () => {
    it('parseCents', () => {
        expect(['35,00', '35.00', '1.234,56', '1,234.56', '1 234,56', '-5,30', '5,30-', '(5,30)', '+12', '35,00 EUR', '1.234', '0,5'].map(parseCents))
            .toEqual([3500, 3500, 123456, 123456, 123456, -530, -530, -530, 1200, 3500, 123400, 50]);
        expect(['', 'pet', '1,234,5', '12,345', '3.5.6'].map(parseCents)).toEqual([null, null, null, null, null]);
    });
    it('parseDay', () => {
        expect(['05.11.2026', '5.11.2026.', '05.11.26', '2026-11-05', '2026-11-05T10:00:00', '05/11/2026', '05-11-2026', '46331'].map(parseDay))
            .toEqual(['2026-11-05', '2026-11-05', '2026-11-05', '2026-11-05', '2026-11-05', '2026-11-05', '2026-11-05', '2026-11-05']);
        expect(['31.02.2026', '2026-13-01', 'Ukupno', '1999-01-01'].map(parseDay)).toEqual([null, null, null, null]);
    });
});

describe('THE PROCS, HELD TO THEIR RULES (PLAN §4.5, §5.12)', () => {
    const statementProcs = readdirSync(join(API, 'mysql/proc/Statements')).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, ''));

    it('MATCHING PAYS WITHOUT A CLICK ONLY ON THE EXACT REFERENCE: one BankLinePay in BankLineMatch, behind a valid digit, the open amount and AutoOff 0', () => {
        const m = st('BankLineMatch');
        expect(m.match(/CALL `BankLinePay`\(/g)).toHaveLength(1);
        expect(m).toMatch(/IF myref <> '' AND myvalid = 1 THEN/);
        expect(m).toMatch(/IF myopen = myamount AND myautooff = 0 THEN\s+CALL `BankLinePay`\(_TransactionID, mymember, JSON_ARRAY\(JSON_OBJECT\('ChargeID', mycharge, 'AmountCents', myamount\)\), 'exact',/);
        // hints, names and contacts only ever suggest
        expect(m).toMatch(/SET `Status` = 'suggested'/);
        expect(m.indexOf('hintIban')).toBeGreaterThan(m.indexOf("'exact'"));
    });

    it('ONE place a payment is made (PaymentMake), ONE place a charge\'s paid amount moves (ChargePaidRecalc, PaymentMake), ONE place a credit is spent', () => {
        const writersOf = (re: RegExp) => allProcs().filter((p) => re.test(p.sql)).map((p) => p.name).sort();
        expect(writersOf(/INSERT INTO `Payments`/)).toEqual(['PaymentMake']);
        // task 77: the credit is spent in ONE place, MemberCreditSpend (MemberCreditApply = it on the oldest open charges)
        expect(writersOf(/INSERT INTO `PaymentAllocations`/)).toEqual(['MemberCreditSpend', 'PaymentMake']);
        expect(writersOf(/(SET|,)\s*(ch\.)?`PaidCents` = /)).toEqual(['ChargePaidRecalc', 'PaymentMake']);
        // task 77: a group of payments (one per child of a family payment) is PaymentMake's, once per member
        expect(writersOf(/CALL `PaymentMake`\(/)).toEqual(['BankLinePay', 'ClubCashPaymentAdd', 'PaymentGroupMake']);
        // the confirmation's number (PaymentMake; a group's: PaymentGroupMake, one for the family) and the uplatnica / isplatnica of a
        // treasury entry (task 22: its one writer)
        expect(writersOf(/CALL `CashNumberNext`\(/)).toEqual(['PaymentGroupMake', 'PaymentMake', 'TreasuryEntryInsert']);
        // a credit pays the next charge: every place a charge is issued calls the credit rule BEFORE its slips
        for (const [dir, name] of [['Fees', 'ChargeRunIssueDo'], ['Fees', 'ClubChargeIssueOne'], ['Fees', 'FeeOpeningInsert']]) {
            const sql = proc(dir, name);
            expect(sql).toMatch(/CALL `MemberCreditApply`\(/);
            expect(sql.indexOf('CALL `MemberCreditApply`(')).toBeLessThan(sql.lastIndexOf(name === 'ChargeRunIssueDo' ? 'CALL `SlipsMakeForRun`(' : 'CALL `SlipsMakeForCharge`('));
        }
        expect(st('PaymentMake')).toMatch(/CALL `MemberCreditApply`\(_MemberID/);
        expect(st('ClubPaymentUndo')).toMatch(/CALL `MemberCreditApply`\(mymember/);
    });

    it('nothing of the money is ever deleted; undo reverses the allocations and keeps the rows', () => {
        for (const t of ['Payments', 'PaymentAllocations', 'BankTransactions', 'BankStatements', 'CashCounters']) {
            expect(allProcs().filter((p) => new RegExp(`DELETE FROM \`${t}\``).test(p.sql)).map((p) => p.name)).toEqual([]);
        }
        const u = st('ClubPaymentUndo');
        // task 77: the payment, or every payment of its group, one by one
        expect(u).toMatch(/IF mygroup > 0 THEN\s+INSERT INTO `tmpUndoPayments` \(`PaymentID`, `MemberID`\)\s+SELECT p\.`PaymentID`, IFNULL\(p\.`MemberID`, 0\) FROM `Payments` p WHERE p\.`GroupID` = mygroup AND p\.`Status` = 'active';/);
        expect(u).toMatch(/UPDATE `PaymentAllocations` SET `Status` = 'undone', `UndoneAt` = NOW\(\) WHERE `PaymentID` = mypid AND `Status` = 'active';/);
        expect(u).toMatch(/SET `Status` = 'unmatched', `PaymentID` = NULL, .*`AutoOff` = 1/s);
        expect(u).toMatch(/CALL `TreasuryPaymentHook`\(mypid, 'undone'\)/);
        expect(st('PaymentMake')).toMatch(/CALL `TreasuryPaymentHook`\(_PaymentID, 'made'\)/);
    });

    it('THE TREASURER AND THE PRESIDENT ONLY (cash too: question 13), every writer behind ClubWriteCheck, refusals as 403s', () => {
        const club = statementProcs.filter((n) => n.startsWith('Club'));
        expect(club.sort()).toEqual(['ClubBankLineAccept', 'ClubBankLineAssign', 'ClubBankLineIgnore', 'ClubBankLineNotFee', 'ClubBankLineReopen', 'ClubCashPaymentAdd',
            'ClubPaymentGet', 'ClubPaymentMailed', 'ClubPaymentUndo', 'ClubPaymentsList', 'ClubStatementCheck', 'ClubStatementGet', 'ClubStatementImport',
            'ClubStatementRematch', 'ClubStatementsList']);
        for (const n of club.filter((x) => x !== 'ClubPaymentMailed')) {
            const sql = st(n);
            expect({ n, access: /CALL `ClubAccessGet`\(/.test(sql), money: /IF mypres = 0 AND mytreas = 0 THEN\s+SELECT 117002 AS exit_code;/.test(sql) })
                .toEqual({ n, access: true, money: true });
            if (/\b(INSERT INTO|UPDATE) `(?!tmp)|CALL `(BankLinePay|BankLineMatch|PaymentMake)`/.test(sql)) expect({ n, write: /CALL `ClubWriteCheck`\(/.test(sql) }).toEqual({ n, write: true });
        }
        expect(st('MemberPaymentGet')).toMatch(/CALL `MemberFeesAccessCheck`\(_UserID, mymember, mycan, mylevel\);/);
        for (const code of [117631, 117635, 117642]) expect(FORBIDDEN_EXIT_CODES.has(code)).toBe(true);
    });

    it('NOTHING IS SENT IN SETUP: the confirmation\'s recipients and the socket\'s watchers both ask ClubSendCheck', () => {
        expect(st('ClubCashPaymentAdd')).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mysend\);\s+IF mysend = 0 THEN\s+CALL `MemberPayersFill`\(_MemberID\);/);
        expect(st('MemberFeeWatchersFill')).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);\s+IF mycode <> 0 THEN\s+LEAVE MyProc;/);
    });

    it('the not-a-fee types are the table\'s; the line keeps them for task 22', () => {
        const t = strip(readFileSync(join(API, 'mysql/tables/239_BankTransactions.sql'), 'utf8'));
        expect(t).toContain(`\`NotFeeType\`       enum('',${NOT_FEE_TYPES.map((x) => `'${x}'`).join(',')})`);
        expect(st('ClubBankLineNotFee')).toContain(`NOT IN (${NOT_FEE_TYPES.map((x) => `'${x}'`).join(', ')})`);
    });

    it('the member card follows the payments by itself: the ledger view has them, the credit is a view (never a stored balance)', () => {
        const l = strip(readFileSync(join(API, 'mysql/tables/246_MemberLedger.sql'), 'utf8'));
        expect(l).toMatch(/UNION ALL\s+SELECT p\.`ClubID`, p\.`MemberID`, p\.`PaidOn`, CAST\('payment' AS CHAR\(16\)\)/);
        const c = strip(readFileSync(join(API, 'mysql/tables/245_MemberCredits.sql'), 'utf8'));
        expect(c).toMatch(/CREATE OR REPLACE VIEW `MemberCredits` AS/);
        const transform = readFileSync(join(API, 'mysql/transform/ver8_to_ver9.sql'), 'utf8');
        for (const t of ['BankStatements', 'BankTransactions', 'CsvMappings', 'Payments', 'PaymentAllocations', 'PayerHints', 'CashCounters']) {
            expect(transform).toContain(`CREATE TABLE IF NOT EXISTS \`${t}\``);
        }
        for (const v of ['MemberCredits', 'MemberLedger']) expect(transform).toContain(`CREATE OR REPLACE VIEW \`${v}\``);
    });
});
