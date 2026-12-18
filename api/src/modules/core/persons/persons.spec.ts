import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { AddChildDto, GuardianInviteDto, GuardianLevelDto } from './dto';
import {
    ADULT_VISIBLE_FIELDS, GUARDIAN_RELATIONS, LEVEL_CAN, MAX_ADULTS_PER_CHILD, OWN_ACCOUNT_MIN_AGE, RELATIONS, ageOn, defaultLevel,
    hasRoomForAdult, levelLabel, mayChangeLevel, mayHaveOwnAccount, mayInvite, mayRemove, relationLabel,
} from './personRules';

const API = join(__dirname, '../../../..');
const proc = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const table = (name: string): string => readFileSync(join(API, 'mysql/tables', name), 'utf8');
/** The SQL without its comments: what actually runs. */
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const codes = (o: object): string[] => validateSync(o).flatMap((e) => Object.values(e.constraints ?? {}));

describe('guardian links: the levels (PLAN §2.1, §9 question 9)', () => {
    it('mother, father and legal guardian default to full (guardian); grandmother, grandfather and other to helper', () => {
        expect(RELATIONS).toEqual(['mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other']);
        expect(RELATIONS.filter((r) => defaultLevel(r) === 'full')).toEqual(['mother', 'father', 'legal_guardian']);
        expect(RELATIONS.filter((r) => defaultLevel(r) === 'helper')).toEqual(['grandmother', 'grandfather', 'other']);
        expect(GUARDIAN_RELATIONS).toEqual(['mother', 'father', 'legal_guardian']);
    });

    it('the proc picks the same default when the inviter gives no level', () => {
        expect(strip(proc('Guardians', 'GuardianInviteCreate')))
            .toMatch(/IF\(_Relation IN \('mother', 'father', 'legal_guardian'\), 'full', 'helper'\)/);
    });

    it('a helper sees the schedule, RSVP, attendance and announcements -- and nothing else', () => {
        expect(Object.entries(LEVEL_CAN.helper).filter(([, v]) => v).map(([k]) => k).sort()).toEqual(['announcements', 'attendance', 'rsvp', 'schedule']);
        expect(Object.values(LEVEL_CAN.full).every(Boolean)).toBe(true);
        for (const k of ['fees', 'consents', 'medical', 'chat', 'polls', 'invite'] as const) expect(LEVEL_CAN.helper[k]).toBe(false);
    });

    it('labels in hr and en', () => {
        expect(relationLabel('grandmother', 'hr')).toBe('baka');
        expect(relationLabel('legal_guardian', 'en')).toBe('legal guardian');
        expect(levelLabel('helper', 'hr')).toBe('pratnja');
        expect(levelLabel('full', 'en')).toBe('guardian');
    });
});

