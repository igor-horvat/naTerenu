import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { HttpStatus } from '@nestjs/common';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { decryptField, encryptField, isEncryptedField, loadFieldKeys, oibHash } from '../../../common/crypto/fieldCrypto';
import { exitCodeStatus } from '../../../common/database/exitStatus';
import { PdfService } from '../../../common/pdf/pdf.service';
import { isValidOib } from '../../../common/validation/oib';
import { CHECKLIST_LINES } from '../clubs/onboardingRules';
import { GroupCoachesDto, GroupDto, MemberDto, MemberLeftDto, MembersExportQuery, MembersQuery, NewSeasonDto, SeasonDto } from './dto';
import {
    CONTACT_RELATIONS, MEMBER_CATEGORIES, MEMBER_LIST_FIELDS, MEMBER_PAGE_FIELDS, NEVER_FOR_COACH, REGISTER_FIELDS, STATUTORY_FIELDS, categoryLabel,
    dayOf, hrDate, isOfFullAge, leftDateOn, maySeeOib, mayWriteMembers, memberOibScope, memberView, nextSeasonGroup, onRegister, safeCell, shiftYears,
    type RoleFlags, type SeasonGroup,
} from './memberRules';
import { REGISTER_HEADERS, attachmentHeader, registerCells, registerPdf, registerSubtitle, registerXlsx, type RegisterInput } from './membersRegister';

const API = join(__dirname, '../../../..');
const proc = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const table = (name: string): string => readFileSync(join(API, 'mysql/tables', name), 'utf8');
/** The SQL without its comments: what actually runs. */
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const codes = (o: object): string[] => {
    const walk = (es: ReturnType<typeof validateSync>): string[] => es.flatMap((e) => [...Object.values(e.constraints ?? {}), ...walk(e.children ?? [])]);
    return walk(validateSync(o));
};
const procFiles = (): Array<{ dir: string; name: string; sql: string }> =>
    readdirSync(join(API, 'mysql/proc')).flatMap((dir) => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ dir, name: f.replace(/\.sql$/, ''), sql: strip(readFileSync(join(API, 'mysql/proc', dir, f), 'utf8')) })));

/**
 * The column names of every `SELECT '<set>' AS _set, ... FROM` in a proc, in the order the SELECTs appear: what a
 * result set really carries. Commas inside parentheses do not split; a column's name is its alias, or its own name.
 */
