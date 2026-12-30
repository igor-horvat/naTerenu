import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'child_process';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { SWEPT_PREFIXES } from '../storage/s3Sweep';
import {
    CLUB_EXPORTS_JOB, EXPORT_KEEP_DAYS, SUPPORT_HIDDEN_KEY, asciiName, csvValue, exportFileName, exportKey, filePaths, hrDateTime, partCsv, partSheet,
    readmeText, supportHiddenFields,
} from './clubExitRules';
import { EXPORT_PARTS, NON_PART_SETS, W, partCsvName } from './clubExportParts';

/**
 * DATA RIGHTS AND THE CLUB'S EXIT (task 26) without a database: the table list (bin/CheckDataRights.sh), the export's parts against
 * ClubExportData, what the club's export and OUR ADMIN'S SUPPORT VIEW may never carry, the erase's new rules in AdminUserErase, the
 * closed club lost to its members, the one place a club closes. The erase run case by case on the demo is dataRights.db.spec.ts.
 */
const API = join(__dirname, '../../../..');
const proc = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const strip = (sql: string): string => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--([ \t][^\n]*)?$/gm, ' ');
const allProcs = (): { dir: string; name: string; sql: string }[] => readdirSync(join(API, 'mysql/proc'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ dir: d.name, name: f.replace(/\.sql$/, ''), sql: strip(readFileSync(join(API, 'mysql/proc', d.name, f), 'utf8')) })));
/** The named sets a proc selects ('<name>' AS _set), in order. */
const setsOf = (sql: string): string[] => [...strip(sql).matchAll(/SELECT\s+(?:DISTINCT\s+)?'([A-Za-z]+)' AS _set/g)].map((m) => m[1]);
/** The output columns of one named set: the alias, else the column (depth-0 commas between the set's name and its FROM). */
function setColumns(sql: string, set: string): string[] {
    const s = strip(sql);
    const at = s.search(new RegExp(`SELECT\\s+(?:DISTINCT\\s+)?'${set}' AS _set,`));
    if (at < 0) return [];
    const start = s.indexOf(',', at) + 1;
    let depth = 0; let i = start; const cols: string[] = []; let cur = '';
    for (; i < s.length; i++) {
        const c = s[i];
        if (c === '(') depth++;
        if (c === ')') depth--;
        if (depth === 0 && /\sFROM\s/.test(s.slice(i, i + 6))) break;
        if (depth === 0 && c === ',') { cols.push(cur); cur = ''; continue; }
        cur += c;
    }
    cols.push(cur);
    return cols.map((c) => {
        const alias = /AS\s+`([A-Za-z0-9_]+)`\s*$/.exec(c.trim());
        if (alias) return alias[1];
        const ids = [...c.matchAll(/`([A-Za-z0-9_]+)`/g)];
        return ids.length ? ids[ids.length - 1][1] : c.trim();
    }).filter(Boolean);
}