describe('guardian links: who removes whom, who invites, who changes a level', () => {
    it('anybody removes themself; a guardian removes a helper; a guardian cannot remove another guardian; a helper removes nobody else', () => {
        expect(mayRemove('full', 'full', true)).toBe('ok');
        expect(mayRemove('helper', 'helper', true)).toBe('ok');
        expect(mayRemove('full', 'helper', false)).toBe('ok');
        expect(mayRemove('full', 'full', false)).toBe('guardian');
        expect(mayRemove('helper', 'helper', false)).toBe('helper');
        expect(mayRemove('helper', 'full', false)).toBe('helper');
        expect(mayRemove('', 'helper', false)).toBe('not_yours');
        expect(mayRemove('own', 'helper', false)).toBe('not_yours');
    });

    it('GuardianRemove says the same, in the same order, with the access codes', () => {
        const c = strip(proc('Guardians', 'GuardianRemove'));
        expect(c).toMatch(/CALL `PersonAccessCheck`\(_UserID, mychild, mylevel\)/);
        expect(c).toMatch(/IF mylevel NOT IN \('full', 'helper'\) THEN\s+SELECT 117305 AS exit_code/);
        expect(c).toMatch(/IF myadult <> _UserID THEN\s+IF mylevel <> 'full' THEN\s+SELECT 117302 AS exit_code; LEAVE MyProc;\s+END IF;\s+IF mytargetlevel = 'full' THEN\s+SELECT 117304 AS exit_code/);
        // the link ends in ONE place, which also decides whether the child is erased
        expect(c).toMatch(/CALL `GuardianEnd`\(_GuardianID, _UserID, myerased, myphoto\)/);
        expect(c).not.toMatch(/DELETE FROM `Guardians`|UPDATE `Guardians`/);
    });

    it('our admin can remove a guardian (Role 0 only), through the same GuardianEnd', () => {
        const c = strip(proc('Guardians', 'AdminGuardianRemove'));
        expect(c).toMatch(/mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203 AS exit_code/);
        expect(c).toMatch(/CALL `GuardianEnd`\(/);
        expect(c).not.toMatch(/117304/);
    });

    it('only a guardian invites: a helper cannot', () => {
        expect(mayInvite('full')).toBe(true);
        for (const l of ['helper', 'own', ''] as const) expect(mayInvite(l)).toBe(false);
        const c = strip(proc('Guardians', 'GuardianInviteCreate'));
        // every named child must be the caller's (117301), and as a GUARDIAN (117302)
        expect(c).toMatch(/IF myok \+ myhelper < mycount THEN\s+SELECT 117301 AS exit_code/);
        expect(c).toMatch(/IF myhelper > 0 THEN\s+SELECT 117302 AS exit_code/);
        expect(c).toMatch(/g\.`AdultUserID` = _UserID AND g\.`EndedAt` IS NULL/);
    });

    it('a guardian changes a helper\'s level; never a guardian\'s, never their own', () => {
        expect(mayChangeLevel('full', 'helper', false)).toBe('ok');
        expect(mayChangeLevel('full', 'full', false)).toBe('guardian');
        expect(mayChangeLevel('full', 'full', true)).toBe('guardian');
        expect(mayChangeLevel('helper', 'helper', false)).toBe('helper');
        expect(mayChangeLevel('', 'helper', false)).toBe('not_yours');
        const c = strip(proc('Guardians', 'GuardianLevelSet'));
        expect(c).toMatch(/IF mylevel <> 'full' THEN\s+SELECT 117302 AS exit_code/);
        expect(c).toMatch(/IF mytargetlevel = 'full' OR myadult = _UserID THEN\s+SELECT 117313 AS exit_code/);
    });

    it('the access refusals are 403s', () => {
        for (const code of [117301, 117302, 117304, 117305]) expect(FORBIDDEN_EXIT_CODES.has(code)).toBe(true);
    });
});

describe('guardian links: one row per pair, at most 6 per child, made in one place', () => {
    it('the limit is 6 active adults', () => {
        expect(MAX_ADULTS_PER_CHILD).toBe(6);
        expect(hasRoomForAdult(5)).toBe(true);
        expect(hasRoomForAdult(6)).toBe(false);
    });

    it('GuardianAttach is the one place a link is made: the pair is unique, an ended link is re-opened, the 7th is refused', () => {
        expect(table('121_Guardians.sql')).toMatch(/UNIQUE KEY `UK_Guardians_Pair` \(`ChildPersonID`, `AdultUserID`\)/);
        const c = strip(proc('Guardians', 'GuardianAttach'));
        expect(c).toMatch(/SELECT COUNT\(\*\) FROM `Guardians` g WHERE g\.`ChildPersonID` = _ChildPersonID AND g\.`EndedAt` IS NULL\) >= 6 THEN\s+SET _Code = 117303/);
        expect(c).toMatch(/IF myexisting > 0 AND myended IS NULL THEN\s+SET _GuardianID = myexisting, _Code = 117306/);
        expect(c).toMatch(/`EndedAt` = NULL/);
        // nobody else inserts a Guardians row
        const writers = ['Persons', 'Guardians', 'Invites', 'Clubs', 'Users'].flatMap((dir) =>
            readdirSync(join(API, 'mysql/proc', dir)).filter((f) => /INSERT INTO `Guardians`/.test(strip(readFileSync(join(API, 'mysql/proc', dir, f), 'utf8')))));
        expect(writers).toEqual(['GuardianAttach.sql']);
    });

    it('whoever adds a child is its first guardian (full), and only a guardian\'s relation adds one', () => {
        const c = strip(proc('Persons', 'PersonChildAdd'));
        expect(c).toMatch(/IFNULL\(_Relation, ''\) NOT IN \('mother', 'father', 'legal_guardian'\) THEN\s+SELECT 117311/);
        expect(c).toMatch(/CALL `GuardianAttach`\(myperson, _UserID, _Relation, 'full', _UserID, myguardian, mycode\)/);
        expect(codes(plainToInstance(AddChildDto, { Name: 'Luka', BirthDate: '2016-03-21', Relation: 'grandmother' }))).toContain('42058');
        expect(codes(plainToInstance(AddChildDto, { Name: 'Luka', BirthDate: '2016-03-21', Relation: 'mother' }))).toEqual([]);
        expect(codes(plainToInstance(AddChildDto, { Name: 'Luka', BirthDate: '21.3.2016.', Relation: 'mother' }))).toContain('42056');
    });

    it('when the last guardian goes, the helpers\' links end too and a child nothing else points at is erased', () => {
        const end = strip(proc('Guardians', 'GuardianEnd'));
        expect(end).toMatch(/UPDATE `Guardians` SET `EndedAt` = NOW\(\)[\s\S]*?CALL `PersonEraseIfOrphan`\(mychild, _Erased, _PhotoKey\)/);
        const orphan = strip(proc('Persons', 'PersonEraseIfOrphan'));
        // never a person with an account; never a child that still has a guardian
        expect(orphan).toMatch(/IF myfound = 0 OR myuser IS NOT NULL THEN/);
        expect(orphan).toMatch(/g\.`EndedAt` IS NULL AND g\.`Level` = 'full'\) THEN\s+SET _PhotoKey = NULL;\s+LEAVE MyProc/);
        expect(orphan).toMatch(/DELETE FROM `Persons` WHERE `PersonID` = _PersonID/);
        // the erase proc ends links through the same place
        expect(strip(proc('Users', 'AdminUserErase'))).toMatch(/CALL `GuardianEnd`\(myguardian, _ActorUserID, myerased, myphoto\)/);
    });
});

