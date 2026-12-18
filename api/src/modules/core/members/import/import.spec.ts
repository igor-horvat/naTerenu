import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { HttpStatus } from '@nestjs/common';
import { createHash } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { readSheet } from 'read-excel-file/node';

import { exitCodeStatus } from '../../../../common/database/exitStatus';
import { SWEPT_PREFIXES } from '../../storage/s3Sweep';
import { ImportApplyDto, ImportDryRunDto } from '../dto';
import { type CheckInput, type ExistingMember, checkRows, refineMapping, refusedRows } from './importCheck';
import {
    IMPORT_FIELDS, TEMPLATE_COLUMNS, type ImportField, contactRelationOf, guessField, guessMapping, mappingProblem, mappingToRemember, normHeader,
} from './importColumns';
import { importTemplateXlsx, reasonText, refusedXlsx } from './importFiles';
import { ImportFileError, cellToText, decodeCsv, parseCsv, parseImportFile } from './importParse';
import { nameKey, parseCategory, parseDay, parseImportPhone, parseMemberNo, parseOib, parseSex, splitAddress, splitFullName } from './importValues';

const API = join(__dirname, '../../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (name: string): string => strip(readFileSync(join(API, 'mysql/proc/Import', `${name}.sql`), 'utf8'));
const sample = (name: string): Buffer => readFileSync(join(API, 'docs/samples', name));

/** A stand-in for the keyed hash: the check only needs "the same OIB gives the same value". */
const oibHash = (oib: string): string => createHash('sha256').update(`test:${oib}`).digest('hex');
const TODAY = '2026-11-12';
const GROUPS = [{ GroupID: 1, Name: 'U9' }, { GroupID: 2, Name: 'U11' }, { GroupID: 3, Name: 'U13' }];
const member = (m: Partial<ExistingMember> & { MemberID: number; Name: string }): ExistingMember => ({
    MemberNo: m.MemberID, Surname: '', OibHash: null, BirthDate: null, Sex: '', Address: '', PostalCode: '', City: '', JoinedDate: null,
    Category: 'active', Note: '', LeftDate: null, GroupIDs: [], Contacts: [], ...m,
});
const run = (headers: string[], rows: string[][], members: ExistingMember[] = [], more: Partial<CheckInput> = {}) =>
    checkRows({ headers, rows, mapping: guessMapping(headers, null), members, groups: GROUPS, oibHash, today: TODAY, ...more });
// Two made-up OIBs with a valid check digit.
const OIB_A = '69435151530';
const OIB_B = '12345678903';

describe('import: the headers it understands', () => {
    it('guesses the Croatian headers and their variants', () => {
        expect(normHeader('  Datum rođenja ')).toBe('datum rodenja');
        const want: Array<[string, ImportField]> = [
            ['Ime', 'Name'], ['Prezime', 'Surname'], ['Ime i prezime', 'FullName'], ['Prezime i ime', 'SurnameName'], ['Igrač', 'FullName'],
            ['OIB', 'Oib'], ['Datum rođenja', 'BirthDate'], ['Datum rodjenja', 'BirthDate'], ['Dat. rođ.', 'BirthDate'], ['Godište', 'BirthDate'],
            ['Spol', 'Sex'], ['M/Ž', 'Sex'], ['Adresa', 'Address'], ['Ulica i kućni broj', 'Address'], ['Poštanski broj', 'PostalCode'], ['Mjesto', 'City'],
            ['Datum učlanjenja', 'JoinedDate'], ['Datum upisa', 'JoinedDate'], ['Član od', 'JoinedDate'], ['Kategorija', 'Category'],
            ['Kategorija članstva', 'Category'], ['Grupa', 'Group'], ['Selekcija', 'Group'], ['Grupa / selekcija', 'Group'], ['Uzrast', 'Group'],
            ['Ime roditelja', 'ContactName'], ['Roditelj/skrbnik', 'ContactName'], ['Ime majke', 'ContactName'], ['Ime oca', 'Contact2Name'],
            ['E-mail roditelja', 'ContactEmail'], ['E-mail', 'ContactEmail'], ['Email oca', 'Contact2Email'], ['Telefon', 'ContactPhone'],
            ['Mobitel', 'ContactPhone'], ['Mob. roditelja', 'ContactPhone'], ['Mobitel oca', 'Contact2Phone'], ['Napomena', 'Note'],
            ['Članski broj', 'MemberNo'], ['Br. člana', 'MemberNo'],
        ];
        for (const [header, field] of want) expect([header, guessField(header)]).toEqual([header, field]);
        // a row number is not a member number, and an unknown header is nothing
        for (const header of ['R.br.', 'Redni broj', 'Članarina plaćena', 'Visina', '']) expect(guessField(header)).toBeNull();
        // the longest known beginning wins
        expect(guessField('E-mail oca (privatni)')).toBe('Contact2Email');
        expect(guessField('Telefon majke - mobitel')).toBe('ContactPhone');
    });

    it('takes the remembered mapping first, gives a field to one column only, and remembers "not imported"', () => {
        expect(guessMapping(['Br.', 'Ime', 'Ime'], { br: 'MemberNo' })).toEqual(['MemberNo', 'Name', null]);
        expect(guessMapping(['Napomena'], { napomena: '' })).toEqual([null]);
        expect(mappingToRemember(['Br.', 'Nešto'], ['MemberNo', null])).toEqual({ br: 'MemberNo', nesto: '' });
    });

    it('a guessed "Kategorija" that holds group names is the group; a remembered one is left alone', () => {
        const rows = [['Ivo', 'U11'], ['Ana', 'U9']];
        expect(refineMapping(['Name', 'Category'], rows, [true, true])).toEqual(['Name', 'Group']);
        expect(refineMapping(['Name', 'Category'], rows, [true, false])).toEqual(['Name', 'Category']);
        expect(refineMapping(['Name', 'Category'], [['Ivo', 'redovni'], ['Ana', 'U9']], [true, true])).toEqual(['Name', 'Category']);
    });

    it('a mapping needs a name, once', () => {
        expect(mappingProblem(2, ['Name', 'Surname'])).toBeNull();
        expect(mappingProblem(2, ['SurnameName', 'Oib'])).toBeNull();
        expect(mappingProblem(2, ['Surname', 'Oib'])).toBe('noName');
        expect(mappingProblem(2, ['FullName', 'Name'])).toBe('twoNames');
        expect(mappingProblem(2, ['Oib', 'Oib'])).toBe('twice');
        expect(mappingProblem(3, ['Name', 'Oib'])).toBe('length');
    });

    it('the template guesses back to its own fields, and reads who a contact column is about', async () => {
        expect(guessMapping(TEMPLATE_COLUMNS.map((c) => c.header), null)).toEqual(TEMPLATE_COLUMNS.map((c) => c.field));
        const back = await readSheet(await importTemplateXlsx());
        expect(back[0]).toEqual(TEMPLATE_COLUMNS.map((c) => c.header));
        expect(back).toHaveLength(2);                                            // the headers and one example row
        expect(contactRelationOf('Ime majke')).toBe('mother');
        expect(contactRelationOf('Mob. oca')).toBe('father');
        expect(contactRelationOf('E-mail roditelja')).toBeNull();
        for (const f of TEMPLATE_COLUMNS) expect(IMPORT_FIELDS).toContain(f.field);
    });
});

describe('import: the file', () => {
    it('reads CSV with ; and quotes, UTF-8 with a BOM', async () => {
        const csv = '﻿Ime;Prezime;Adresa\r\nIvan;"Horvat";"Ilica 5; Zagreb"\r\n\r\nĐurđa;"Čačić ""Š""";\r\n';
        const t = await parseImportFile(Buffer.from(csv, 'utf8'));
        expect([t.format, t.encoding]).toEqual(['csv', 'utf-8']);
        expect(t.headers).toEqual(['Ime', 'Prezime', 'Adresa']);
        expect(t.rows).toEqual([['Ivan', 'Horvat', 'Ilica 5; Zagreb'], ['Đurđa', 'Čačić "Š"', '']]);
    });

    it('reads Windows-1250 (what Croatian Excel saves as CSV) and a comma-separated file', async () => {
        expect(decodeCsv(Buffer.from([0x8a, 0x9e, 0xe8, 0xe6, 0xf0]))).toEqual({ text: 'Šžčćđ', encoding: 'windows-1250' });
        expect(parseCsv('a,b\n1,"2,5"\n')).toEqual([['a', 'b'], ['1', '2,5']]);
        const t = await parseImportFile(sample('clanovi-primjer.csv'));
        expect(t.encoding).toBe('windows-1250');
        expect(t.headers[3]).toBe('Datum rođenja');
        expect(t.rows).toHaveLength(24);
        expect(t.rows[22][1]).toBe('Žagar Lucija');
        expect(t.rows[22][8]).toBe('Đurđa Žagar');
    });

    it('reads the Excel sample: date cells as days, a serial and a long number as their digits', async () => {
        const t = await parseImportFile(sample('clanovi-primjer.xlsx'));
        expect(t.format).toBe('xlsx');
        expect(t.headers).toEqual(['R.br.', 'Prezime i ime', 'OIB', 'Datum rođenja', 'Spol', 'Adresa', 'Selekcija', 'Datum upisa', 'Ime roditelja',
            'E-mail roditelja', 'Mobitel', 'Napomena']);
        expect(t.rows).toHaveLength(24);
        expect(t.rows[2][3]).toBe('20.02.2018.');                                // a date cell
        expect(t.rows[3][3]).toBe('42920');                                      // a date that lost its format
        expect(t.rows[9][2]).toMatch(/^\d{10}$/);                                // an OIB typed as a number: the leading 0 is gone
        expect(cellToText(12345678901)).toBe('12345678901');
    });

    it('refuses an old .xls, an empty file, a header alone and binary', async () => {
        await expect(parseImportFile(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]))).rejects.toEqual(new ImportFileError('117524'));
        await expect(parseImportFile(Buffer.alloc(0))).rejects.toEqual(new ImportFileError('117522'));
        await expect(parseImportFile(Buffer.from('Ime;Prezime\n'))).rejects.toEqual(new ImportFileError('117522'));
        await expect(parseImportFile(Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).rejects.toEqual(new ImportFileError('117521'));
        await expect(parseImportFile(Buffer.from([0x49, 0x6d, 0x65, 0x00, 0x0a, 0x41, 0x0a]))).rejects.toEqual(new ImportFileError('117521'));
    });
});