describe('THE TABLE LIST (api/docs/DATA-rights.md): every table, its export and its erase', () => {
    it('bin/CheckDataRights.sh passes: every table and view of mysql/tables/ is on the list, every export set it names exists', () => {
        const out = execFileSync('bash', [join(API, 'bin/CheckDataRights.sh')], { encoding: 'utf8' });
        expect(out).toMatch(/OK: every table is on the list/);
        expect(out).toMatch(/marked L for the lawyer/);
    });

    it('THE EXPORT\'S COMPLETENESS: every table the list says holds an account id names an export set, or says why not -- and every such set exists', () => {
        const doc = readFileSync(join(API, 'docs/DATA-rights.md'), 'utf8');
        const sets = new Set(setsOf(proc('Users', 'UserDataExportGet')));
        const rows = doc.split('\n').filter((l) => /^\| `[A-Za-z0-9_]+`/.test(l)).map((l) => l.split('|').map((c) => c.trim()));
        expect(rows.length).toBeGreaterThan(130);
        for (const r of rows.filter((x) => /\bU\b/.test(x[2]))) {
            const named = [...r[3].matchAll(/`([A-Za-z]+)/g)].map((m) => m[1]).filter((n) => sets.has(n));
            expect({ table: r[1], ok: named.length > 0 || /^not exported \(/.test(r[3]) }).toEqual({ table: r[1], ok: true });
        }
        // what the task names: my account, my person, my children and links, their records, consents, the children's charges and
        // payments, RSVPs, my messages, announcements seen, polls answered, "who looked at mine"
        for (const s of ['profile', 'person', 'children', 'memberRecords', 'memberConsentsSignedByYou', 'feeChargesOfYourChildren', 'paymentsOfYourChildren',
            'eventRepliesByYou', 'messagesYouSent', 'announcementsToYou', 'pollsAskedOfYou', 'sensitiveAccessToYours', 'clubExportsByYou', 'clubClosuresByYou']) {
            expect(sets.has(s)).toBe(true);
        }
    });

    it('the children\'s charges and payments: a FULL guardian\'s or the NAMED PAYER\'s, never the person\'s own (that is feeChargesOfYou)', () => {
        const exp = strip(proc('Users', 'UserDataExportGet'));
        for (const set of ['feeChargesOfYourChildren', 'paymentsOfYourChildren']) {
            const body = exp.slice(exp.indexOf(`'${set}' AS _set`), exp.indexOf(';', exp.indexOf(`'${set}' AS _set`)));
            expect(body).toMatch(/WHERE NOT \(p\.`UserID` <=> _UserID\)/);
            expect(body).toMatch(/m\.`PayerUserID` = _UserID/);
            expect(body).toMatch(/g\.`EndedAt` IS NULL AND g\.`Level` = 'full'/);
        }
    });
});

describe('THE CLUB\'S EXPORT: the parts, never a chat text, the sensitive data only when the president asked (and logged)', () => {
    const data = proc('ClubExit', 'ClubExportData');

    it('every part is a set of ClubExportData and every set of it (but meta and files) is a part', () => {
        const sets = setsOf(data);
        for (const p of EXPORT_PARTS) expect({ part: p.file, inProc: sets.includes(p.set) }).toEqual({ part: p.file, inProc: true });
        for (const s of sets.filter((x) => !(NON_PART_SETS as readonly string[]).includes(x))) {
            expect({ set: s, isPart: EXPORT_PARTS.some((p) => p.set === s) }).toEqual({ set: s, isPart: true });
        }
        // every column a part writes comes out of its set
        for (const p of EXPORT_PARTS) {
            const cols = setColumns(data, p.set).map((c) => (c === 'OibEnc' ? 'Oib' : c));
            for (const c of p.columns) expect({ part: p.file, col: c.key, there: cols.includes(c.key) }).toEqual({ part: p.file, col: c.key, there: true });
        }
    });

    it('files, sheets and the CSV names are unique, short and ASCII', () => {
        const files = EXPORT_PARTS.map((p) => p.file); const sheets = EXPORT_PARTS.map((p) => p.sheet);
        expect(new Set(files).size).toBe(files.length);
        expect(new Set(sheets).size).toBe(sheets.length);
        for (const p of EXPORT_PARTS) {
            expect(p.file).toMatch(/^[a-z0-9-]+$/);
            expect(p.sheet.length).toBeLessThanOrEqual(31);
            expect(p.sheet).not.toMatch(/[[\]:*?/\\]/);
        }
        expect(partCsvName(0, EXPORT_PARTS[0])).toBe('podaci-csv/01-clanovi.csv');
        // a new part goes at the end: the files a club already has keep their numbers (task 77 put two in the middle first and
        // the rehearsal's ZIP lost 17-evidencija-dolazaka.csv). The sensitive parts stay last before the later additions.
        const plain = EXPORT_PARTS.filter((p) => !p.sensitive);
        const at = (file: string): string => { const i = plain.findIndex((p) => p.file === file); return partCsvName(i, plain[i]); };
        expect([at('zaduzenja'), at('uplate'), at('evidencija-dolazaka'), at('rezultati-anketa')])
            .toEqual(['podaci-csv/10-zaduzenja.csv', 'podaci-csv/11-uplate.csv', 'podaci-csv/17-evidencija-dolazaka.csv', 'podaci-csv/20-rezultati-anketa.csv']);
        expect(EXPORT_PARTS.slice(-31).map((p) => p.file)).toEqual(['povrati-preplata', 'prijenosi-preplata', 'utakmice', 'sastavi-utakmica',
            'pravila-statuta', 'clanovi-tijela', 'glasanja', 'popisi-biraca', 'ispravci-popisa-biraca', 'prigovori-na-popis',
            // task 81: binding votes (the secret box and the chain only of a vote counted or cancelled; the box names nobody)
            'prijedlozi-glasanja', 'prilozi-glasanja', 'predani-glasovi', 'javni-glasovi', 'tajna-glasacka-kutija', 'lanac-glasanja',
            // task 82: sessions (a secret round's paper only as its confirmed totals; the minutes and filings as kept)
            'sjednice', 'dnevni-red', 'prisutnost-sjednica', 'punomoci', 'krugovi-glasanja', 'glasaci-krugova', 'papirnati-glasovi', 'zapisnici',
            'prijave-uredu',
            // task 83: volunteers (the signed contracts as files under datoteke/volonteri/)
            'volonterske-akcije', 'volonteri', 'prijave-volontera', 'sati-volontiranja', 'troskovi-volontera', 'potvrde-o-volontiranju']);
    });

    it('NEVER A CHAT TEXT: no part, and ClubExportData reads no conversation, message, kept copy, report or concern', () => {
        expect(data).not.toMatch(/`(Messages|MessageKept|MessageReports|ConcernReports|Conversations|ConversationMembers|MessagePollOptions)`/);
        expect(EXPORT_PARTS.some((p) => /poruk|chat|razgovor/i.test(p.file + p.set))).toBe(false);
    });

    it('HEALTH AND CRIMINAL-RECORD DATA: read only inside IF mysens = 1, LOGGED as export there, and only a president\'s request is built', () => {
        const s = strip(data);
        const inside = s.slice(s.indexOf('IF mysens = 1 THEN'), s.lastIndexOf('END IF;'));
        const outside = s.replace(inside, '');
        for (const t of ['MedicalChecks', 'BackgroundChecks', 'ChildWorkBans', 'SensitiveAccessLog']) {
            expect(inside).toContain(`\`${t}\``);
            expect(outside).not.toContain(`\`${t}\``);
        }
        expect(inside).toMatch(/CALL `SensitiveAccessLogAdd`\(myclub, myby, 'president', 'medical', 'export', 'export'/);
        expect(inside).toMatch(/CALL `SensitiveAccessLogAdd`\(myclub, myby, 'president', 'background', 'export', 'export'/);
        expect(s).toMatch(/CALL `ClubAccessGet`\(myclub, IFNULL\(myby, 0\)[\s\S]*?IF mypres = 0 THEN\s+SELECT 118008 AS exit_code/);
        for (const p of EXPORT_PARTS.filter((x) => x.sensitive)) expect(inside).toContain(`'${p.set}' AS _set`);
        // a sensitive export goes ONLY to the president who asked for it
        expect(strip(proc('ClubExit', 'ClubExportFileGet'))).toMatch(/IF mypres = 0 OR \(mysens = 1 AND NOT \(myby <=> _UserID\)\) THEN\s+SELECT 118003/);
    });

    it('only a president asks (118001); one at a time per club (118002); not a write of the club\'s data (a closed club exports)', () => {
        const r = strip(proc('ClubExit', 'ClubExportRequest'));
        expect(r).toMatch(/IF mypres = 0 THEN\s+SELECT 118001 AS exit_code/);
        expect(r).toMatch(/`Status` IN \('queued', 'running'\)[\s\S]*?SELECT 118002/);
        expect(r).not.toMatch(/ClubWriteCheck/);
        expect(r).toMatch(/CALL `ClubExportQueue`\(/);
        // ClubExportQueue is the only INSERT into ClubExports
        expect(allProcs().filter((p) => /INSERT INTO `ClubExports`/.test(p.sql)).map((p) => p.name)).toEqual(['ClubExportQueue']);
    });

    it('the ZIP: under club-exports/ (swept, referenced), kept EXPORT_KEEP_DAYS, built by the minute job club-exports (no @Cron)', () => {
        expect(exportKey(7)).toMatch(/^club-exports\/7\/[0-9a-f-]{36}\.zip$/);
        expect(SWEPT_PREFIXES).toContain('club-exports/');
        expect(proc('Admin', 'S3ReferencedKeysGet')).toContain("'ClubExports.FileS3Key'");
        expect(EXPORT_KEEP_DAYS).toBe(7);
        expect(CLUB_EXPORTS_JOB).toBe('club-exports');
        const worker = readFileSync(join(__dirname, 'clubExport.worker.ts'), 'utf8');
        expect(worker).toMatch(/registerMinute\(\{\s+name: CLUB_EXPORTS_JOB/);
        expect(worker).not.toMatch(/@Cron/);
        expect(exportFileName('NK Primjer Čakovec', '2026-11-13', 'closing')).toBe('Zatvaranje-NK-Primjer-Cakovec-2026-11-13.zip');
        expect(asciiName('Đakovo ŠK žđ')).toBe('Dakovo-SK-zd');
    });

    it('the values: a BOM, ";", CRLF, a formula escaped (PLAN §5.12), euros with a comma, Croatian days, Zagreb\'s time, da / ne, the words', () => {
        const part = EXPORT_PARTS.find((p) => p.set === 'charges')!;
        const csv = partCsv(part, [{ ChargeID: 1, MemberNo: 5, Member: '=HYPERLINK("x")', PlanName: 'Trening; U11', AmountCents: 3500, PaidCents: 0, DueDate: '2026-11-15', Status: 'partly', IssuedAt: new Date('2026-11-12T06:04:00Z') }]).toString('utf8');
        expect(csv.startsWith('﻿ID;Broj člana;Član;')).toBe(true);
        expect(csv).toContain('\r\n');
        expect(csv).toContain("'=HYPERLINK(\"\"x\"\")");
        expect(csv).toContain('"Trening; U11"');
        expect(csv).toContain('35,00');
        expect(csv).toContain('15.11.2026.');
        expect(csv).toContain('Djelomično plaćeno');
        expect(csv).toContain('12.11.2026. 07:04');
        expect(hrDateTime('2026-07-01T10:00:00Z')).toBe('01.07.2026. 12:00');
        expect(csvValue({ key: 'x', header: 'x', type: 'bool' }, 1)).toBe('da');
        expect(csvValue({ key: 'x', header: 'x', words: W.category }, 'honorary')).toBe('počasni');
        const sheet = partSheet(part, [{ AmountCents: 1234, MemberNo: 7, Member: '+38591' }]);
        expect(sheet.data[1]).toContainEqual({ value: 12.34, type: Number, format: '#,##0.00' });
        expect(sheet.data[1]).toContainEqual({ value: 7, type: Number });
        expect(sheet.data[1]).toContainEqual({ value: "'+38591", type: String });
    });

    it('the stored files get unique ASCII-safe paths; the README says what is NOT in the ZIP', () => {
        const paths = filePaths([{ Kind: 'decision', Label: '1-2026', FileName: 'zapisnik.pdf' }, { Kind: 'decision', Label: '1-2026', FileName: 'zapisnik.pdf' },
            { Kind: 'announcement', Label: '4', FileName: 'raspored.pdf' }]);
        expect(paths).toEqual(['datoteke/odluke/1-2026_zapisnik.pdf', 'datoteke/odluke/1-2026_zapisnik_2.pdf', 'datoteke/obavijesti/4_raspored.pdf']);
        const readme = readmeText({ club: { LegalName: 'NK Primjer', Oib: '58204193762' }, kind: 'export', requestedBy: 'Zoran', madeAt: new Date(), withSensitive: false,
            keepDays: 7, parts: [{ part: EXPORT_PARTS[0], rows: 3 }], pdfs: ['popis članova'], files: 0, missing: [], notes: [] }).toString('utf8');
        expect(readme).toContain('tekstovi poruka iz Svlačionice');
        expect(readme).toContain('samo na izričit zahtjev predsjednika');
        expect(readme).toMatch(/clanovi\s+3/);
    });
});

describe('OUR ADMIN\'S SUPPORT VIEW: read only, audited, never health, criminal-record data, chat texts or OIBs', () => {
    const sql = proc('ClubExit', 'AdminClubSupportGet');

    it('the proc touches none of those tables and selects none of those columns', () => {
        expect(strip(sql)).not.toMatch(/`(MedicalChecks|BackgroundChecks|ChildWorkBans|SensitiveAccessLog|SensitiveAccessSubjects|Obligations|MessageKept|MessageReports|ConcernReports|PollAnswers|PollRecipients|MemberContacts)`/);
        expect(strip(sql)).not.toMatch(/`(OibEnc|PartnerOibEnc|BodyEnc|NoteEnc)`/);
        expect(strip(sql)).not.toMatch(/m\.`Body`|`Messages` m[^;]*`Body`/);
        for (const set of setsOf(sql)) {
            for (const col of setColumns(sql, set)) expect({ set, col, hidden: SUPPORT_HIDDEN_KEY.test(col) }).toEqual({ set, col, hidden: false });
        }
        expect(strip(sql)).toMatch(/IF mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203/);
    });

    it('the route: EVERY OPENING AUDITED (club.support-view), and a hidden field on its way out is refused, never sent', () => {
        const ctl = readFileSync(join(__dirname, 'clubExit.controller.ts'), 'utf8');
        expect(ctl).toMatch(/@Get\('\/:ClubID\/support'\)\s+@Roles\('admin'\)/);
        expect(ctl).toMatch(/action: 'club\.support-view'[\s\S]*?const hits = supportHiddenFields\(sets\);\s+if \(hits\.length > 0\) \{[\s\S]*?throw new HttpException\('118021'/);
    });

    it('supportHiddenFields finds a hidden key, a person\'s OIB and a ciphertext anywhere; the club\'s own OIB is allowed', () => {
        expect(supportHiddenFields({ club: { ClubOib: '58204193762' }, members: [{ Name: 'Luka', HasOib: 1 }] })).toEqual([]);
        expect(supportHiddenFields({ members: [{ Oib: '12345678903' }] })).toEqual(['$.members[0].Oib', '$.members[0].Oib = 12345678903']);
        expect(supportHiddenFields({ x: [{ Note: 'OIB 12345678903' }] })).toHaveLength(1);
        expect(supportHiddenFields({ x: [{ Text: 'v1:QUJDREVGR0hJSktMTU5PUFFSU1RVVg==' }] })).toHaveLength(1);
        for (const k of ['Body', 'ExamDate', 'FitUntil', 'IssuedOn', 'Clear', 'PersonName', 'Email', 'Phone', 'Address', 'Iban']) {
            expect(supportHiddenFields({ s: [{ [k]: 'x' }] })).toEqual([`$.s[0].${k}`]);
        }
    });
});

describe('THE ERASE (task 26): names, messages, consents, the exports; the API always owns the transaction', () => {
    const erase = proc('Users', 'AdminUserErase');
    const body = strip(erase);

    it('every "Bivši korisnik" is written BEFORE the id it is found by is cleared', () => {
        for (const m of body.matchAll(/UPDATE `(\w+)` SET `(\w+)` = myformer(?:, [^W]*)? WHERE `(\w+)` = _TargetUserID/g)) {
            const [, table, , idCol] = m;
            const clear = body.indexOf(`UPDATE \`${table}\` SET \`${idCol}\` = NULL WHERE \`${idCol}\` = _TargetUserID`);
            if (clear >= 0) expect({ table, idCol, before: (m.index ?? 0) < clear }).toEqual({ table, idCol, before: true });
        }
    });

    it('the names that ARE the club\'s record stay: the cashier of a numbered document, the receiver of cash, the coach present, the subject', () => {
        expect(body).toMatch(/UPDATE `TreasuryEntries` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID AND `CashDocNo` IS NULL;/);
        expect(body).not.toMatch(/`TakenByName` = myformer|`PayerName` = myformer|`CoachName` = myformer|`PersonName` = myformer|`CoachName` = ''/);
        expect(body).not.toMatch(/`(MsgFromName|HandledByName)` = myformer/);
        expect(erase).toContain("DECLARE myformer      VARCHAR(20) DEFAULT 'Bivši korisnik';");
    });

    it('messages: the 90-day copy of a chat with minors is made BEFORE the text goes; the line stays deleted under "Bivši korisnik"', () => {
        const kept = body.indexOf('INSERT INTO `MessageKept`');
        const gone = body.indexOf("UPDATE `Messages` SET `IsDeleted` = 1, `DeletedAt` = IFNULL(`DeletedAt`, NOW()), `Body` = '', `FromName` = myformer");
        expect(kept).toBeGreaterThan(0);
        expect(gone).toBeGreaterThan(kept);
        expect(body.slice(kept, gone)).toMatch(/c\.`HasMinors` = 1/);
        expect(body.slice(kept, gone)).toMatch(/NOW\(\) \+ INTERVAL 90 DAY/);
        expect(body).toMatch(/AND NOT EXISTS \(SELECT 1 FROM `MessageReports` r WHERE r\.`MessageID` = m\.`MessageID`\)/);
    });

    it('consents: the rows stay, the signer anonymised; the exports and closures lose the person; the last president is refused', () => {
        expect(body).toMatch(/UPDATE `MemberConsents` SET `SignedByName` = myformer, `DeviceID` = '' WHERE `SignedByUserID` = _TargetUserID;/);
        expect(body).not.toMatch(/DELETE[^;]*`MemberConsents`/);
        expect(body).toMatch(/UPDATE `ClubExports` SET `RequestedByName` = myformer, `RequestedByUserID` = NULL/);
        expect(body).toMatch(/UPDATE `ClubClosures` SET `AskedByName` = myformer, `AskedByUserID` = NULL/);
        expect(body).toMatch(/SET mycode = 115647/);
    });

    it('_OwnTx: the API always passes 1 (its own transaction); 0 is the rolled-back DB spec\'s only', () => {
        expect(readFileSync(join(__dirname, '../user/user.service.ts'), 'utf8')).toContain("'CALL AdminUserErase(?,?,?,?,1)'");
        expect(body).toMatch(/IF IFNULL\(_OwnTx, 1\) = 1 THEN\s+START TRANSACTION;/);
        expect(body).toMatch(/IF IFNULL\(_OwnTx, 1\) = 1 THEN\s+COMMIT;/);
        const callers = allProcs().filter((p) => /CALL `?AdminUserErase`?\(/.test(p.sql)).map((p) => p.name);
        expect(callers).toEqual([]);
    });
});

describe('CLOSING A CLUB: the one place, the export first, parents lose the club, nothing more is sent', () => {
    it('ClubCloseApply is the ONE place a club becomes closed; our admin\'s switch and the confirmed request both call it', () => {
        const setters = allProcs().filter((p) => /UPDATE `Clubs` SET `Status` = 'closed'/.test(p.sql)).map((p) => p.name);
        expect(setters).toEqual(['ClubCloseApply']);
        const callers = allProcs().filter((p) => /CALL `ClubCloseApply`\(/.test(p.sql)).map((p) => p.name).sort();
        expect(callers).toEqual(['AdminClubCloseConfirm', 'AdminClubStatusSet']);
        const apply = strip(proc('ClubExit', 'ClubCloseApply'));
        for (const re of [/`Slips` SET `MailState` = 'dropped'/, /`DunningSent` SET `State` = 'dropped'/, /r\.`MailState` = 'dropped'/, /`MemberInvites` SET `Status` = 'revoked'/,
            /`ReminderQueue` SET `Status` = 4/, /`Invites` SET `Status` = 'revoked'/, /`PublicPage` = 0/, /`SignupForms` SET `Open` = 0/]) expect(apply).toMatch(re);
        expect(apply).not.toMatch(/DELETE/);
    });

    it('the president asks behind the step-up; our admin confirms behind it, ONLY once the closing export is ready (118015)', () => {
        const ctl = readFileSync(join(__dirname, 'clubExit.controller.ts'), 'utf8');
        expect(ctl).toMatch(/@Post\('\/clubs\/:ClubID\/close'\)\s+@Roles\('user'\)\s+@ApiBearerAuth\(\)\s+@RequireReauth\(\{ action: 'club\.close-ask'/);
        expect(ctl).toMatch(/@Post\('\/:ClubID\/close-confirm'\)\s+@Roles\('admin'\)\s+@ApiBearerAuth\(\)\s+@RequireReauth\(\{ action: 'club\.close-confirm'/);
        const confirm = strip(proc('ClubExit', 'AdminClubCloseConfirm'));
        expect(confirm).toMatch(/IF NOT \(myexport <=> 'ready'\) AND NOT \(myexport <=> 'expired'\) THEN\s+SELECT 118015/);
        expect(confirm.indexOf('SELECT 118015')).toBeLessThan(confirm.indexOf('CALL `ClubCloseApply`'));
        const ask = strip(proc('ClubExit', 'ClubCloseAsk'));
        expect(ask).toMatch(/IF mypres = 0 THEN\s+SELECT 118011/);
        expect(ask).toMatch(/CALL `ClubExportQueue`\(_ClubID, _UserID, 'closing', _WithSensitive, myexport\);/);
        // our admin's own switch still gives the club its export
        expect(strip(proc('Clubs', 'AdminClubStatusSet'))).toMatch(/CALL `ClubExportQueue`\(_ClubID, mypresident, 'closing', 0, myexport\);/);
    });

    it('PARENTS AND MEMBERS LOSE A CLOSED CLUB: no members\' proc lists a closed club; the chat, announcements and polls drop it for them', () => {
        for (const p of allProcs()) expect({ p: p.name, closed: /'active', 'paused', 'closed'/.test(p.sql) }).toEqual({ p: p.name, closed: false });
        expect(strip(proc('Members', 'MembersMine'))).toMatch(/c\.`Status` IN \('active', 'paused'\)/);
        expect(strip(proc('Chat', 'ConversationsMine'))).toMatch(/AND \(cl\.`Status` <> 'closed' OR cm\.`Standing` = 'staff'\)/);
        expect(strip(proc('Chat', 'ConversationAccessCheck'))).toMatch(/IF mystanding <> 'staff' AND EXISTS \(SELECT 1 FROM `Clubs` cl WHERE cl\.`ClubID` = _ClubID AND cl\.`Status` = 'closed'\) THEN\s+SET _ClubID = 0, _Kind = '', _HasMinors = 0, _Code = 117801/);
        for (const [dir, name] of [['ClubAnnouncements', 'ClubAnnouncementAccess'], ['Glas', 'PollAccess']]) {
            expect(strip(proc(dir, name))).toMatch(/`Status` = 'closed'\) THEN\s+SET _IsRecipient = 0;/);
        }
    });
});