describe('what one adult sees of another: the name and the relation, never a contact or the other children', () => {
    it('PersonGet\'s adults set carries exactly the allowed columns', () => {
        const c = strip(proc('Persons', 'PersonGet'));
        const m = /SELECT 'adults' AS _set,([\s\S]*?)FROM `Guardians` g/.exec(c);
        expect(m).not.toBeNull();
        // an expression in brackets is one column (its alias names it)
        const cols = (m as RegExpExecArray)[1].replace(/\([^()]*\)/g, 'x').split(',').map((s) => s.trim()).filter(Boolean)
            .map((s) => (/AS `(\w+)`$/.exec(s)?.[1]) ?? s.replace(/^\w+\.`(\w+)`$/, '$1'));
        expect(cols.sort()).toEqual([...ADULT_VISIBLE_FIELDS].sort());
        const block = (m as RegExpExecArray)[1];
        for (const secret of ['Email', 'Phone', 'AdultUserID` AS', 'UserID` AS', 'ProfilePicture']) expect(block).not.toContain(secret);
    });

    it('it lists the adults of THAT child only, after the one access check; a stranger gets "not found"', () => {
        const c = strip(proc('Persons', 'PersonGet'));
        expect(c).toMatch(/CALL `PersonAccessCheck`\(_UserID, _PersonID, mylevel\);\s+IF mylevel = '' THEN\s+SELECT 117301 AS exit_code/);
        expect(c).toMatch(/WHERE g\.`ChildPersonID` = _PersonID AND g\.`EndedAt` IS NULL/);
        // pending invitations (with an address) only for a guardian, and the address only to whoever sent it
        expect(c).toMatch(/WHERE mylevel = 'full' AND gc\.`ChildPersonID` = _PersonID/);
        expect(c).toMatch(/IF\(gi\.`InvitedByUserID` = _UserID, gi\.`Email`, NULL\) AS `Email`/);
    });

    it('my children are the ones I am tied to, nobody else\'s', () => {
        expect(strip(proc('Persons', 'PersonsMine'))).toMatch(/WHERE g\.`AdultUserID` = _UserID AND g\.`EndedAt` IS NULL/);
    });

    it('PersonAccessCheck is the one rule: own, else the active link\'s level, else nothing', () => {
        const c = strip(proc('Persons', 'PersonAccessCheck'));
        expect(c).toMatch(/p\.`PersonID` = _PersonID AND p\.`UserID` = _UserID\) THEN\s+SET _Level = 'own'/);
        expect(c).toMatch(/g\.`ChildPersonID` = _PersonID AND g\.`AdultUserID` = _UserID AND g\.`EndedAt` IS NULL/);
        // every proc that takes a PersonID or a GuardianID from a request asks it
        for (const [dir, name] of [['Persons', 'PersonGet'], ['Persons', 'PersonUpdate'], ['Guardians', 'GuardianRemove'], ['Guardians', 'GuardianLevelSet']] as const) {
            expect(strip(proc(dir, name))).toMatch(/CALL `PersonAccessCheck`\(/);
        }
    });
});