describe('import: a cell into a value', () => {
    it('reads the Croatian date forms and Excel\'s serial numbers', () => {
        const day = (s: string): unknown => parseDay(s, 2026);
        for (const s of ['1.3.2015.', '01.03.2015', '1. 3. 2015.', '1/3/2015', '1-3-2015', '2015-03-01', '2015-03-01T00:00:00.000Z', '1.3.15.',
            '1. ožujka 2015.', '1. ožu 2015', '42064', '42064,0']) expect([s, day(s)]).toEqual([s, { day: '2015-03-01' }]);
        expect(day('5.6.98')).toEqual({ day: '1998-06-05' });                    // a two-digit year after this one is last century's
        expect(day('18264')).toEqual({ day: '1950-01-01' });
        expect(day('')).toBeNull();
        expect(day('2015')).toEqual({ yearOnly: 2015 });                        // "godište" is not a day
        for (const s of ['31.2.2015.', '29.2.2015', '0.1.2015', '1.13.2015', 'jučer', '12', '1.3.1850.']) expect([s, day(s)]).toEqual([s, { bad: true }]);
        expect(day('29.2.2016.')).toEqual({ day: '2016-02-29' });
    });

    it('checks the OIB, and gives a number cell its leading zero back', () => {
        expect(parseOib(' 694 351 515 30 ')).toEqual({ oib: OIB_A });
        expect(parseOib('12345678901')).toEqual({ bad: true });
        expect(parseOib('abc')).toEqual({ bad: true });
        expect(parseOib('')).toBeNull();
        const zero = parseOib('2718281823');
        expect(zero && 'oib' in zero && zero.oib.startsWith('0')).toBe(true);
    });

    it('reads sex, category, a member number, a phone, a merged name and a one-cell address', () => {
        expect([parseSex('M'), parseSex('ž'), parseSex('Žensko'), parseSex('dječak'), parseSex(''), parseSex('x')]).toEqual(['m', 'f', 'f', 'm', null, undefined]);
        expect([parseCategory('Redovni'), parseCategory('podupirući član'), parseCategory('POČASNI'), parseCategory('član tijela'), parseCategory(''),
            parseCategory('U11')]).toEqual(['active', 'supporting', 'honorary', 'executive', null, undefined]);
        expect([parseMemberNo('12'), parseMemberNo('012.'), parseMemberNo('12,0'), parseMemberNo(''), parseMemberNo('A-12'), parseMemberNo('0')])
            .toEqual([12, 12, 12, null, undefined, undefined]);
        for (const p of ['091 555 0101', '098/555-0101'.replace('098', '091'), '915550101', '385915550101', '+385 91 555 0101', '00385915550101']) {
            expect([p, parseImportPhone(p)]).toEqual([p, '+385915550101']);
        }
        expect(parseImportPhone('nema')).toBeUndefined();
        expect(splitFullName('Ana Marija Horvat', false)).toEqual({ name: 'Ana Marija', surname: 'Horvat' });
        expect(splitFullName('Horvat Ana Marija', true)).toEqual({ name: 'Ana Marija', surname: 'Horvat' });
        expect(splitFullName('Horvat, Ana', false)).toEqual({ name: 'Ana', surname: 'Horvat' });
        expect(nameKey('Čačić', 'Đurđa')).toBe(nameKey('ĐURĐA', 'čačić'));
        expect(splitAddress('Ilica 5, 10000 Zagreb')).toEqual({ address: 'Ilica 5', postalCode: '10000', city: 'Zagreb' });
        expect(splitAddress('Ilica 5')).toEqual({ address: 'Ilica 5', postalCode: '', city: '' });
    });
});

