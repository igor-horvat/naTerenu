import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { createHmac } from 'crypto';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ErrorCodeService } from '../../../common/errors/errorCode.service';
import { AttendanceMarkDto } from '../attendance/dto';
import { cardLines } from './cardPdf';
import {
    B32, FUTURE_WINDOWS, PAST_WINDOWS, WINDOW_SECONDS, appCode, base32, cardKeyContext, isRef, newKeyHex, newRef, parseCode, printCode,
    printedName, verifyCode, windowOf,
} from './cardRules';
import { CardCancelDto } from './dto';

/**
 * TASK 78 WITHOUT A DATABASE (PLAN §4.23): the card's code (made, read, checked: a screenshot that stops working, a code made up,
 * a cancelled card, a phone's wrong clock), the printed card's words, the DTOs, and the procs' shape -- every writer asks who,
 * then ClubWriteCheck; nothing medical or about money in a card's answer but the fee's state AttendanceCardsGet gives as the
 * caller sees it today; the transform is the tables. cards.db.spec.ts runs the procs.
 */
const API_ROOT = join(__dirname, '../../../..');
const read = (rel: string): string => readFileSync(join(API_ROOT, rel), 'utf8');
const proc = (name: string): string => read(`mysql/proc/Cards/${name}.sql`);
const FILES = readdirSync(join(API_ROOT, 'mysql/proc/Cards')).map((f) => f.replace(/\.sql$/, ''));
const codes = (o: object): string[] => validateSync(o).flatMap(function walk(e): string[] {
    return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(walk)];
});
const KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
const T0 = Date.parse('2026-12-27T17:00:00Z');