describe('a child\'s own account only from 16 (PLAN §3.2 step 5)', () => {
    it('the age is counted in full years, from the day of birth on', () => {
        expect(OWN_ACCOUNT_MIN_AGE).toBe(16);
        expect(ageOn('2010-11-12', '2026-11-11')).toBe(15);
        expect(ageOn('2010-11-11', '2026-11-11')).toBe(16);
        expect(mayHaveOwnAccount('2010-11-12', '2026-11-11')).toBe(false);
        expect(mayHaveOwnAccount('2010-11-11', '2026-11-11')).toBe(true);
        expect(mayHaveOwnAccount('2016-03-21', '2026-11-11')).toBe(false);
        // no birth date = not proven = no
        expect(mayHaveOwnAccount(null, '2026-11-11')).toBe(false);
        expect(mayHaveOwnAccount('', '2026-11-11')).toBe(false);
    });

    it('the API refuses under 16 when the invitation is made AND when it is taken', () => {
        const under16 = /p\.`BirthDate` IS NULL OR TIMESTAMPDIFF\(YEAR, p\.`BirthDate`, CURDATE\(\)\) < 16\) THEN\s+SELECT 117307 AS exit_code/;
        expect(strip(proc('Guardians', 'GuardianInviteCreate'))).toMatch(under16);
        expect(strip(proc('Guardians', 'GuardianInviteAttach')))
            .toMatch(/IF mybirth IS NULL OR TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) < 16 THEN\s+SET _Code = 117307/);
    });

    it('the account attaches to the EXISTING person: no second person is made', () => {
        const attach = strip(proc('Guardians', 'GuardianInviteAttach'));
        expect(attach).toMatch(/UPDATE `Persons` SET `UserID` = _UserID WHERE `PersonID` = mychild/);
        expect(attach).toMatch(/IF mychilduser IS NOT NULL THEN\s+SET _Code = 117314/);
        // the sign-up by the invitation's token makes no own person for an own_account invitation
        expect(strip(proc('Invites', 'InviteSignUp'))).toMatch(/IF mykind = 'guardian' THEN\s+CALL `PersonEnsureMember`\(mynewuser\);\s+END IF;\s+CALL `GuardianInviteAttach`/);
    });

    it('signing up creates the user\'s own person, and nothing else', () => {
        const c = strip(proc('Users', 'UserSignUp'));
        expect(c).toMatch(/CALL `PersonEnsureMember`\(lastid\)/);
        expect(c).not.toMatch(/Guardians|Clubs|ClubRoles/);
        expect(table('120_Persons.sql')).toMatch(/UNIQUE KEY `UK_Persons_User` \(`UserID`\)/);
    });
});