function setColumns(sql: string, set: string): string[][] {
    const out: string[][] = [];
    const re = new RegExp(`SELECT '${set}' AS _set,`, 'g');
    for (let m = re.exec(sql); m; m = re.exec(sql)) {
        let depth = 0; let i = m.index + m[0].length; let cur = ''; const cols: string[] = [];
        for (; i < sql.length; i++) {
            const ch = sql[i];
            if (ch === '(') depth++;
            if (ch === ')') depth--;
            if (depth === 0 && /^\sFROM\s/.test(sql.slice(i, i + 6))) break;
            if (depth === 0 && ch === ',') { cols.push(cur); cur = ''; } else cur += ch;
        }
        cols.push(cur);
        out.push(cols.map((c) => {
            const alias = /AS `(\w+)`\s*$/.exec(c.trim());
            const names = c.match(/`(\w+)`/g) ?? [];
            return alias ? alias[1] : (names[names.length - 1] ?? c.trim()).replace(/`/g, '');
        }));
    }
    return out;
}

const KEY = 'ab'.repeat(32);
const keys = loadFieldKeys({ FIELD_ENCRYPTION_KEY: KEY } as NodeJS.ProcessEnv);
const nobody: RoleFlags = { isPresident: false, isTreasurer: false, isSecretary: false, isCoach: false, isTeamManager: false };
const as = (o: Partial<RoleFlags>): RoleFlags => ({ ...nobody, ...o });
const good = { Name: 'Luka', Surname: 'Horvat' };

describe('the member number: the club\'s own counter, next free, never reused (PLAN §4.1 step 2)', () => {
    const next = strip(proc('Members', 'MemberNumberNext'));
    const save = strip(proc('Members', 'ClubMemberSave'));

    it('the counter\'s row is WRITTEN FIRST, inside the caller\'s transaction: two parallel inserts wait for each other', () => {
        // the write takes the row's lock (or the gap's, for a club's first member) and holds it until COMMIT
        expect(next).toMatch(/INSERT INTO `MemberCounters` \(`ClubID`, `LastNo`\) VALUES \(_ClubID, 1\)\s+ON DUPLICATE KEY UPDATE `LastNo` = `LastNo` \+ 1;\s+SELECT `LastNo` INTO _MemberNo FROM `MemberCounters` WHERE `ClubID` = _ClubID;/);
        expect(next).not.toMatch(/START TRANSACTION|COMMIT/);          // no transaction of its own: the caller's
        // ClubMemberSave: START TRANSACTION -> the number -> the member's row -> COMMIT
        expect(save).toMatch(/START TRANSACTION;\s+IF myid = 0 THEN\s+CALL `MemberNumberNext`\(myclub, IFNULL\(_MemberNo, 0\), myno\);[\s\S]*?INSERT INTO `ClubMembers`[\s\S]*?COMMIT;/);
        // and the database refuses a doubled number whatever happens
        expect(table('215_ClubMembers.sql')).toMatch(/UNIQUE KEY `UK_ClubMembers_No` \(`ClubID`, `MemberNo`\)/);
    });

    it('never reused: the counter only goes up, a member who left keeps the row, and nothing deletes a member', () => {
        expect(next).not.toMatch(/`LastNo` - 1|MAX\(.*`MemberNo`/);
        expect(next).toMatch(/ON DUPLICATE KEY UPDATE `LastNo` = GREATEST\(`LastNo`, _Wanted\)/);       // a wanted number lifts it, never lowers it
        const writers = procFiles().filter((p) => /(INSERT INTO|UPDATE) `MemberCounters`/.test(p.sql)).map((p) => p.name);
        expect(writers).toEqual(['MemberNumberNext']);
        // a number that is taken is refused; the club's own old number is taken as given when it is free
        expect(next).toMatch(/IF NOT EXISTS \(SELECT 1 FROM `ClubMembers` m WHERE m\.`ClubID` = _ClubID AND m\.`MemberNo` = _Wanted\) THEN\s+SET _MemberNo = _Wanted;/);
        expect(save).toMatch(/IF myno = 0 THEN\s+ROLLBACK;\s+SELECT 117504 AS exit_code/);
        // no procedure deletes a member record, a group stay or a logged change ("the row stays")
        const deleters = procFiles().filter((p) => /DELETE (\w+ )?FROM `(ClubMembers|MemberGroups|MemberChanges)`/.test(p.sql)).map((p) => p.name);
        expect(deleters).toEqual([]);
        // an update never touches the number
        expect(save).not.toMatch(/m\.`MemberNo` = /);
        expect(strip(proc('Members', 'ClubMemberLeftSet'))).toMatch(/UPDATE `ClubMembers` SET `LeftDate` = _LeftDate, `LeftReason` =/);
    });
});

describe('the OIB: encrypted, with a keyed hash that finds duplicates (PLAN §5.7)', () => {
    const OIB = '12345678903';

    it('the hash is the club\'s: the same OIB twice in a club is one hash; another club, another hash', () => {
        expect(isValidOib(OIB)).toBe(true);
        const a = oibHash(keys, memberOibScope(7), OIB);
        expect(a).toMatch(/^[0-9a-f]{64}$/);
        expect(oibHash(keys, memberOibScope(7), '123 456 789 03')).toBe(a);      // as typed, with spaces
        expect(oibHash(keys, memberOibScope(8), OIB)).not.toBe(a);              // two clubs' hashes cannot be joined
        expect(oibHash(keys, memberOibScope(7), '12345678911')).not.toBe(a);
        // without the key the hash cannot be recomputed: another key, another hash
        expect(oibHash(loadFieldKeys({ FIELD_ENCRYPTION_KEY: 'cd'.repeat(32) } as NodeJS.ProcessEnv), memberOibScope(7), OIB)).not.toBe(a);
    });

    it('the duplicate check is the hash: the proc refuses a second member with it (117503) and the table has the UNIQUE key', () => {
        const save = strip(proc('Members', 'ClubMemberSave'));
        expect(save).toMatch(/IF IFNULL\(_OibMode, 0\) = 1 AND EXISTS \(SELECT 1 FROM `ClubMembers` m\s+WHERE m\.`ClubID` = myclub AND m\.`OibHash` = _OibHash AND m\.`MemberID` <> myid\) THEN\s+SELECT 117503 AS exit_code/);
        const t = table('215_ClubMembers.sql');
        expect(t).toMatch(/UNIQUE KEY `UK_ClubMembers_Oib` \(`ClubID`, `OibHash`\)/);
        expect(t).toMatch(/`OibEnc`\s+varchar\(160\)[^\n]*NULL DEFAULT NULL/);
        expect(t).toMatch(/`OibHash`\s+char\(64\)[^\n]*NULL DEFAULT NULL/);       // several members without an OIB are allowed
        // no readable OIB column anywhere in the member tables
        for (const f of ['215_ClubMembers.sql', '218_MemberContacts.sql', '219_MemberChanges.sql']) expect(strip(table(f))).not.toMatch(/`Oib`/);
    });

    it('the ciphertext opens only in its own club, never reads as an OIB, and the proc never sees the number', () => {
        const enc = encryptField(keys, memberOibScope(7), OIB);
        expect(isEncryptedField(enc)).toBe(true);
        expect(enc).not.toContain(OIB);
        expect(decryptField(keys, memberOibScope(7), enc)).toBe(OIB);
        expect(decryptField(keys, memberOibScope(8), enc)).toBeNull();          // copied to another club's row: does not open
        expect(encryptField(keys, memberOibScope(7), OIB)).not.toBe(enc);       // a random IV: equal OIBs do not look equal
        // ClubMemberSave takes only the ciphertext and the hash
        expect(proc('Members', 'ClubMemberSave')).toMatch(/IN _OibEnc\s+VARCHAR\(160\),[^\n]*\n\s+IN _OibHash\s+CHAR\(64\),/);
        expect(strip(proc('Members', 'ClubMemberSave'))).not.toMatch(/IN _Oib\s/);
        // the controller: encrypt before the proc, refuse without a key (never a plain value), open only an OibEnc the proc gave
        const c = readFileSync(join(__dirname, 'members.controller.ts'), 'utf8');
        expect(c).toMatch(/if \(!this\.crypto\.ready\(\)\) throw new HttpException\('117516', HttpStatus\.NOT_ACCEPTABLE\);/);
        expect(c).toMatch(/enc: this\.crypto\.encrypt\(scope, oib\), hash: this\.crypto\.oibHash\(scope, oib\)/);
        expect(c).toMatch(/if \(!row \|\| !\('OibEnc' in row\)\) return row;/);
    });

    it('the DTO: a wrong check digit is refused; absent = keep, empty = no OIB', () => {
        expect(codes(plainToInstance(MemberDto, { ...good, Oib: OIB }))).toEqual([]);
        expect(codes(plainToInstance(MemberDto, { ...good, Oib: '12345678901' }))).toContain('42073');
        expect(codes(plainToInstance(MemberDto, { ...good, Oib: '123' }))).toContain('42073');
        expect(plainToInstance(MemberDto, { ...good, Oib: '123 456 789 03' }).Oib).toBe(OIB);
        expect(plainToInstance(MemberDto, { ...good, Oib: '  ' }).Oib).toBeNull();
        expect(codes(plainToInstance(MemberDto, { ...good, Oib: '' }))).toEqual([]);
        expect(plainToInstance(MemberDto, good).Oib).toBeUndefined();
        expect(codes(plainToInstance(MemberDto, good))).toEqual([]);              // only the name is required
        expect(codes(plainToInstance(MemberDto, { Surname: 'Horvat' }))).toContain('42072');
    });
});

describe('who may read which field (PLAN §2.1, §4.1 "Who", §5.12): the API does not send what the screen does not show', () => {
    const get = strip(proc('Members', 'ClubMemberGet'));
    const list = strip(proc('Members', 'ClubMembersList'));

    it('the view follows the role: president and secretary the whole record, treasurer names and groups, a coach the roster', () => {
        expect(memberView(as({ isPresident: true }))).toBe('wide');
        expect(memberView(as({ isSecretary: true, isCoach: true }))).toBe('wide');
        expect(memberView(as({ isTreasurer: true, isCoach: true }))).toBe('treasurer');
        expect(memberView(as({ isCoach: true }))).toBe('coach');
        expect(memberView(as({ isTeamManager: true }))).toBe('coach');
        expect(memberView(nobody)).toBeNull();
        for (const r of [as({ isTreasurer: true }), as({ isCoach: true }), as({ isTeamManager: true }), nobody]) {
            expect(maySeeOib(r)).toBe(false);
            expect(mayWriteMembers(r)).toBe(false);
        }
        expect(maySeeOib(as({ isSecretary: true }))).toBe(true);
        expect(mayWriteMembers(as({ isPresident: true }))).toBe(true);
    });

    it('A MEMBER\'S PAGE: each role gets exactly its columns -- a coach and the treasurer no OIB, no address, no note', () => {
        const [wide, treasurer, coach] = setColumns(get, 'member');
        expect(wide).toEqual(MEMBER_PAGE_FIELDS.wide);
        expect(treasurer).toEqual(MEMBER_PAGE_FIELDS.treasurer);
        expect(coach).toEqual(MEMBER_PAGE_FIELDS.coach);
        for (const banned of NEVER_FOR_COACH) {
            expect(coach).not.toContain(banned);
            expect(treasurer).not.toContain(banned);
        }
        // the branches are picked by the role the proc worked out itself, never by a parameter
        expect(get).toMatch(/SET mywide = IF\(mypres = 1 OR mysec = 1, 1, 0\), myboard = IF\(mywide = 1 OR mytreas = 1, 1, 0\);/);
        expect(get).toMatch(/IF mywide = 1 THEN\s+SELECT 'member' AS _set[\s\S]*?ELSEIF mytreas = 1 THEN\s+SELECT 'member' AS _set[\s\S]*?ELSE\s+SELECT 'member' AS _set/);
        expect(proc('Members', 'ClubMemberGet')).toMatch(/CREATE PROCEDURE `ClubMemberGet`\(\s+IN _UserID\s+INT UNSIGNED,\s+IN _MemberID INT UNSIGNED\s+\)/);
    });

    it('THE LIST AND A ROSTER: the same three shapes; what is missing only for who keeps the list', () => {
        const [wide, treasurer, coach] = setColumns(list, 'members');
        expect(wide).toEqual(MEMBER_LIST_FIELDS.wide);
        expect(treasurer).toEqual(MEMBER_LIST_FIELDS.treasurer);
        expect(coach).toEqual(MEMBER_LIST_FIELDS.coach);
        for (const banned of NEVER_FOR_COACH) {
            expect(coach).not.toContain(banned);
            expect(treasurer).not.toContain(banned);
        }
        // not even the president's LIST carries an OIB: it is on the member's page
        expect(list).not.toMatch(/`OibEnc`/);
        expect(list).toMatch(/FROM `ClubMembers` m\s+WHERE mywide = 1 AND m\.`ClubID` = _ClubID AND m\.`LeftDate` IS NULL\s+HAVING mywide = 1;/);
        expect(list).toMatch(/IF mywide = 0 THEN\s+SET mymissing = '', myclaim = '';/);
    });

    it('a coach and a team manager reach ONLY members now in their own groups; former members are the board\'s', () => {
        const mine = /INNER JOIN `GroupCoaches` gc ON gc\.`GroupID` = mg\.`GroupID`\s+INNER JOIN `ClubRoles` r ON r\.`ClubRoleID` = gc\.`ClubRoleID`\s+WHERE mg\.`MemberID` = (m\.`MemberID`|_MemberID) AND mg\.`ToDate` IS NULL\s+AND r\.`UserID` = _UserID AND r\.`ClubID` = (_ClubID|myclub) AND r\.`Active` = 1/;
        expect(list).toMatch(mine);
        expect(get).toMatch(mine);
        expect(get).toMatch(/IF myboard = 0 AND NOT EXISTS \(SELECT 1 FROM `MemberGroups` mg[\s\S]*?THEN\s+SELECT 117501 AS exit_code/);
        expect(list).toMatch(/IF myboard = 0 THEN\s+SET mywhich = 'active';/);
        expect(list).toMatch(/IF mygroup > 0 AND NOT EXISTS \([\s\S]*?THEN\s+SELECT 117505 AS exit_code/);       // another coach's roster
        expect(exitCodeStatus(117501)).toBe(HttpStatus.FORBIDDEN);
    });

    it('contacts: the treasurer the payers only; the log of the statutory fields only who keeps the list', () => {
        const contacts = setColumns(get, 'contacts');
        expect(contacts).toHaveLength(3);
        expect(get).toMatch(/ELSEIF mytreas = 1 THEN[\s\S]*?FROM `MemberContacts` k WHERE k\.`MemberID` = _MemberID AND k\.`IsPayer` = 1/);
        expect(contacts[2]).toEqual(['ContactID', 'Name', 'Relation', 'Email', 'Phone']);      // a coach: how to reach a parent
        expect(setColumns(get, 'changes')).toHaveLength(1);
        expect(get.indexOf("SELECT 'changes' AS _set")).toBeLessThan(get.indexOf('ELSEIF mytreas = 1 THEN'));
    });

    it('the OIB leaves the database in four places only: the president\'s / secretary\'s member page, the statutory list, (task 10) their list of the guardians\' corrections and (task 11) one sign-up request', () => {
        // a result set that carries the ciphertext (ClubMemberSave only reads the old one INTO a local, for the log)
        const givers = procFiles().filter((p) => /SELECT '\w+' AS _set[^;]*`OibEnc`/.test(p.sql)).map((p) => p.name).sort();
        // task 26: and the club's export (ClubExportData), built for a PRESIDENT only -- it asks ClubAccessGet for the requester again
        expect(givers).toEqual(['ClubExportData', 'ClubMemberGet', 'ClubMemberRequestsList', 'ClubMembersRegisterGet', 'ClubSignupRequestGet']);
        expect(strip(proc('ClubExit', 'ClubExportData'))).toMatch(/IF mypres = 0 THEN\s+SELECT 118008 AS exit_code/);
        expect(strip(proc('Claims', 'ClubMemberRequestsList'))).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
        expect(strip(proc('Signup', 'ClubSignupRequestGet'))).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
        expect(setColumns(strip(proc('Members', 'ClubMemberGet')), 'member').filter((cols) => cols.includes('OibEnc'))).toHaveLength(1);
        const reg = strip(proc('Members', 'ClubMembersRegisterGet'));
        expect(reg).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
    });

    it('members are written by the president and the secretary, and every writer asks the status guard', () => {
        const writers = procFiles().filter((p) => ['Members', 'Structure'].includes(p.dir)
            && /\b(INSERT INTO|UPDATE|DELETE FROM|DELETE \w+ FROM) `/.test(p.sql));
        expect(writers.map((p) => p.name).sort()).toEqual(['ClubGroupCoachesSet', 'ClubGroupSave', 'ClubMemberGroupsSet', 'ClubMemberLeftSet', 'ClubMemberSave',
            'ClubSeasonNew', 'ClubSeasonSave', 'MemberNumberNext']);
        for (const p of writers.filter((w) => w.name !== 'MemberNumberNext')) {
            expect(p.sql).toMatch(/CALL `ClubAccessGet`\(/);
            expect(p.sql).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
            expect(p.sql).toMatch(/CALL `ClubWriteCheck`\(/);
        }
        // a member's club comes from the member's row
        for (const name of ['ClubMemberGet', 'ClubMemberGroupsSet', 'ClubMemberLeftSet']) {
            expect(strip(proc('Members', name))).toMatch(/SELECT m\.`ClubID`[^;]*INTO myclub[^;]*FROM `ClubMembers` m WHERE m\.`MemberID` = _MemberID LIMIT 1;/);
        }
    });
});

describe('the parents\' and the members\' side goes through MemberAccessCheck (PLAN §4.0)', () => {
    const check = strip(proc('Members', 'MemberAccessCheck'));

    it('member -> person -> PersonAccessCheck; a record nobody claimed is nobody\'s', () => {
        expect(check).toMatch(/SELECT m\.`PersonID`, m\.`ClubID` INTO myperson, myclub FROM `ClubMembers` m WHERE m\.`MemberID` = _MemberID LIMIT 1;\s+IF myperson IS NULL THEN\s+LEAVE MyProc;/);
        expect(check).toMatch(/CALL `PersonAccessCheck`\(_UserID, myperson, _Level\);/);
        expect(check).not.toMatch(/ClubRoles/);       // a club role is not this check's business
    });

    it('every parent-side procedure calls it, and none of them hands out an OIB or a contact of another adult', () => {
        for (const name of ['MemberMineGet', 'ClubMembersForMembers']) {
            const p = strip(proc('Members', name));
            expect(p).toMatch(/CALL `MemberAccessCheck`\(_UserID, (_MemberID|mymember), mylevel, myclub\);/);
            expect(p).not.toMatch(/`OibEnc`|`LeftReason`|m\.`Note`/);
        }
        // task 10: the one contact row a parent gets is THEIR OWN (never another adult's)
        expect(strip(proc('Members', 'ClubMembersForMembers'))).not.toMatch(/`MemberContacts`/);
        const contactReads = strip(proc('Members', 'MemberMineGet')).match(/FROM `MemberContacts` k WHERE [^;]*;/g) ?? [];
        expect(contactReads).toHaveLength(1);
        expect(contactReads[0]).toMatch(/k\.`MemberID` = _MemberID AND k\.`UserID` = _UserID/);
        const mine = strip(proc('Members', 'MembersMine'));
        expect(mine).not.toMatch(/`OibEnc`|`MemberContacts`|`Address`/);
        // the same rule for a list: my own person, or an ACTIVE guardian link
        expect(mine).toMatch(/FROM `Persons` p WHERE p\.`UserID` = _UserID/);
        expect(mine).toMatch(/FROM `Guardians` g\s+WHERE g\.`AdultUserID` = _UserID AND g\.`EndedAt` IS NULL/);
        // a helper (pratnja) gets the name, the club and the groups: PLAN §2.1
        const [helper, full] = setColumns(strip(proc('Members', 'MemberMineGet')), 'member');
        expect(helper).toEqual(['MemberID', 'ClubID', 'ClubName', 'Name', 'Surname', 'Level', 'HasLeft', 'IsPayer']);
        expect(full).toContain('BirthDate');
        expect(full).toContain('HasOib');
        expect(full).not.toContain('OibEnc');
    });

    it('the members list for members: a member of full age, for themself, only by the club\'s switch (default off)', () => {
        const p = strip(proc('Members', 'ClubMembersForMembers'));
        expect(p).toMatch(/IF mylevel <> 'own' OR myclub <> _ClubID/);                                  // a guardian of a minor member does not get it
        expect(p).toMatch(/IF mybirth IS NULL OR TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) < 18 THEN\s+SELECT 117513 AS exit_code/);
        expect(setColumns(p, 'members')).toEqual([['Name', 'Surname', 'Category']]);                     // names and categories, nothing else
        expect(p).toMatch(/WHERE myopen = 1 AND m\.`ClubID` = _ClubID AND m\.`LeftDate` IS NULL\s+AND m\.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF\(YEAR, m\.`BirthDate`, CURDATE\(\)\) >= 18/);
        expect(table('201_Clubs.sql')).toMatch(/`MembersSeeList`\s+tinyint\(1\) UNSIGNED NOT NULL DEFAULT '0'/);
        expect(isOfFullAge('2008-11-12', new Date(2026, 10, 12))).toBe(true);
        expect(isOfFullAge('2008-11-13', new Date(2026, 10, 12))).toBe(false);
        expect(isOfFullAge(null)).toBe(false);
        expect(exitCodeStatus(117513)).toBe(HttpStatus.FORBIDDEN);
    });

    it('a person a club\'s record points at is kept when its last guardian goes: the record is "not claimed" again', () => {
        const p = strip(proc('Persons', 'PersonEraseIfOrphan'));
        expect(p).toMatch(/IF EXISTS \(SELECT 1 FROM `ClubMembers` m WHERE m\.`PersonID` = _PersonID\) THEN[\s\S]*?LEAVE MyProc;\s+END IF;\s+DELETE FROM `Persons` WHERE `PersonID` = _PersonID;/);
        expect(table('215_ClubMembers.sql')).toMatch(/FOREIGN KEY \(`PersonID`\) REFERENCES `Persons` \(`PersonID`\) ON DELETE SET NULL/);
    });
});

describe('every change of a statutory field is logged (PLAN §6 MemberChange)', () => {
    it('the six fields of čl. 12 (the name is two columns), old and new, who and when', () => {
        expect(STATUTORY_FIELDS).toEqual(['Name', 'Surname', 'Oib', 'BirthDate', 'JoinedDate', 'Category', 'LeftDate']);
        const save = strip(proc('Members', 'ClubMemberSave'));
        for (const f of ['Name', 'Surname', 'BirthDate', 'JoinedDate', 'Category', 'Oib']) expect(save).toMatch(new RegExp(`SELECT '${f}'`));
        expect(save).toMatch(/INSERT INTO `MemberChanges` \(`MemberID`, `ClubID`, `Field`, `OldValue`, `NewValue`, `ByUserID`, `ByName`\)/);
        expect(strip(proc('Members', 'ClubMemberLeftSet'))).toMatch(/VALUES \(_MemberID, myclub, 'LeftDate',/);
        // only a real change makes a row; the OIB's values in the log are ciphertext
        expect(save).toMatch(/WHERE NOT \(myoldbirth <=> _BirthDate\)/);
        expect(save).toMatch(/SELECT 'Oib', myoldenc, _OibEnc FROM DUAL WHERE _OibMode = 1 AND NOT \(myoldhash <=> _OibHash\)/);
        // append-only
        expect(procFiles().filter((p) => /UPDATE `MemberChanges`/.test(p.sql)).map((p) => p.name)).toEqual(['AdminUserErase']);
    });
});

describe('"Nova sezona": the groups copied by their key, members moved by age on request, a preview first (PLAN §4.1 step 1)', () => {
    const p = strip(proc('Structure', 'ClubSeasonNew'));
    const groups: SeasonGroup[] = [
        { GroupID: 1, SectionID: 1, BornFrom: '2017-01-01', BornTo: '2018-12-31' },      // U9
        { GroupID: 2, SectionID: 1, BornFrom: '2015-01-01', BornTo: '2016-12-31' },      // U11
        { GroupID: 3, SectionID: 1, BornFrom: '2013-01-01', BornTo: '2014-12-31' },      // U13
        { GroupID: 4, SectionID: 1, BornFrom: null, BornTo: null },                      // seniori: no limits
        { GroupID: 5, SectionID: 2, BornFrom: '2015-01-01', BornTo: '2016-12-31' },      // another sport
    ];

    it('the age limits move with the season, and a member goes to the group whose NEW limits hold the birth date', () => {
        expect(shiftYears('2015-01-01', 1)).toBe('2016-01-01');
        expect(shiftYears(null, 1)).toBeNull();
        expect(nextSeasonGroup(groups, 2, '2016-03-21', 1, true)).toBe(2);       // U11 becomes 2016-2017: stays
        expect(nextSeasonGroup(groups, 2, '2015-09-02', 1, true)).toBe(3);       // U13 becomes 2014-2015: up
        expect(nextSeasonGroup(groups, 1, '2017-11-30', 1, true)).toBe(2);       // U9 -> U11
        expect(nextSeasonGroup(groups, 3, '2013-02-02', 1, true)).toBe(3);       // too old for every group: stays, "noAgeGroup"
        expect(nextSeasonGroup(groups, 2, null, 1, true)).toBe(2);               // no birth date: stays, "noBirthDate"
        expect(nextSeasonGroup(groups, 4, '2001-01-01', 1, true)).toBe(4);       // a group with no limits is not moved
        expect(nextSeasonGroup(groups, 5, '2015-09-02', 1, true)).toBe(5);       // never into another sport's group
        expect(nextSeasonGroup(groups, 2, '2015-09-02', 1, false)).toBe(2);      // without "by age" everybody stays
    });

    it('the proc does the same: by GroupKey, shifted limits, the same sport, the own group first', () => {
        expect(p).toMatch(/g\.`BornFrom` \+ INTERVAL myyears YEAR, g\.`BornTo` \+ INTERVAL myyears YEAR/);
        expect(p).toMatch(/SET myyears = GREATEST\(YEAR\(_StartDate\) - YEAR\(mycurstart\), 0\);/);
        expect(p).toMatch(/FROM `ClubGroups` g WHERE g\.`ClubID` = _ClubID AND g\.`SeasonID` = mycur AND g\.`Active` = 1;/);
        expect(p).toMatch(/SELECT _ClubID, mynew, t\.`SectionID`, t\.`GroupKey`, t\.`Name`, t\.`BornFrom`, t\.`BornTo`, t\.`PlaceID`, t\.`TakesNewMembers`, 1/);
        expect(p).toMatch(/WHERE t\.`SectionID` = g\.`SectionID` AND \(t\.`BornFrom` IS NOT NULL OR t\.`BornTo` IS NOT NULL\)/);
        expect(p).toMatch(/ORDER BY \(t\.`OldGroupID` = v\.`OldGroupID`\) DESC, t\.`BornFrom` DESC, t\.`OldGroupID` LIMIT 1\), v\.`OldGroupID`\)/);
        expect(p).toMatch(/WHERE m\.`BirthDate` IS NOT NULL AND \(g\.`BornFrom` IS NOT NULL OR g\.`BornTo` IS NOT NULL\);/);
        expect(table('206_ClubGroups.sql')).toMatch(/KEY `IX_ClubGroups_Key` \(`GroupKey`\)/);
        expect(strip(proc('Structure', 'ClubGroupSave'))).toMatch(/UPDATE `ClubGroups` SET `GroupKey` = myid WHERE `GroupID` = myid;/);
    });

    it('a preview writes nothing; applying keeps the history and makes the new season the current one', () => {
        // every write to a real table sits inside IF myapply = 1 ... END IF
        const before = p.slice(0, p.indexOf('IF myapply = 1 THEN'));
        const after = p.slice(p.indexOf("SELECT 'season' AS _set"));
        for (const part of [before, after]) expect(part).not.toMatch(/(INSERT INTO|UPDATE|DELETE FROM) `(?!Log4Procedures)/);       // (the error handler's log line aside)
        expect(p).toMatch(/IF myapply = 1 THEN\s+START TRANSACTION;[\s\S]*?FOR UPDATE;/);                 // two people cannot both copy it
        expect(p).toMatch(/UPDATE `Seasons` SET `IsCurrent` = IF\(`SeasonID` = mynew, 1, 0\) WHERE `ClubID` = _ClubID;/);
        expect(p).toMatch(/SET mg\.`ToDate` = GREATEST\(CURDATE\(\), mg\.`FromDate`\)\s+WHERE mg\.`ToDate` IS NULL;/);
        expect(p).toMatch(/INSERT INTO `MemberGroups` \(`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`\)\s+SELECT DISTINCT v\.`MemberID`, t\.`NewGroupID`, CURDATE\(\), _UserID/);
        expect(p).toMatch(/INSERT IGNORE INTO `GroupCoaches` \(`ClubRoleID`, `GroupID`, `Kind`\)\s+SELECT gc\.`ClubRoleID`, t\.`NewGroupID`, gc\.`Kind`/);
        // a former member is not carried over
        expect(p).toMatch(/INNER JOIN `ClubMembers` m ON m\.`MemberID` = mg\.`MemberID` AND m\.`LeftDate` IS NULL\s+WHERE mg\.`ToDate` IS NULL;/);
        const c = readFileSync(join(__dirname, 'structure.controller.ts'), 'utf8');
        expect(c).toMatch(/@Post\('\/:ClubID\/seasons\/new\/preview'\)\s+@HttpCode\(200\)[\s\S]*?this\.members\.seasonNew\(requestID, uid\(res\), param\.ClubID, body, 0\)/);
        expect(codes(plainToInstance(NewSeasonDto, { Name: '2027/28', StartDate: '2027-08-01', EndDate: '2028-07-31', MoveByAge: true }))).toEqual([]);
        expect(codes(plainToInstance(NewSeasonDto, { Name: '', StartDate: '1.8.2027', EndDate: '2028-07-31' }))).toContain('42081');
    });

    it('one current season; moving a member between groups keeps the history', () => {
        const s = strip(proc('Structure', 'ClubSeasonSave'));
        expect(s).toMatch(/UPDATE `Seasons` SET `IsCurrent` = IF\(`SeasonID` = myid, 1, 0\) WHERE `ClubID` = _ClubID;/);
        const g = strip(proc('Members', 'ClubMemberGroupsSet'));
        expect(g).toMatch(/UPDATE `MemberGroups` mg SET mg\.`ToDate` = GREATEST\(CURDATE\(\), mg\.`FromDate`\)\s+WHERE mg\.`MemberID` = _MemberID AND mg\.`ToDate` IS NULL/);
        expect(g).not.toMatch(/DELETE/);
        expect(g).toMatch(/IF myleft IS NOT NULL THEN\s+SELECT 117511 AS exit_code/);
        expect(codes(plainToInstance(SeasonDto, { Name: '2026/27', StartDate: '2026-08-01', EndDate: '2027-07-31' }))).toEqual([]);
        expect(codes(plainToInstance(GroupDto, { Name: 'U11', SectionID: 3, BornFrom: '2015-01-01', BornTo: '', PlaceID: 0 }))).toEqual([]);
        expect(codes(plainToInstance(GroupDto, { Name: 'U11' }))).toContain('42082');
        expect(codes(plainToInstance(GroupCoachesDto, { Coaches: [{ ClubRoleID: 4, Kind: 'assistant' }] }))).toEqual([]);
        expect(codes(plainToInstance(GroupCoachesDto, { Coaches: [{ ClubRoleID: 4, Kind: 'boss' }] }))).toContain('42083');
    });
});

describe('the statutory members list for a day (Zakon o udrugama čl. 12; PLAN §4.2)', () => {
    const reg = strip(proc('Members', 'ClubMembersRegisterGet'));
    const input: RegisterInput = {
        club: { LegalName: 'Nogometni klub Čakovec Šđžć', Oib: '58204193762', Address: 'Športska 1', PostalCode: '40000', City: 'Čakovec' },
        rows: [
            { Name: 'Željko', Surname: 'Đurđević', Oib: '12345678903', BirthDate: '2015-09-02', JoinedDate: '2023-09-01', Category: 'active', LeftDate: null },
            { Name: 'Ćiril', Surname: 'Šimić', Oib: '', BirthDate: null, JoinedDate: null, Category: 'supporting', LeftDate: '2026-10-15' },
        ],
        onDate: '2026-11-12', withFormer: true, printedOn: '2026-11-12',
    };

    it('who is on the list on a day: joined by it, not left by it; with former members also who had left', () => {
        const m = { JoinedDate: '2024-09-01', LeftDate: '2026-10-15' };
        expect(onRegister(m, '2024-08-31', false)).toBe(false);          // joined later: not on a past day's list
        expect(onRegister(m, '2024-09-01', false)).toBe(true);
        expect(onRegister(m, '2026-10-14', false)).toBe(true);           // had not left yet
        expect(onRegister(m, '2026-10-15', false)).toBe(false);
        expect(onRegister(m, '2026-10-15', true)).toBe(true);            // with former members
        expect(onRegister(m, '2024-08-31', true)).toBe(false);           // "former" never brings in who had not joined
        expect(onRegister({ JoinedDate: null, LeftDate: null }, '2020-01-01', false)).toBe(true);     // no joining date: listed (missing data blocks nothing)
        expect(leftDateOn(m, '2026-10-14')).toBeNull();                  // an end date after the day is not shown
        expect(leftDateOn(m, '2026-11-01')).toBe('2026-10-15');
    });

    it('the proc applies the same rule, for the president and the secretary, as an Uprava feature, never for a day to come', () => {
        expect(reg).toMatch(/AND \(m\.`JoinedDate` IS NULL OR m\.`JoinedDate` <= myday\)\s+AND \(myformer = 1 OR m\.`LeftDate` IS NULL OR m\.`LeftDate` > myday\)/);
        expect(reg).toMatch(/IF\(m\.`LeftDate` IS NOT NULL AND m\.`LeftDate` <= myday, m\.`LeftDate`, NULL\) AS `LeftDate`/);
        expect(reg).toMatch(/CALL `ClubPlanCheck`\(_ClubID, 2, mycode\);/);                             // -> ClubEffectivePlanGet (free now)
        expect(strip(proc('Clubs', 'ClubPlanCheck'))).toMatch(/CALL `ClubEffectivePlanGet`\(_ClubID, myplan\);/);
        expect(reg).toMatch(/IF myday > CURDATE\(\) OR myday < '1900-01-01' THEN\s+SELECT 117515 AS exit_code/);
    });

    it('EXACTLY the čl. 12 fields: name, OIB, date of birth, joining date, category, end date', () => {
        expect(REGISTER_FIELDS).toEqual(['name', 'oib', 'birthDate', 'joinedDate', 'category', 'leftDate']);
        expect(setColumns(reg, 'register')).toEqual([['Name', 'Surname', 'OibEnc', 'BirthDate', 'JoinedDate', 'Category', 'LeftDate']]);
        expect(REGISTER_HEADERS).toEqual(['R. br.', 'Ime i prezime', 'OIB', 'Datum rođenja', 'Datum pristupanja', 'Kategorija članstva', 'Datum prestanka članstva']);
        expect(registerCells(input.rows[0], 1)).toEqual(['1', 'Đurđević Željko', '12345678903', '02.09.2015.', '01.09.2023.', 'redovni', '']);
        expect(registerCells(input.rows[1], 2)).toEqual(['2', 'Šimić Ćiril', '', '', '', 'podupirući', '15.10.2026.']);       // missing data: an empty cell
        expect(registerSubtitle(input)).toBe('Stanje na dan 12.11.2026. (s bivšim članovima)');
        expect(MEMBER_CATEGORIES.map((c) => categoryLabel(c, 'hr'))).toEqual(['redovni', 'podupirući', 'počasni', 'član tijela']);
    });

    it('the PDF and the Excel are drawn with Croatian letters, the PDF on numbered pages', async () => {
        const pdf = await registerPdf(new PdfService(), input);
        expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
        expect(pdf.toString('latin1')).toMatch(/NotoSans/);              // the embedded font that has č ć đ š ž
        const pages = (b: Buffer): number => (b.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
        expect(pages(pdf)).toBe(1);
        const many = await registerPdf(new PdfService(), { ...input, rows: Array.from({ length: 95 }, (_, k) => ({ ...input.rows[0], Name: `Član ${String(k)}` })) });
        expect(pages(many)).toBe(3);                                      // 38 rows a page, the header on each
        const xlsx = await registerXlsx(input);
        expect(xlsx.subarray(0, 2).toString('latin1')).toBe('PK');
        expect(attachmentHeader('Popis-članova.pdf')).toBe('attachment; filename="Popis-clanova.pdf"; filename*=UTF-8\'\'Popis-%C4%8Dlanova.pdf');
    });

    it('every export is audited, a refusal too; nothing about a person goes into the audit row', () => {
        const c = readFileSync(join(__dirname, 'members.controller.ts'), 'utf8');
        expect(c).toMatch(/const out = await this\.audit\.runAudited\(requestID,\s+\{ actorUserID: actor, action: 'members\.list-export', targetType: 'club', targetID: param\.ClubID \},/);
        // the proc is called INSIDE the audited action, so its refusal is a row too
        expect(c).toMatch(/async \(\) => \{\s+const d = \(await this\.members\.register\(/);
        expect(c).toMatch(/details: \{ format: query\.Format, onDate: r\.onDate, withFormer: former, rows: r\.rows \}/);
        expect(codes(plainToInstance(MembersExportQuery, { Format: 'pdf', Date: '2026-01-31', Former: '1' }))).toEqual([]);
        expect(codes(plainToInstance(MembersExportQuery, { Format: 'csv' }))).toContain('42085');
        expect(codes(plainToInstance(MembersExportQuery, { Format: 'xlsx', Date: '31.1.2026' }))).toContain('42085');
    });

    it('a cell that would be read as a formula is escaped (PLAN §5.12)', () => {
        for (const bad of ['=1+1', '+385', '-5', '@SUM(A1)']) expect(safeCell(bad)).toBe(`'${bad}`);
        expect(safeCell('Horvat')).toBe('Horvat');
        expect(hrDate('2016-03-21')).toBe('21.03.2016.');
        expect(hrDate(null)).toBe('');
        expect(dayOf('2016-03-21')).toBe('2016-03-21');
        expect(dayOf(new Date(2016, 2, 21))).toBe('2016-03-21');
    });
});

describe('what is missing is shown and blocks nothing; the DTOs; the onboarding checklist', () => {
    it('a member with only a name is saved; the filters name what can be missing', () => {
        const save = strip(proc('Members', 'ClubMemberSave'));
        expect(save).toMatch(/IF myname = ''/);
        expect(save).not.toMatch(/_OibHash IS NULL THEN\s+SELECT/);
        expect(codes(plainToInstance(MembersQuery, { Search: 'hor', GroupID: '3', Category: 'active', Status: 'all', Missing: 'oib' }))).toEqual([]);
        expect(codes(plainToInstance(MembersQuery, { Missing: 'shoeSize' }))).toContain('42084');
        expect(codes(plainToInstance(MemberDto, { ...good, BirthDate: '21.3.2016' }))).toContain('42074');
        expect(codes(plainToInstance(MemberDto, { ...good, BirthDate: '' }))).toEqual([]);
        expect(codes(plainToInstance(MemberDto, { ...good, Category: 'vip' }))).toContain('42076');
        expect(codes(plainToInstance(MemberDto, { ...good, Contacts: [{ Name: 'Ana Horvat', Relation: 'mother', Email: 'ana@example.com', Phone: '+385 91 234 5678', IsPayer: true }] }))).toEqual([]);
        expect(codes(plainToInstance(MemberDto, { ...good, Contacts: [{ Name: '', Relation: 'aunt' }] }))).toContain('42078');
        expect(codes(plainToInstance(MemberLeftDto, { LeftDate: '2026-10-15', Reason: 'Preselili su se.' }))).toEqual([]);
        expect(codes(plainToInstance(MemberLeftDto, { LeftDate: null }))).toEqual([]);                  // back in the club
        expect(CONTACT_RELATIONS).toContain('self');
        expect(table('218_MemberContacts.sql')).toMatch(/enum\('mother','father','legal_guardian','grandmother','grandfather','other','self'\)/);
        expect(table('215_ClubMembers.sql')).toMatch(/enum\('active','supporting','honorary','executive'\)/);
    });

    it('the checklist\'s structure and members lines are built: they block until a season with a group and a member exist', () => {
        for (const key of ['structure', 'members']) expect(CHECKLIST_LINES.find((l) => l.key === key)).toEqual({ key, required: true, task: 0 });
        const state = strip(proc('Clubs', 'ClubChecklistState'));
        expect(state).toMatch(/FROM `ClubMembers` m WHERE m\.`ClubID` = _ClubID AND m\.`LeftDate` IS NULL/);
        expect(state).toMatch(/WHERE g\.`ClubID` = _ClubID AND g\.`Active` = 1 AND s\.`IsCurrent` = 1/);
    });

    it('version 3 came by a transform that is folded back into tables/ (task 09 made it 4: import.spec.ts)', () => {
        expect(Number(readFileSync(join(API, 'mysql/currentDBversion.txt'), 'utf8').trim())).toBeGreaterThanOrEqual(3);
        const t = readFileSync(join(API, 'mysql/transform/ver2_to_ver3.sql'), 'utf8');
        for (const name of ['ClubMembers', 'MemberCounters', 'MemberGroups', 'MemberContacts', 'MemberChanges']) expect(t).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS \`${name}\``));
        expect(t).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 3 FROM DUAL WHERE NOT EXISTS/);
        expect(table('206_ClubGroups.sql')).toMatch(/`PlaceID`\s+int\(11\) UNSIGNED NULL DEFAULT NULL/);
        expect(strip(table('206_ClubGroups.sql'))).not.toMatch(/`Place`\s+varchar/);
    });
});