describe('import: the dry run', () => {
    const H = ['Ime', 'Prezime', 'OIB', 'Datum rođenja', 'Adresa', 'Grupa'];

    it('the sample file: 19 new, 2 duplicates, 3 wrong, 2 with a warning -- from the Excel and from the CSV alike', async () => {
        for (const name of ['clanovi-primjer.xlsx', 'clanovi-primjer.csv']) {
            const t = await parseImportFile(sample(name));
            const mapping = guessMapping(t.headers, null);
            expect(mapping).toEqual([null, 'SurnameName', 'Oib', 'BirthDate', 'Sex', 'Address', 'Group', 'JoinedDate', 'ContactName', 'ContactEmail',
                'ContactPhone', 'Note']);
            const r = checkRows({ headers: t.headers, rows: t.rows, mapping, members: [], groups: GROUPS, oibHash, today: TODAY });
            expect(r.counts).toEqual({ Rows: 24, New: 19, Changed: 0, Duplicate: 2, Wrong: 3, Skipped: 0, Warnings: 2 });
            const at = (row: number) => r.rows.find((x) => x.row === row);
            expect(at(18)).toMatchObject({ status: 'duplicate', of: { kind: 'row', row: 3 } });      // the same OIB, the name in capitals
            expect(at(19)).toMatchObject({ status: 'duplicate', of: { kind: 'row', row: 12 } });     // the same name and date of birth
            expect(at(20)?.errors.map((e) => e.key)).toEqual(['oibBad']);
            expect(at(21)?.errors.map((e) => e.key)).toEqual(['birthBad']);
            expect(at(22)?.errors).toEqual([{ field: 'Group', key: 'groupMissing', value: 'U15' }]);
            expect(r.missingGroups).toEqual([{ Name: 'U15', Rows: 1 }]);
            expect(at(6)?.warnings.map((w) => w.key)).toEqual(['birthYearOnly']);
            expect(at(15)?.warnings.map((w) => w.key)).toEqual(['emailBad']);
            // the date forms all arrive as days; the merged name is split; the one-cell address too
            expect(at(4)?.write).toMatchObject({ Name: 'Noa', Surname: 'Cvitan', BirthDate: '2018-02-20', JoinedDate: '2025-09-01', g: [1] });
            expect(at(5)?.write).toMatchObject({ BirthDate: '2017-07-04', Address: 'Jablanova 3', PostalCode: '10090', City: 'Zagreb' });
            expect(at(5)?.write?.c).toEqual([{ id: 0, Name: 'Maja Dujmović', Relation: 'other', Email: 'maja.dujmovic@example.com', Phone: '+385915550104', IsPayer: 1 }]);
            expect(at(8)?.write).toMatchObject({ BirthDate: '2016-04-15', JoinedDate: '2023-09-04', Sex: 'f' });
            expect(at(11)?.write?.Oib).toMatch(/^0\d{10}$/);
            // a member of full age with no parent named: the contact is their own
            expect(at(23)?.write?.c).toEqual([{ id: 0, Name: 'Zdravko Vidović', Relation: 'self', Email: 'zdravko.vidovic@example.com', Phone: '+385985550122', IsPayer: 1 }]);
            expect(refusedRows(r).map((x) => [x.r, x.s])).toEqual([[6, 'warning'], [15, 'warning'], [18, 'duplicate'], [19, 'duplicate'], [20, 'wrong'],
                [21, 'wrong'], [22, 'wrong']]);
        }
    });

    it('finds an existing member by the OIB hash, else by name and date of birth', () => {
        const members = [
            member({ MemberID: 1, Name: 'Ivan', Surname: 'Horvat', OibHash: oibHash(OIB_A), BirthDate: '2015-03-01', Address: 'Ilica 5' }),
            member({ MemberID: 2, Name: 'Ana', Surname: 'Kovač', BirthDate: '2016-05-05' }),
            member({ MemberID: 3, Name: 'Marko', Surname: 'Babić' }),
        ];
        const r = run(H, [
            ['IVAN', 'HORVAT-STARI', OIB_A, '', '', ''],                 // the OIB decides, whatever the name says
            ['Ana', 'Kovač', '', '5.5.2016.', '', ''],                   // no OIB: name and date of birth
            ['ana', 'KOVAC', '', '6.5.2016.', '', ''],                   // another date of birth: another person
            ['Marko', 'Babić', OIB_B, '7.7.2014.', '', ''],              // a member with neither: the name alone, and the file fills both in
            ['Ivan', 'Horvat', OIB_B, '1.3.2015.', '', ''],              // the same name and date, ANOTHER OIB: this file has that OIB already
        ], members);
        expect(r.rows.map((x) => [x.status, x.MemberID])).toEqual([['changed', 1], ['duplicate', 2], ['new', null], ['changed', 3], ['duplicate', null]]);
        expect(r.rows[0].changes.map((c) => c.field)).toEqual(['Name', 'Surname']);
        expect(r.rows[1].of).toEqual({ kind: 'member', memberNo: 2 });
        expect(r.rows[3].changes.map((c) => c.field)).toEqual(['Oib', 'BirthDate']);
        expect(r.rows[4].of).toEqual({ kind: 'row', row: 5 });
        // two different OIBs are two people, even with the same name and date of birth
        const two = run(H, [['Ivan', 'Horvat', OIB_B, '1.3.2015.', '', '']], members);
        expect(two.rows[0].status).toBe('new');
    });

    it('a changed row names its fields; an empty cell keeps what the club has; the same file again changes nothing', () => {
        const members = [member({ MemberID: 7, MemberNo: 7, Name: 'Ivan', Surname: 'Horvat', OibHash: oibHash(OIB_A), BirthDate: '2015-03-01', Address: 'Ilica 5', GroupIDs: [1] })];
        const same = run(H, [['Ivan', 'Horvat', OIB_A, '1.3.2015.', 'Ilica 5', 'U9']], members);
        expect(same.counts).toMatchObject({ New: 0, Changed: 0, Duplicate: 1 });
        const empty = run(H, [['Ivan', 'Horvat', OIB_A, '', '', '']], members);
        expect(empty.rows[0].status).toBe('duplicate');
        const moved = run(H, [['Ivan', 'Horvat', OIB_A, '1.3.2015.', 'Vukovarska 7', 'u-11']], members);
        expect(moved.rows[0]).toMatchObject({ status: 'changed', MemberID: 7, MemberNo: 7 });
        expect(moved.rows[0].changes).toEqual([{ field: 'Address', old: 'Ilica 5', new: 'Vukovarska 7' }, { field: 'Group', old: 'U9', new: 'U11' }]);
        expect(moved.rows[0].write).toEqual({ r: 2, k: 'c', id: 7, no: 0, Address: 'Vukovarska 7', g: [2] });   // only the changed fields
        expect(moved.fingerprint).not.toBe(same.fingerprint);
        expect(run(H, [['Ivan', 'Horvat', OIB_A, '1.3.2015.', 'Ilica 5', 'U9']], members).fingerprint).toBe(same.fingerprint);
    });

    it('a merged name column does not rewrite a name whose words are the same', () => {
        const members = [member({ MemberID: 1, Name: 'Ana', Surname: 'Marija Horvat', BirthDate: '2015-03-01' })];
        const r = run(['Ime i prezime', 'Datum rođenja'], [['Ana Marija Horvat', '1.3.2015.']], members);
        expect(r.rows[0].status).toBe('duplicate');
    });

    it('refuses with the reason: no name, a future date, joined before birth, a former member, several it could be', () => {
        const members = [
            member({ MemberID: 1, Name: 'Petar', Surname: 'Perić', LeftDate: '2025-06-30' }),
            member({ MemberID: 2, Name: 'Iva', Surname: 'Ivić' }), member({ MemberID: 3, Name: 'Iva', Surname: 'Ivić' }),
        ];
        const r = run(['Ime', 'Prezime', 'Datum rođenja', 'Datum učlanjenja'], [
            ['', 'Bezimeni', '', ''], ['Ana', 'A', '1.1.2030.', ''], ['Ana', 'B', '1.1.2015.', '1.1.2014.'], ['Petar', 'Perić', '', ''], ['Iva', 'Ivić', '', ''],
        ], members);
        expect(r.rows.map((x) => [x.status, x.errors.map((e) => e.key)])).toEqual([['wrong', ['noName']], ['wrong', ['birthFuture']],
            ['wrong', ['joinedBeforeBirth']], ['wrong', ['memberLeft']], ['wrong', ['ambiguous']]]);
        expect(r.counts.Wrong).toBe(5);
    });

    it('member numbers from the file: taken or twice is refused; skipped rows are left out', () => {
        const members = [member({ MemberID: 1, MemberNo: 5, Name: 'Stari', Surname: 'Član' })];
        const r = run(['Članski broj', 'Ime'], [['5', 'Ana'], ['120', 'Iva'], ['120', 'Eva'], ['', 'Mia'], ['7', 'Lea']], members, { skip: new Set([6]) });
        expect(r.rows.map((x) => [x.status, x.errors.map((e) => e.key)])).toEqual([['wrong', ['memberNoTaken']], ['new', []], ['wrong', ['memberNoTwice']],
            ['new', []], ['skipped', []]]);
        expect(r.rows[1].write?.no).toBe(120);
        expect(r.rows[3].write?.no).toBe(0);                                      // the next free number
        expect(r.counts).toMatchObject({ New: 2, Wrong: 2, Skipped: 1 });
    });

    it('contacts: a known one is updated, a new one is added, the first is the payer', () => {
        const members = [member({ MemberID: 1, Name: 'Luka', Surname: 'Lukić', Contacts: [{ ContactID: 9, Name: 'Maja Lukić', Relation: 'mother', Email: 'maja@example.com', Phone: '091 555 0101', IsPayer: 1 }] })];
        const h = ['Ime', 'Prezime', 'Ime majke', 'E-mail majke', 'Mobitel majke', 'Ime oca', 'Mobitel oca'];
        const same = run(h, [['Luka', 'Lukić', 'Maja Lukić', 'MAJA@example.com', '+385915550101', '', '']], members);
        expect(same.rows[0].status).toBe('duplicate');                            // the phone is the same number, written another way
        const r = run(h, [['Luka', 'Lukić', 'Maja Lukić', 'maja@example.com', '098 555 0202', 'Ivo Lukić', '099 555 0303']], members);
        expect(r.rows[0].write?.c).toEqual([
            { id: 9, Name: 'Maja Lukić', Relation: 'mother', Email: 'maja@example.com', Phone: '+385985550202', IsPayer: 1 },
            { id: 0, Name: 'Ivo Lukić', Relation: 'father', Email: '', Phone: '+385995550303', IsPayer: 0 },
        ]);
        const fresh = run(h, [['Tin', 'Novi', 'Ana Nova', '', '', 'Ivo Novi', '']]);
        expect(fresh.rows[0].write?.c?.map((c) => [c.Relation, c.IsPayer])).toEqual([['mother', 1], ['father', 0]]);
    });
});