describe('the guardian invitation: by e-mail, 14 days, only the token\'s hash, only on a verified e-mail', () => {
    it('the table holds the hash, never the token; a new invitation revokes the old one', () => {
        const t = table('122_GuardianInvites.sql');
        expect(t).toMatch(/`TokenHash`\s+char\(64\)/);
        expect(strip(t)).not.toMatch(/`Token`\s/);
        const c = strip(proc('Guardians', 'GuardianInviteCreate'));
        expect(c).toMatch(/UPDATE `GuardianInvites` SET `Status` = 'revoked'\s+WHERE `InvitedByUserID` = _UserID AND `Email` = myemail AND `Kind` = _Kind AND `Status` = 'pending'/);
        expect(c).toMatch(/IFNULL\(_ExpiresDays, 14\)/);
    });

    it('an existing account gets an alert and CONFIRMS: nothing attaches unasked', () => {
        const create = strip(proc('Guardians', 'GuardianInviteCreate'));
        expect(create).toMatch(/'guardian_invite', myinvite/);
        expect(create).not.toMatch(/CALL `GuardianAttach`/);
        // verifying an e-mail turns waiting guardian invitations into alerts, it does not attach them
        const verify = strip(proc('Invites', 'InvitesAttachForUser'));
        expect(verify).toMatch(/'guardian_invite', gi\.`InviteID`/);
        expect(verify).not.toMatch(/GuardianInviteAttach|GuardianAttach/);
    });

    it('confirming works only for the account whose VERIFIED e-mail is the invitation\'s', () => {
        const c = strip(proc('Guardians', 'GuardianInviteDecide'));
        expect(c).toMatch(/IF myemail IS NULL OR IFNULL\(myactivity, 0\) <> 1 THEN\s+SELECT 117104 AS exit_code/);
        expect(c).toMatch(/WHERE gi\.`InviteID` = _InviteID AND gi\.`Email` = myemail AND gi\.`Status` = 'pending' AND gi\.`ExpiresAt` > NOW\(\)/);
        const byToken = strip(proc('Invites', 'InviteAccept'));
        expect(byToken).toMatch(/IF LOWER\(myemail\) <> LOWER\(myinvemail\) THEN\s+ROLLBACK;\s+SELECT 117103 AS exit_code/);
    });

    it('the DTO: several children, a relation, an optional level', () => {
        const ok = { Email: ' Tata@Example.com ', Relation: 'father', ChildIDs: [3, 5] };
        const dto = plainToInstance(GuardianInviteDto, ok);
        expect(codes(dto)).toEqual([]);
        expect(dto.Email).toBe('tata@example.com');
        expect(codes(plainToInstance(GuardianInviteDto, { ...ok, ChildIDs: [] }))).toContain('42064');
        expect(codes(plainToInstance(GuardianInviteDto, { ...ok, Relation: 'uncle' }))).toContain('42062');
        expect(codes(plainToInstance(GuardianInviteDto, { ...ok, Level: 'admin' }))).toContain('42063');
        expect(codes(plainToInstance(GuardianLevelDto, { Level: 'helper' }))).toEqual([]);
    });
});

describe('the household is not ported', () => {
    it('no household table, proc or column in the build; its code is a reference', () => {
        const tables = readdirSync(join(API, 'mysql/tables')).join(' ');
        expect(tables).not.toMatch(/Household|People|PersonRelations/);
        for (const dir of readdirSync(join(API, 'mysql/proc'))) {
            for (const f of readdirSync(join(API, 'mysql/proc', dir))) {
                expect(strip(readFileSync(join(API, 'mysql/proc', dir, f), 'utf8'))).not.toMatch(/Household/i);
            }
        }
        expect(existsSync(join(API, 'docs/reference/proc/Households'))).toBe(true);
        expect(existsSync(join(API, 'docs/reference/src/households'))).toBe(true);
    });
});