describe('THE CODE: signed, changing, nothing about the child in it', () => {
    it('Crockford base32: 5 bits a character, no I L O U; a Ref is 16 of them (80 random bits), a key 64 hex', () => {
        expect(B32).toHaveLength(32);
        expect(B32).not.toMatch(/[ILOU]/);
        expect(base32(new Uint8Array([0, 0, 0, 0, 0]))).toBe('00000000');
        expect(base32(new Uint8Array([0xff, 0xff, 0xff, 0xff, 0xff]))).toBe('ZZZZZZZZ');
        expect(base32(new Uint8Array([0x08]))).toBe('10');
        const refs = new Set(Array.from({ length: 500 }, () => newRef()));
        expect(refs.size).toBe(500);
        for (const r of refs) expect(isRef(r)).toBe(true);
        expect(newKeyHex()).toMatch(/^[0-9a-f]{64}$/);
        expect(isRef('ABCDEFGHIJKLMNOP')).toBe(false);                     // I, L, O
    });

    it('the app code: NT1A.<Ref>.<window>.<N|O>.<MAC>, the MAC = HMAC-SHA-256 with the card\'s key (10 bytes); uppercase, digits and dots only', () => {
        const ref = 'K3M9Q7T2V8X4Z6A1';
        const code = appCode(ref, KEY, T0, false);
        const w = windowOf(T0);
        expect(w).toBe(Math.floor(T0 / 1000 / WINDOW_SECONDS));
        const body = `NT1A.${ref}.${w.toString(36).toUpperCase()}.N`;
        const mac = base32(createHmac('sha256', Buffer.from(KEY, 'hex')).update(body).digest().subarray(0, 10));
        expect(code).toBe(`${body}.${mac}`);
        expect(code).toMatch(/^[0-9A-Z.]+$/);                                  // the QR's alphanumeric mode
        expect(appCode(ref, KEY, T0, true)).toMatch(/\.O\.[0-9A-Z]{16}$/);
        // it changes every window, and is the same inside one
        expect(appCode(ref, KEY, T0 + 29_000 - (T0 % 30_000), false)).toBe(appCode(ref, KEY, T0 - (T0 % 30_000), false));
        expect(appCode(ref, KEY, T0 + 30_000, false)).not.toBe(code);
        // the print code is fixed
        expect(printCode(ref, KEY)).toBe(`NT1P.${ref}.${base32(createHmac('sha256', Buffer.from(KEY, 'hex')).update(`NT1P.${ref}`).digest().subarray(0, 10))}`);
        // NOTHING ELSE IN IT: not a link, no name, no number beyond the window
        expect(code).not.toMatch(/https?:|\/\//i);
        expect(parseCode(code)).toEqual({ kind: 'app', ref, window: w, offline: false, body, mac });
        expect(parseCode(` ${code.toLowerCase()} `)?.ref).toBe(ref);
        for (const junk of ['', 'https://naterenu.app/p/ABCD', 'NT1A.K3M9Q7T2V8X4Z6A1.X.N', 'NT1X.K3M9Q7T2V8X4Z6A1.ABCDEFGHJKMNPQRS', `${code}.X`]) {
            expect(parseCode(junk)).toBeNull();
        }
    });

    it('A SCREENSHOT STOPS WORKING: accepted 4 windows back (2 min) and 2 ahead (1 min); older "expired", further ahead "clock"', () => {
        const ref = newRef();
        const cards = [{ CardID: 1, MemberID: 7, Kind: 'app' as const, Ref: ref, Key: KEY }];
        for (let k = -8; k <= 5; k++) {
            const v = verifyCode(appCode(ref, KEY, T0 + k * 30_000, false), cards, [], T0);
            const want = k < -PAST_WINDOWS ? 'expired' : k > FUTURE_WINDOWS ? 'clock' : 'ok';
            expect({ k, got: v.ok ? 'ok' : v.why }).toEqual({ k, got: want });
        }
        expect(PAST_WINDOWS * WINDOW_SECONDS).toBe(120);
        const off = verifyCode(appCode(ref, KEY, T0, true), cards, [], T0);
        expect(off).toEqual({ ok: true, card: cards[0], offline: true });     // shown from the phone's copy: accepted, with the mark
    });

    it('A CODE MADE UP OR CHANGED is forged; a card cancelled is "cancelled"; a card not on this sheet "unknown"; anything else "notOurs"', () => {
        const ref = newRef();
        const cards = [{ CardID: 1, MemberID: 7, Kind: 'app' as const, Ref: ref, Key: KEY }, { CardID: 2, MemberID: 7, Kind: 'print' as const, Ref: newRef(), Key: newKeyHex() }];
        const good = appCode(ref, KEY, T0, false);
        expect(verifyCode(good, cards, [], T0).ok).toBe(true);
        expect(verifyCode(appCode(ref, newKeyHex(), T0, false), cards, [], T0)).toEqual({ ok: false, why: 'forged' });
        expect(verifyCode(good.replace('.N.', '.O.'), cards, [], T0)).toEqual({ ok: false, why: 'forged' });   // the mark is signed too
        const w = windowOf(T0);
        expect(verifyCode(good.replace(`.${w.toString(36).toUpperCase()}.`, `.${(w + 1).toString(36).toUpperCase()}.`), cards, [], T0)).toEqual({ ok: false, why: 'forged' });
        // the print card's code checks against its own key; an app code with the print card's Ref is forged
        expect(verifyCode(printCode(cards[1].Ref, cards[1].Key), cards, [], T0)).toEqual({ ok: true, card: cards[1], offline: false });
        expect(verifyCode(appCode(cards[1].Ref, cards[1].Key, T0, false), cards, [], T0)).toEqual({ ok: false, why: 'forged' });
        const gone = newRef();
        expect(verifyCode(printCode(gone, KEY), cards, [{ Ref: gone, MemberID: 9 }], T0)).toEqual({ ok: false, why: 'cancelled', memberID: 9 });
        expect(verifyCode(printCode(newRef(), KEY), cards, [], T0)).toEqual({ ok: false, why: 'unknown' });
        expect(verifyCode('https://example.com', cards, [], T0)).toEqual({ ok: false, why: 'notOurs' });
        // 3 000 random tamperings of a good code: never ok
        const chars = [...B32];
        let tries = 0;
        for (let i = 0; i < 3000; i++) {
            const at = 5 + Math.floor(Math.random() * (good.length - 5));
            if (good[at] === '.') continue;
            const bad = good.slice(0, at) + chars.filter((c) => c !== good[at])[Math.floor(Math.random() * 31)] + good.slice(at + 1);
            tries++;
            expect(verifyCode(bad, cards, [], T0).ok).toBe(false);
        }
        expect(tries).toBeGreaterThan(2500);
    });

    it('the key\'s encryption context is its own Ref: a key copied to another card\'s row does not open', () => {
        expect(cardKeyContext('K3M9Q7T2V8X4Z6A1')).toBe('card:K3M9Q7T2V8X4Z6A1');
    });
});

describe('THE PRINTED CARD: opens nothing about the child to a stranger', () => {
    it('"Luka H.", the club, the groups, the season, "Iskaznica 2" -- no member number, birth date or OIB', () => {
        expect(printedName('Luka', 'Horvat')).toBe('Luka H.');
        expect(printedName(' Mia ', ' šimić')).toBe('Mia Š.');
        expect(printedName('Ivo', '')).toBe('Ivo');
        const t = cardLines({ ShortName: 'NK Primjer', Name: 'Nogometni klub Primjer' }, { Name: 'Luka', Surname: 'Horvat', Groups: 'U11', Season: '2026/27' },
            { Ref: 'K3M9Q7T2V8X4Z6A1', Code: 'NT1P.X', PrintNo: 2, IssuedAt: '2026-12-27' }, 'hr');
        expect(t).toMatchObject({ club: 'NK Primjer', title: 'Članska iskaznica', name: 'Luka H.', groups: 'U11', season: 'Sezona 2026/27', no: 'Iskaznica 2' });
        expect(t.how.join(' ')).toMatch(/ne otkriva ništa o djetetu/);
        expect(JSON.stringify(t)).not.toMatch(/Horvat/);
        const en = cardLines({ ShortName: 'NK Primjer', Name: '' }, { Name: 'Luka', Surname: 'Horvat', Groups: '', Season: '' }, { Ref: '', Code: '', PrintNo: 1, IssuedAt: '' }, 'en');
        expect(en).toMatchObject({ title: 'Membership card', no: 'Card 1', season: '' });
        // the PDF draws only these
        const pdf = read('src/modules/core/cards/cardPdf.ts');
        expect(pdf).not.toMatch(/MemberNo|BirthDate|Oib|Address|Phone/);
    });
});

describe('THE DTOs', () => {
    it('a mark may say how it was made (tap | scan) and whether the card was offline; an older app sends neither', () => {
        expect(codes(plainToInstance(AttendanceMarkDto, { MemberID: 1, Status: 'present' }))).toEqual([]);
        expect(codes(plainToInstance(AttendanceMarkDto, { MemberID: 1, Status: 'present', Via: 'scan', ScanMark: 'offline' }))).toEqual([]);
        expect(codes(plainToInstance(AttendanceMarkDto, { MemberID: 1, Status: 'present', Via: 'all' }))).toEqual(['42136']);
        expect(codes(plainToInstance(AttendanceMarkDto, { MemberID: 1, Status: 'present', Via: 'scan', ScanMark: 'stale' }))).toEqual(['42136']);
        expect(codes(plainToInstance(CardCancelDto, { Reason: 'lost' }))).toEqual([]);
        expect(codes(plainToInstance(CardCancelDto, { Reason: 'reprint' }))).toEqual(['42245']);
    });
});

describe('THE PROCS: who, then ClubWriteCheck; nothing medical; the codes', () => {
    it('every writer asks MemberCardAccess, refuses, then ClubWriteCheck before its transaction', () => {
        for (const name of ['MemberCardIssue', 'MemberCardCancel']) {
            const sql = proc(name).replace(/--[^\n]*/g, '');
            const who = sql.indexOf('CALL `MemberCardAccess`(');
            const refuse = sql.indexOf('SELECT 118186 AS exit_code');
            const write = sql.indexOf('CALL `ClubWriteCheck`(myclub, mywc);');
            const tx = sql.indexOf('START TRANSACTION');
            expect({ name, who: who > 0, order: who < refuse && refuse < write && (tx < 0 || write < tx) })
                .toEqual({ name, who: true, order: true });
        }
        // the one place a card is made, the one place one is cancelled (and a reprint, inside the maker)
        const all = readdirSync(join(API_ROOT, 'mysql/proc'), { withFileTypes: true }).filter((d) => d.isDirectory())
            .flatMap((d) => readdirSync(join(API_ROOT, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql')).map((f) => ({ name: f.replace(/\.sql$/, ''), sql: read(`mysql/proc/${d.name}/${f}`).replace(/--[^\n]*/g, '') })));
        expect(all.filter((p) => /INSERT INTO `MemberCards`/.test(p.sql)).map((p) => p.name)).toEqual(['MemberCardIssue']);
        expect(all.filter((p) => /UPDATE `MemberCards` SET `Status`/.test(p.sql)).map((p) => p.name).sort()).toEqual(['MemberCardCancel', 'MemberCardIssue']);
        expect(all.filter((p) => /DELETE[\s\S]{0,40}FROM\s+`MemberCards`/.test(p.sql)).map((p) => p.name)).toEqual([]);
    });

    it('a helper holds the app card but never prints or cancels; a coach holds nobody\'s card', () => {
        const access = proc('MemberCardAccess');
        expect(access).toContain('CALL `MemberAccessCheck`(_UserID, _MemberID, _Level, myclub);');
        expect(access).toMatch(/SET _Board = IF\(mystatus <> 'closed' AND \(mypres = 1 OR mysec = 1\), 1, 0\);/);
        expect(proc('MemberCardIssue')).toMatch(/IF _Kind = 'print' AND mylevel NOT IN \('own', 'full'\) AND myboard = 0 THEN\s+SELECT 118187/);
        expect(proc('MemberCardCancel')).toContain('118187');
        expect(proc('MemberCardsMine')).toMatch(/IF\(t\.`Level` = 'helper', NULL, m\.`MemberNo`\) AS `MemberNo`/);
        expect(proc('AttendanceCardsGet')).toContain('CALL `AttendanceAccessCheck`(_UserID, _EventID, _OccurDate, mycode, myclub, myboard, mywc, myuntil);');
    });

    it('NOTHING MEDICAL in a card\'s answer; the fee only as the caller sees it today (owes for the president / secretary, a coach only his groups)', () => {
        for (const name of FILES) expect({ name, medical: /Medical|Health|Allerg/i.test(proc(name).replace(/--[^\n]*/g, '')) }).toEqual({ name, medical: false });
        const sheet = proc('AttendanceCardsGet');
        expect(sheet).toMatch(/SET myfees = IF\(mytreas = 1, 'state', IF\(mypres = 1 OR mysec = 1, 'owes', 'state'\)\);/);
        expect(sheet).toMatch(/WHERE mytreas = 1\s+OR \(x\.`OnList` = 1 AND EXISTS \(SELECT 1 FROM `GroupCoaches` gc/);
        for (const name of FILES.filter((n) => n !== 'AttendanceCardsGet')) expect({ name, fee: /FeeState|BalanceCents|Owes/.test(proc(name)) }).toEqual({ name, fee: false });
        // no OIB, no birth date, no contact in any card answer
        for (const name of FILES) expect({ name, pii: /Oib|BirthDate|Email|Phone/.test(proc(name).replace(/--[^\n]*/g, '')) }).toEqual({ name, pii: false });
    });

    it('a refusal after START TRANSACTION rolls back first; no 4-byte character, no CASE statement', () => {
        for (const name of FILES) {
            const sql = proc(name);
            const tx = sql.indexOf('START TRANSACTION');
            if (tx < 0) continue;
            const after = sql.slice(tx);
            for (const m of after.matchAll(/SELECT (11\d{4}|4\d{4}|mywc) AS exit_code; LEAVE MyProc;/g)) {
                const before = after.slice(0, m.index);
                const branch = before.slice(before.lastIndexOf('THEN'));
                expect({ name, code: m[1], rollback: branch.includes('ROLLBACK;') }).toEqual({ name, code: m[1], rollback: true });
            }
        }
        for (const f of ['mysql/tables/352_MemberCards.sql', 'mysql/transform/ver27_to_ver28.sql', ...FILES.map((x) => `mysql/proc/Cards/${x}.sql`)]) {
            expect({ f, fourByte: /[\u{10000}-\u{10FFFF}]/u.test(read(f)), caseStatement: /END CASE/.test(read(f)) }).toEqual({ f, fourByte: false, caseStatement: false });
        }
    });

    it('the service calls every public proc; the codes are in the registry and both locales; not yours a 403', () => {
        const service = read('src/modules/core/cards/cards.service.ts');
        for (const name of FILES.filter((n) => n !== 'MemberCardAccess')) expect({ name, called: service.includes(`'${name}'`) }).toEqual({ name, called: true });
        const reg = new ErrorCodeService();
        const hr = JSON.parse(read('../app/src/assets/i18n/HR.json')) as { errorcode: Record<string, string> };
        const en = JSON.parse(read('../app/src/assets/i18n/EN.json')) as { errorcode: Record<string, string> };
        for (const c of [42244, 42245, 42246, 118186, 118187, 118188, 118189]) {
            expect({ c, has: reg.giveMeMessage(String(c)).length > 0, hr: !!hr.errorcode[String(c)], en: !!en.errorcode[String(c)] }).toEqual({ c, has: true, hr: true, en: true });
        }
        for (const c of [118186, 118187]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118188, 118189]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });
});

describe('THE SCHEMA: the transform v27 -> v28 is the tables', () => {
    it('MemberCards word for word; the new columns of Attendance and AttendanceChanges; the version', () => {
        const tr = read('mysql/transform/ver27_to_ver28.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        expect(create(tr, 'MemberCards')).toBe(create(read('mysql/tables/352_MemberCards.sql'), 'MemberCards'));
        const trU = tr.replace(/\\'/g, "'");
        const one = (str: string | undefined): string => (str ?? '').replace(/\s+/g, ' ').trim();
        for (const [t, file, cols] of [
            ['Attendance', 'mysql/tables/255_Attendance.sql', ['Via', 'ScanMark']],
            ['AttendanceChanges', 'mysql/tables/256_AttendanceChanges.sql', ['Outcome', 'Via', 'PrevByUserID', 'PrevByName', 'PrevMarkedAt']],
        ] as const) {
            for (const c of cols) {
                expect({ t, c, guarded: tr.includes(`TABLE_NAME = '${t}' AND COLUMN_NAME = '${c}'`) }).toEqual({ t, c, guarded: true });
                const inTr = one(new RegExp(`ALTER TABLE \`${t}\` ADD COLUMN (\`${c}\`.*?) AFTER \``).exec(trU)?.[1]);
                const inTable = one(new RegExp(`^\\s*(\`${c}\`.*?),?\\s*$`, 'm').exec(read(file))?.[1]);
                expect({ t, c, def: inTr }).toEqual({ t, c, def: inTable });
                expect(inTr).not.toBe('');
            }
        }
        expect(tr).toContain('ADD KEY `IX_AttendanceChanges_PrevBy` (`PrevByUserID`)');
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 28 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(28);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(27\),\s*\(28\)/);
    });

    it('the erase and the export know MemberCards and the replaced mark\'s holder; the data-rights page names the table', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        expect(erase).toMatch(/UPDATE `MemberCards` SET `IssuedByName` = myformer WHERE `IssuedByUserID` = _TargetUserID;/);
        expect(erase).toMatch(/UPDATE `MemberCards` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;/);
        expect(erase).toContain('UPDATE `AttendanceChanges` SET `PrevByName` = myformer WHERE `PrevByUserID` = _TargetUserID;');
        expect(exp).toContain("'memberCardsByYou' AS _set");
        expect(read('docs/DATA-rights.md')).toContain('| `MemberCards` |');
    });
});