describe('import: the files it hands out, the DTOs and the procs', () => {
    it('a cell that starts with = + - or @ is escaped in the refused rows\' Excel', async () => {
        const file = await refusedXlsx(['Ime', 'Napomena'], [['Ivan', '=SUM(1;2)'], ['@Ana', '+1'], ['Ok', '-2']],
            [{ r: 2, s: 'wrong', e: ['oibBad'] }, { r: 3, s: 'duplicate', e: ['duplicateRow:2'] }, { r: 4, s: 'warning', e: ['emailBad', 'phoneBad'] }]);
        const back = await readSheet(file);
        expect(back[0]).toEqual(['Redak', 'Ishod', 'Razlog', 'Ime', 'Napomena']);
        expect(back[1]).toEqual([2, 'Odbijeno', 'OIB nije ispravan (kontrolna znamenka)', 'Ivan', "'=SUM(1;2)"]);
        expect(back[2]).toEqual([3, 'Preskočeno (duplikat)', 'ista osoba je već u retku 2', "'@Ana", "'+1"]);
        expect(back[3][4]).toBe("'-2");
        expect(reasonText('nepoznato')).toBe('nepoznato');
    });

    it('the DTOs take only the import\'s fields and a fingerprint', () => {
        const codes = (o: object): string[] => validateSync(o).flatMap((e) => Object.values(e.constraints ?? {}));
        expect(codes(plainToInstance(ImportDryRunDto, { Mapping: ['Name', '', 'Oib'], Skip: [2, 3] }))).toEqual([]);
        expect(codes(plainToInstance(ImportDryRunDto, { Mapping: ['Name', 'PersonID'] }))).toContain('42089');
        expect(codes(plainToInstance(ImportDryRunDto, { Mapping: ['Name'], Skip: [1] }))).toContain('42091');
        expect(codes(plainToInstance(ImportApplyDto, { Fingerprint: 'a'.repeat(64) }))).toEqual([]);
        expect(codes(plainToInstance(ImportApplyDto, { Fingerprint: 'x' }))).toContain('42091');
    });

    it('every import proc asks who is calling, and every writer the status guard; a batch that is not yours is a 403', () => {
        const files = readdirSync(join(API, 'mysql/proc/Import')).map((f) => f.replace(/\.sql$/, '')).sort();
        expect(files).toEqual(['ClubImportApply', 'ClubImportCheckSave', 'ClubImportContextGet', 'ClubImportStart', 'ClubImportsList', 'ImportFilesPrune']);
        for (const name of files.filter((f) => f !== 'ImportFilesPrune')) {
            expect(proc(name)).toMatch(/CALL `ClubAccessGet`\(/);
            expect(proc(name)).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
        }
        for (const name of ['ClubImportStart', 'ClubImportCheckSave', 'ClubImportApply']) expect(proc(name)).toMatch(/CALL `ClubWriteCheck`\(/);
        expect(exitCodeStatus(117525)).toBe(HttpStatus.FORBIDDEN);
        expect(SWEPT_PREFIXES).toContain('imports/');
    });

    it('the database reached version 4 by a transform that is folded back into tables/', () => {
        expect(Number(readFileSync(join(API, 'mysql/currentDBversion.txt'), 'utf8').trim())).toBeGreaterThanOrEqual(4);
        const t = readFileSync(join(API, 'mysql/transform/ver3_to_ver4.sql'), 'utf8');
        const body = (sql: string): string => sql.slice(sql.indexOf('CREATE TABLE'));
        for (const f of ['220_ImportBatches.sql', '221_ImportMappings.sql']) {
            const table = readFileSync(join(API, 'mysql/tables', f), 'utf8');
            expect(t).toContain(body(table).trim());
        }
        expect(t).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 4 FROM DUAL WHERE NOT EXISTS/);
        // The seed is one row per version, 1 to N (task 31, eventDrawMe's form; bin/tagVersion.sh checks it too).
        const dbVersion = Number(readFileSync(join(API, 'mysql/currentDBversion.txt'), 'utf8').trim());
        const seedRows = Array.from({ length: dbVersion }, (_, i) => `(${i + 1})`).join(', ');
        expect(readFileSync(join(API, 'mysql/defaultData/exportDefaultData.sql'), 'utf8')).toContain(`INSERT INTO \`VersionDB\` (\`Version\`) VALUES ${seedRows};`);
        // the kept file's key is known to the S3 sweep, and the batch to export and erase
        expect(readFileSync(join(API, 'mysql/proc/Admin/S3ReferencedKeysGet.sql'), 'utf8')).toContain("'ImportBatches.FileS3Key'");
        expect(strip(readFileSync(join(API, 'mysql/proc/Users/AdminUserErase.sql'), 'utf8'))).toMatch(/UPDATE `ImportBatches` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID/);
        expect(strip(readFileSync(join(API, 'mysql/proc/Users/UserDataExportGet.sql'), 'utf8'))).toMatch(/FROM `ImportBatches` ib/);
    });

    it('apply is one transaction, numbers come from MemberNumberNext, changes go through MemberChanges, and no OIB is readable', () => {
        const apply = proc('ClubImportApply');
        expect(apply.match(/START TRANSACTION/g)).toHaveLength(1);
        expect(apply.match(/\bCOMMIT;/g)).toHaveLength(1);
        expect(apply.indexOf('START TRANSACTION')).toBeLessThan(apply.indexOf('CALL `MemberNumberNext`(myclub, IFNULL(myrno, 0), myno)'));
        expect(apply.indexOf('CALL `MemberNumberNext`')).toBeLessThan(apply.indexOf('COMMIT;'));
        expect(apply).not.toMatch(/(INSERT INTO|UPDATE) `MemberCounters`/);
        expect(apply).toMatch(/INSERT INTO `MemberChanges` \(`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`\)/);
        for (const f of ['Name', 'Surname', 'BirthDate', 'JoinedDate', 'Category', 'Oib']) expect(apply).toContain(`'${f}'`);
        expect(apply).not.toMatch(/DELETE /);
        expect(apply).toMatch(/IF NOT \(myprint <=> _Fingerprint\) THEN\s+ROLLBACK;\s+SELECT 117528 AS exit_code/);
        expect(apply).not.toMatch(/'\$\.Oib'/);                                   // only the ciphertext and the keyed hash arrive
        // what the dry run is compared with carries the keyed hash, never the ciphertext
        expect(proc('ClubImportContextGet')).not.toMatch(/OibEnc/);
        // nothing is sent by the import
        for (const name of ['ClubImportStart', 'ClubImportCheckSave', 'ClubImportApply']) {
            expect(proc(name)).not.toMatch(/ReminderQueue|Notifications|Invites|MailLog/);
        }
    });
});
