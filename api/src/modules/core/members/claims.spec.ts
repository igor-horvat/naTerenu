import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { PdfService } from '../../../common/pdf/pdf.service';
import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { LEVEL_CAN } from '../persons/personRules';
import { letterLines, lettersPdf, qrMatrix } from './claimLetters';
import {
    AGE18_NOTICE_DAYS, CLAIM_CODE_ALPHABET, CLAIM_CODE_LENGTH, CLAIM_RELATIONS, CLAIM_STATES, CORRECTION_FIELDS, GUARDIAN_ONLY_SETS, HELPER_MEMBER_FIELDS,
    INVITE_SKIPS, INVITE_STATUSES, WRONG_CODES_PER_ACCOUNT, WrongCodeThrottle, age18Action, ageOf, birthdayAt, claimAllowed, claimCase, formatClaimCode,
    maySeeFees, newClaimCode, normaliseClaimCode, payersOf,
} from './claimRules';
import { ClaimDto, GuardianEndDto, MemberContactMineDto, MemberIdsDto, MemberInviteOneDto, MemberRequestDto } from './dto';
import { giveMeMailTemplateAge18Notice, giveMeMailTemplateMemberInvite } from './templates/memberMail.template';

/**
 * GUARDIANS, INVITATIONS AND CLAIMS (task 10; PLAN §3.2, §4.1 steps 4-7): the rules as pure functions, and the stored
 * procedures HELD TO THEM by reading their SQL (no database: bin/e2eTask10.sh runs the same against a real one).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const table = (f: string): string => strip(readFileSync(join(API, 'mysql/tables', f), 'utf8'));
const claimProcs = (): Array<{ name: string; sql: string }> => readdirSync(join(API, 'mysql/proc/Claims')).filter((f) => f.endsWith('.sql'))
    .map((f) => ({ name: f.replace(/\.sql$/, ''), sql: proc('Claims', f.replace(/\.sql$/, '')) }));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);
/** The columns of a proc's result set `name` (each SELECT '<name>' AS _set ...), in order. */
function setColumns(sql: string, name: string): string[][] {
    const out: string[][] = [];
    const re = new RegExp(`SELECT '${name}' AS _set,`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(sql))) {
        let depth = 0; let i = m.index + m[0].length; let cur = ''; const cols: string[] = [];
        for (; i < sql.length; i++) {
            const ch = sql[i];
            if (ch === '(') depth++; else if (ch === ')') depth--;
            if (depth === 0 && /^\s+FROM\b/.test(sql.slice(i, i + 12))) break;
            if (depth === 0 && ch === ',') { cols.push(cur); cur = ''; } else cur += ch;
        }
        cols.push(cur);
        out.push(cols.map((c) => { const t = c.trim(); const a = / AS `(\w+)`$/.exec(t); return a ? a[1] : (/`(\w+)`$/.exec(t)?.[1] ?? t); }));
    }
    return out;
}
const TODAY = '2026-11-12';

describe('THE CLAIM\'S FOUR CASES (PLAN §3.2 step 3; MemberClaimApply)', () => {
    const apply = proc('Claims', 'MemberClaimApply');

    it('which case a claim is', () => {
        expect(claimCase('guardian', false, 0)).toBe('newPerson');          // 1 a child, nobody claimed: a person is made
        expect(claimCase('guardian', false, 17)).toBe('matchedPerson');     // 2 ... tied to a child the claimer already has
        expect(claimCase('guardian', true, 0)).toBe('samePerson');          // 3 the second parent: the SAME person
        expect(claimCase('guardian', true, 17)).toBe('samePerson');         //   (a match is ignored once the record has a person)
        expect(claimCase('self', false, 0)).toBe('self');                   // 4 an adult member, or an own account from 16
        expect(claimCase('self', true, 0)).toBe('self');
    });

    it('case 1: the person is made FROM THE RECORD and the claimer is its guardian, level full', () => {
        expect(apply).toMatch(/INSERT INTO `Persons` \(`Name`, `Surname`, `BirthDate`, `Sex`, `CreatedByUserID`\) VALUES \(myname, mysurname, mybirth, mysex, _UserID\);/);
        expect(apply).toMatch(/UPDATE `ClubMembers` SET `PersonID` = myperson WHERE `MemberID` = _MemberID;/);
        expect(apply).toMatch(/CALL `GuardianAttach`\(myperson, _UserID, _Relation, 'full',/);
        // mama, tata or skrbnik -- nothing else makes a guardian
        expect(apply).toMatch(/IF IFNULL\(_Relation, ''\) NOT IN \('mother', 'father', 'legal_guardian'\) THEN\s+SET _Code = 117547;/);
        expect([...CLAIM_RELATIONS]).toEqual(['mother', 'father', 'legal_guardian']);
    });

    it('case 2: a match must be the claimer\'s OWN child as a guardian, with the same name and birth date, and not already a member of that club', () => {
        expect(apply).toMatch(/CALL `PersonAccessCheck`\(_UserID, _MatchPersonID, mylevel\);\s+IF mylevel <> 'full' THEN\s+SET _Code = 117301;/);
        expect(apply).toMatch(/p\.`Name` = myname AND p\.`Surname` = mysurname AND \(mybirth IS NULL OR p\.`BirthDate` <=> mybirth\)\) THEN\s+SET _Code = 117545;/);
        expect(apply).toMatch(/o\.`ClubID` = myclub AND o\.`PersonID` = _MatchPersonID\) THEN\s+SET _Code = 117542;/);
        // no INSERT INTO Persons on that branch: the only one is in the ELSE of the match
        expect(apply.match(/INSERT INTO `Persons`/g)).toHaveLength(1);
        expect(apply.indexOf('SET myperson = _MatchPersonID;')).toBeLessThan(apply.indexOf('INSERT INTO `Persons`'));
    });

    it('case 3: a record that has a person gets one more guardian of THE SAME person; "already tied" is fine', () => {
        // the person is made or matched only IF myperson IS NULL; GuardianAttach is called either way, with the record's person
        expect(apply).toMatch(/IF myperson IS NULL THEN\s+IF IFNULL\(_MatchPersonID, 0\) > 0 THEN/);
        expect(apply).toMatch(/IF mycode NOT IN \(0, 117306\) THEN\s+SET _Code = mycode;/);
        expect(proc('Guardians', 'GuardianAttach')).toMatch(/>= 6 THEN\s+SET _Code = 117303;/);       // at most 6 adults: the one place
    });

    it('case 4: "this is me" -- the claimer\'s own person, or the account ATTACHES to the record\'s person; only from 16', () => {
        expect(apply).toMatch(/IF myage IS NULL OR myage < 16 THEN\s+SET _Code = 117553;/);
        expect(apply).toMatch(/UPDATE `ClubMembers` SET `PersonID` = myown WHERE `MemberID` = _MemberID;/);
        expect(apply).toMatch(/UPDATE `Persons` SET `UserID` = _UserID WHERE `PersonID` = myperson;/);
        expect(apply).toMatch(/mypersonuser IS NOT NULL AND mypersonuser <> _UserID THEN\s+SET _Code = 117543;/);
        // a second person for one human is never made: an account that already has children or parents is refused
        expect(apply).toMatch(/SET _Code = 117315;/);
    });

    it('the age rules: self only from 16 BY THE RECORD (no birth date = no); a guardian not for a member of full age', () => {
        expect(claimAllowed('self', '2010-11-12', TODAY)).toBe('ok');             // 16 today
        expect(claimAllowed('self', '2010-11-13', TODAY)).toBe('under16');        // 16 tomorrow
        expect(claimAllowed('self', null, TODAY)).toBe('noBirthDate');
        expect(claimAllowed('self', '1990-01-01', TODAY)).toBe('ok');
        expect(claimAllowed('guardian', '2015-05-05', TODAY)).toBe('ok');
        expect(claimAllowed('guardian', null, TODAY)).toBe('ok');                 // missing data blocks nothing
        expect(claimAllowed('guardian', '2008-11-12', TODAY)).toBe('adult');      // 18 today
        expect(claimAllowed('guardian', '2008-11-13', TODAY)).toBe('ok');
        expect(apply).toMatch(/IF myage IS NOT NULL AND myage >= 18 THEN\s+SET _Code = 117544;/);
        expect(ageOf('2015-05-05', TODAY)).toBe(11);
        expect(ageOf(null, TODAY)).toBeNull();
    });

    it('only while the club is ACTIVE (nothing reaches parents in setup), and not for a member who left', () => {
        expect(apply).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);/);
        expect(apply).toMatch(/IF myleft IS NOT NULL THEN\s+SET _Code = 117541;/);
        expect(apply.indexOf('ClubSendCheck')).toBeLessThan(apply.indexOf('UPDATE `ClubMembers`'));
    });

    it('MemberClaimApply is the ONE place a record gets its person: the invitation and the code both go through it', () => {
        const setters = claimProcs().filter((p) => /UPDATE `ClubMembers` SET `PersonID`/.test(p.sql)).map((p) => p.name);
        expect(setters).toEqual(['MemberClaimApply']);
        expect(proc('Claims', 'MemberInviteAttach')).toMatch(/CALL `MemberClaimApply`\(/);
        expect(proc('Claims', 'MemberClaimByCode')).toMatch(/CALL `MemberClaimApply`\(/);
        // and nobody but GuardianAttach inserts a link
        expect(claimProcs().filter((p) => /INSERT INTO `Guardians`/.test(p.sql))).toEqual([]);
    });
});

describe('claim codes and THE THROTTLE (PLAN §3.2 step 2)', () => {
    it('a code: ten symbols of an alphabet with no 0 / O / 1 / I / L, printed XXXXX-XXXXX', () => {
        expect(CLAIM_CODE_ALPHABET).not.toMatch(/[01OIL]/);
        const seen = new Set<string>();
        for (let i = 0; i < 200; i++) {
            const c = newClaimCode();
            expect(c).toHaveLength(CLAIM_CODE_LENGTH);
            for (const ch of c) expect(CLAIM_CODE_ALPHABET).toContain(ch);
            seen.add(c);
        }
        expect(seen.size).toBe(200);
        expect(formatClaimCode('K7M2PXQ4RT')).toBe('K7M2P-XQ4RT');
    });

    it('what a parent types is normalised; anything else is not a code', () => {
        expect(normaliseClaimCode('k7m2p-xq4rt')).toBe('K7M2PXQ4RT');
        expect(normaliseClaimCode(' K7M2P XQ4RT ')).toBe('K7M2PXQ4RT');
        expect(normaliseClaimCode('K7M2PXQ4R')).toBeNull();          // too short
        expect(normaliseClaimCode('K7M2PXQ4RTT')).toBeNull();
        expect(normaliseClaimCode('K7M2P-XQ4R0')).toBeNull();        // a zero is not in the alphabet
        expect(normaliseClaimCode(1234567890)).toBeNull();
    });

    it('five wrong codes an hour, the sixth is refused; only wrong ones count; the hour passes', () => {
        expect(WRONG_CODES_PER_ACCOUNT).toBe(5);
        const t = new WrongCodeThrottle(WRONG_CODES_PER_ACCOUNT, 3_600_000);
        const t0 = 1_000_000;
        for (let i = 0; i < 5; i++) { expect(t.blocked('u:1', t0 + i)).toBe(false); t.wrong('u:1', t0 + i); }
        expect(t.blocked('u:1', t0 + 10)).toBe(true);                 // the sixth try
        expect(t.blocked('u:2', t0 + 10)).toBe(false);                // another account is not slowed down
        expect(t.blocked('u:1', t0 + 3_599_999)).toBe(true);
        expect(t.blocked('u:1', t0 + 3_600_000)).toBe(false);         // the oldest wrong code is an hour old
    });

    it('the controller counts per account AND per address, only the wrong-code answer, and answers 429', () => {
        const ctrl = readFileSync(join(__dirname, 'claims.controller.ts'), 'utf8');
        expect(ctrl).toMatch(/this\.wrongByAccount\.blocked\(account\) \|\| this\.wrongByIp\.blocked\(ip\)\) throw new HttpException\('117550', HttpStatus\.TOO_MANY_REQUESTS\)/);
        expect(ctrl).toMatch(/err instanceof HttpException && err\.message === '117548'\) this\.countWrong\(req, userID\)/);
        // the code never reaches a proc or a log line: only its keyed hash does
        expect(ctrl).toMatch(/return this\.crypto\.hash\(CLAIM_CODE_SCOPE, code\);/);
        expect(ctrl).not.toMatch(/logger\.[a-z]+\([^)]*body\.Code/);
    });

    it('only a hash of the code is stored, with an expiry; a used code is dead; a new letter replaces the old code', () => {
        const members = table('215_ClubMembers.sql');
        expect(members).toMatch(/`ClaimCodeHash`\s+char\(64\)/);
        expect(members).toMatch(/`ClaimCodeExpiresAt`\s+datetime/);
        expect(members).not.toMatch(/`ClaimCode`\s/);
        const byCode = proc('Claims', 'MemberClaimByCode');
        expect(byCode).toMatch(/m\.`ClaimCodeHash` = _Hash AND m\.`ClaimCodeExpiresAt` > NOW\(\) LIMIT 1 FOR UPDATE;/);
        expect(byCode).toMatch(/UPDATE `ClubMembers` SET `ClaimCodeHash` = NULL, `ClaimCodeExpiresAt` = NULL WHERE `MemberID` = mymember;\s+COMMIT;/);
        expect(byCode).toMatch(/SELECT 117548 AS exit_code;/);
        expect(proc('Claims', 'ClubMemberClaimCodesSet')).toMatch(/SET m\.`ClaimCodeHash` = t\.`Hash`, m\.`ClaimCodeAt` = NOW\(\), m\.`ClaimCodeExpiresAt` = NOW\(\) \+ INTERVAL mydays DAY;/);
        // no result set anywhere hands the hash out
        for (const dir of ['Claims', 'Members']) {
            for (const f of readdirSync(join(API, 'mysql/proc', dir))) {
                expect(proc(dir, f.replace(/\.sql$/, ''))).not.toMatch(/`ClaimCodeHash`(,| AS| FROM)/);
            }
        }
    });

    it('the letter: the member, the code, the link <app>/p/<code> and its QR; a PDF with a page per member', async () => {
        const club = { ShortName: 'NK Primjer', LegalName: 'Nogometni klub Primjer', Address: 'Športska 1', PostalCode: '40000', City: 'Čakovec' };
        const m = { Name: 'Željko', Surname: 'Đurđević', MemberNo: 12, Groups: 'U11', ContactName: 'Ana Đurđević', ExpiresAt: '2027-02-10', Code: 'K7M2PXQ4RT' };
        const t = letterLines(club, m, 'https://app.naterenu.app/p/K7M2P-XQ4RT');
        expect(t.intro).toContain('Željko Đurđević');
        expect(t.steps).toHaveLength(3);
        expect(t.note).toContain('https://app.naterenu.app/p/K7M2P-XQ4RT');
        expect(t.note).toContain('10.02.2027');
        const qr = qrMatrix('https://app.naterenu.app/p/K7M2P-XQ4RT');
        expect(qr.size).toBeGreaterThanOrEqual(25);
        expect(qr.dark(0, 0)).toBe(true);                             // a finder pattern's corner
        const pdf = await lettersPdf(new PdfService(), club, [m, { ...m, Name: 'Luka', Code: 'ABCDE23456' }], 'https://app.naterenu.app/p/', '2026-11-12');
        expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
        expect((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBe(2);
    });
});

describe('THE INVITATION\'S STATES (PLAN §3.2 step 1; MemberInvites)', () => {
    const tbl = table('222_MemberInvites.sql');
    const claim = proc('Claims', 'MemberInvitesClaim');
    const mark = proc('Claims', 'MemberInviteMark');
    const queue = proc('Claims', 'MemberInviteQueue');

    it('queued -> sending -> pending -> accepted | declined | revoked | failed (and "expired" for the lists)', () => {
        expect(tbl).toMatch(/`Status`\s+enum\('queued','sending','pending','accepted','declined','revoked','failed'\)[^,]*DEFAULT 'queued'/);
        expect([...INVITE_STATUSES]).toEqual(['queued', 'pending', 'accepted', 'declined', 'revoked', 'failed', 'expired']);
        expect(proc('Claims', 'ClubMemberInvitesList')).toMatch(/IF\(i\.`Status` = 'pending' AND i\.`ExpiresAt` <= NOW\(\), 'expired'/);
        expect([...CLAIM_STATES]).toEqual(['none', 'invited', 'letter', 'claimed']);
    });

    it('IN SETUP THE BATCH IS PREPARED AND NOT SENT: the worker claims only the queued rows of ACTIVE clubs', () => {
        expect(claim).toMatch(/FROM `MemberInvites` i INNER JOIN `Clubs` c ON c\.`ClubID` = i\.`ClubID` AND c\.`Status` = 'active'\s+WHERE i\.`Status` = 'queued'/);
        // the batch and the single invitation write no mail, no alert and no token: they only queue
        for (const name of ['ClubMemberInviteBatch', 'ClubMemberInviteOne', 'MemberInviteQueue']) {
            const p = proc('Claims', name);
            expect(p).not.toMatch(/INSERT INTO `Notifications`/);
            expect(p).not.toMatch(/TokenHash/);
        }
        expect(proc('Claims', 'ClubMemberInviteBatch')).toMatch(/IF\(mystatus = 'active', 0, 1\) AS `Prepared`/);
        // and the mark asks the club once more before the row becomes pending
        expect(mark).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);\s+IF mycode <> 0 THEN\s+UPDATE `MemberInvites` SET `Status` = 'queued'/);
    });

    it('a token exists only once the mail went: its hash, 14 days; an account with that VERIFIED e-mail gets the alert and confirms', () => {
        expect(tbl).toMatch(/`TokenHash`\s+char\(64\)[^,]*NULL DEFAULT NULL/);
        expect(mark).toMatch(/SET `Status` = 'pending', `TokenHash` = _TokenHash, `SentAt` = NOW\(\)/);
        expect(mark).toMatch(/u\.`Email` = myemail AND u\.`Activity` = 1 AND u\.`DeletedAt` IS NULL/);
        expect(mark).toMatch(/'member_invite', i\.`InviteID`, LEFT\(CONCAT\(c\.`ShortName`, ': ',/);
        // nothing attaches unasked: only the three attach paths call MemberInviteAttach
        const attachers = [...claimProcs(), ...['InviteAccept', 'InviteSignUp', 'InvitesAttachForUser'].map((n) => ({ name: n, sql: proc('Invites', n) }))]
            .filter((p) => /CALL `MemberInviteAttach`\(/.test(p.sql)).map((p) => p.name).sort();
        expect(attachers).toEqual(['InviteAccept', 'InviteSignUp', 'MemberInviteDecide']);
        // a later verification of the address makes the ALERT, never the link
        expect(proc('Invites', 'InvitesAttachForUser')).toMatch(/'member_invite', mi\.`InviteID`/);
    });

    it('ONLY ON A VERIFIED E-MAIL, and only the account whose address it is', () => {
        const decide = proc('Claims', 'MemberInviteDecide');
        expect(decide).toMatch(/IF myemail IS NULL OR IFNULL\(myactivity, 0\) <> 1 THEN\s+SELECT 117104 AS exit_code;/);
        expect(decide).toMatch(/i\.`InviteID` = _InviteID AND i\.`Email` = myemail AND i\.`Status` = 'pending' AND i\.`ExpiresAt` > NOW\(\)/);
        const accept = proc('Invites', 'InviteAccept');
        expect(accept.indexOf('SELECT 117103 AS exit_code')).toBeLessThan(accept.indexOf('CALL `MemberInviteAttach`'));
        expect(proc('Claims', 'MemberClaimCodeCheck')).toMatch(/u\.`Activity` = 1 AND u\.`DeletedAt` IS NULL\) THEN\s+SELECT 117104 AS exit_code;/);
    });

    it('a new invitation revokes the old one; who is skipped and why', () => {
        expect(queue).toMatch(/UPDATE `MemberInvites` SET `Status` = 'revoked'\s+WHERE `MemberID` = _MemberID AND `Email` = myemail AND `Status` IN \('queued', 'sending', 'pending'\);/);
        for (const s of INVITE_SKIPS) expect(queue).toContain(`SET _Skip = '${s}';`);
        expect(proc('Members', 'ClubMemberLeftSet')).toMatch(/UPDATE `MemberInvites` SET `Status` = 'revoked' WHERE `MemberID` = _MemberID/);
    });

    it('the batch invites the parents on the record, or the adult member\'s own address; never a grandparent', () => {
        const batch = proc('Claims', 'ClubMemberInviteBatch');
        expect(batch).toMatch(/k\.`Relation` IN \('mother', 'father', 'legal_guardian'\)/);
        expect(batch).toMatch(/k\.`Relation` = 'self' AND \(m\.`BirthDate` IS NULL OR TIMESTAMPDIFF\(YEAR, m\.`BirthDate`, CURDATE\(\)\) >= 18\)/);
        expect(batch).not.toMatch(/grandmother|grandfather/);
        expect(batch).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code;/);
    });

    it('the mail: the club, the member as "Luka H.", the link; hr and en; never a full surname', () => {
        const input = { clubName: 'NK Primjer', memberName: 'Luka H.', name: 'Ana', self: false, hasAccount: false };
        const hr = giveMeMailTemplateMemberInvite(input, 'https://naterenu.app/invite/tok', 14, 'hr');
        expect(hr).toContain('NK Primjer');
        expect(hr).toContain('Luka H.');
        expect(hr).toContain('https://naterenu.app/invite/tok');
        expect(hr).toContain('14 dana');
        const en = giveMeMailTemplateMemberInvite({ ...input, self: true, hasAccount: true }, 'https://naterenu.app/invite/tok', 14, 'en');
        expect(en).toContain('sign in and confirm');
        expect(giveMeMailTemplateMemberInvite({ ...input, clubName: '<b>x</b>' }, 'l', 14, 'hr')).not.toContain('<b>x</b>');
        expect(proc('Claims', 'MemberInvitesClaim')).toMatch(/LEFT\(m\.`Surname`, 1\)/);
    });

    it('the DTOs', () => {
        expect(codes(plainToInstance(MemberIdsDto, { MemberIDs: [1, 2] }))).toEqual([]);
        expect(codes(plainToInstance(MemberIdsDto, { MemberIDs: [] }))).toContain('42092');
        expect(codes(plainToInstance(MemberIdsDto, { MemberIDs: Array.from({ length: 501 }, (_, i) => i + 1) }))).toContain('42092');
        expect(codes(plainToInstance(MemberInviteOneDto, { Email: ' Ana@Example.com ', Relation: 'father' }))).toEqual([]);
        expect(codes(plainToInstance(MemberInviteOneDto, { Email: 'ana@example.com', Relation: 'grandmother' }))).toContain('42095');
        expect(codes(plainToInstance(ClaimDto, { Code: 'K7M2P-XQ4RT', As: 'guardian', Relation: 'mother' }))).toEqual([]);
        expect(codes(plainToInstance(ClaimDto, { Code: 'K7M2P-XQ4RT', As: 'helper' }))).toContain('42094');
        expect(codes(plainToInstance(ClaimDto, { Code: 'K7M2P-XQ4RT', As: 'guardian', Relation: 'grandmother' }))).toContain('42094');
        expect(codes(plainToInstance(GuardianEndDto, { Reason: 'x' }))).toContain('117549');
        expect(codes(plainToInstance(MemberContactMineDto, { Phone: '+385 98 765 4321', Email: 'A@b.hr' }))).toEqual([]);
        expect(codes(plainToInstance(MemberContactMineDto, { Phone: 'nazovi me' }))).toContain('42097');
        expect(codes(plainToInstance(MemberRequestDto, { Kind: 'correction', Corrections: [{ Field: 'BirthDate', Value: '2015-05-06' }] }))).toEqual([]);
        expect(codes(plainToInstance(MemberRequestDto, { Kind: 'correction', Corrections: [{ Field: 'JoinedDate', Value: '2015-05-06' }] }))).toContain('42098');
        expect(codes(plainToInstance(MemberRequestDto, { Kind: 'move' }))).toContain('42098');
    });
});

describe('PAYERS (PLAN §2.1, §4.0; MemberPayersGet, MemberPayerSet, MemberFeesAccessCheck)', () => {
    const adults = [{ userID: 1, level: 'full' as const }, { userID: 2, level: 'full' as const }, { userID: 3, level: 'helper' as const }];

    it('by default EVERY GUARDIAN; a guardian can name one, who may be a helper; never a minor\'s own account', () => {
        expect(payersOf({ ownUserID: null, ofFullAge: false, namedPayerUserID: null, adults })).toEqual([1, 2]);
        expect(payersOf({ ownUserID: null, ofFullAge: false, namedPayerUserID: 3, adults })).toEqual([3]);          // a helper named the payer
        expect(payersOf({ ownUserID: null, ofFullAge: false, namedPayerUserID: 9, adults })).toEqual([1, 2]);       // no longer tied: back to everybody
        expect(payersOf({ ownUserID: 7, ofFullAge: false, namedPayerUserID: null, adults })).toEqual([1, 2]);       // 16-17 with an own account
        expect(payersOf({ ownUserID: 7, ofFullAge: false, namedPayerUserID: null, adults: [] })).toEqual([]);       // never the child's address
        expect(payersOf({ ownUserID: 7, ofFullAge: true, namedPayerUserID: 3, adults })).toEqual([7]);              // of full age: the member
    });

    it('the proc says the same', () => {
        // task 13 moved the rule into MemberPayersFill (the slips read it inside a transaction); MemberPayersGet selects it
        expect(proc('Claims', 'MemberPayersGet')).toMatch(/CALL `MemberPayersFill`\(_MemberID\);/);
        const get = proc('Claims', 'MemberPayersFill');
        expect(get).toMatch(/SET myadult = IF\(mypersonuser IS NOT NULL AND mybirth IS NOT NULL AND TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) >= 18, 1, 0\);/);
        expect(get).toMatch(/g\.`ChildPersonID` = myperson AND g\.`AdultUserID` = mypayer AND g\.`EndedAt` IS NULL\) THEN\s+SET mypayer = NULL;/);
        expect(get).toMatch(/g\.`AdultUserID` = u\.`UserID` AND g\.`EndedAt` IS NULL AND g\.`Level` = 'full'/);
        const set = proc('Claims', 'MemberPayerSet');
        expect(set).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, myclub\);/);
        expect(set).toMatch(/IF mylevel = 'helper' THEN\s+SELECT 117302 AS exit_code;/);
        // any ACTIVE adult of that child may be named -- a helper too (no level in the WHERE)
        expect(set).toMatch(/g\.`GuardianID` = _GuardianID AND g\.`ChildPersonID` = myperson AND g\.`EndedAt` IS NULL LIMIT 1;/);
        // a payer whose link ended is not the payer
        expect(proc('Guardians', 'GuardianEnd')).toMatch(/UPDATE `ClubMembers` m SET m\.`PayerUserID` = NULL/);
    });

    it('who may see the fees: own and full; a helper ONLY as the named payer', () => {
        expect(maySeeFees('own', false)).toBe(true);
        expect(maySeeFees('full', false)).toBe(true);
        expect(maySeeFees('helper', false)).toBe(false);
        expect(maySeeFees('helper', true)).toBe(true);
        expect(maySeeFees('', true)).toBe(false);
        expect(LEVEL_CAN.helper.fees).toBe(false);
        const fees = proc('Claims', 'MemberFeesAccessCheck');
        expect(fees).toMatch(/IF _Level IN \('own', 'full'\) THEN\s+SET _Can = 1;\s+ELSEIF _Level = 'helper' AND EXISTS \(SELECT 1 FROM `ClubMembers` m WHERE m\.`MemberID` = _MemberID AND m\.`PayerUserID` = _UserID\) THEN/);
    });
});

describe('WHAT A HELPER MAY READ, and every parent-side procedure goes through MemberAccessCheck', () => {
    const mine = proc('Members', 'MemberMineGet');

    it('a helper\'s row: the name, the club, the groups, whether they pay -- and no other set', () => {
        const [helper, full] = setColumns(mine, 'member');
        expect(helper).toEqual([...HELPER_MEMBER_FIELDS]);
        for (const banned of ['MemberNo', 'BirthDate', 'JoinedDate', 'Category', 'Address', 'PostalCode', 'City', 'HasOib', 'PersonID']) {
            expect(helper).not.toContain(banned);
            expect(full).toContain(banned);
        }
        // the three sets of a guardian are inside IF mylevel <> 'helper'
        const guard = mine.indexOf("IF mylevel <> 'helper' THEN");
        expect(guard).toBeGreaterThan(0);
        for (const s of GUARDIAN_ONLY_SETS) expect(mine.indexOf(`SELECT '${s}' AS _set`)).toBeGreaterThan(guard);
        expect(mine).not.toMatch(/`OibEnc`/);
    });

    it('two adults of one child see each other by name and relation only', () => {
        const [adults] = setColumns(mine, 'adults');
        expect(adults).toEqual(['GuardianID', 'Name', 'Surname', 'Relation', 'Level', 'IsMe', 'IsPayer', 'IsNamedPayer']);
        const [guardians] = setColumns(proc('Members', 'ClubMemberGet'), 'guardians');
        expect(guardians).toEqual(['GuardianID', 'Name', 'Surname', 'Relation', 'Since', 'IsPayer']);    // the club: who claimed, never a contact
    });

    it('every procedure that acts for a member calls MemberAccessCheck with the token\'s UserID; a helper is refused the writes', () => {
        for (const name of ['MemberPayerSet', 'MemberContactMineSet', 'MemberRequestCreate']) {
            const p = proc('Claims', name);
            expect(p).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, myclub\);/);
            expect(p).toMatch(/IF mylevel = ''[^;]*THEN\s+SELECT 117501 AS exit_code;/);
            expect(p).toMatch(/IF mylevel = 'helper' THEN\s+SELECT 117302 AS exit_code;/);
        }
        expect(proc('Claims', 'MemberFeesAccessCheck')).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, _Level, myclub\);/);
        // "not found" for a member that is not yours is a 403, as is "only a guardian may"
        expect(FORBIDDEN_EXIT_CODES.has(117501)).toBe(true);
        expect(FORBIDDEN_EXIT_CODES.has(117302)).toBe(true);
        expect(FORBIDDEN_EXIT_CODES.has(117305)).toBe(true);
    });

    it('the club\'s side of a claim is the president\'s and the secretary\'s, and every writer asks the status guard', () => {
        for (const name of ['ClubMemberInviteBatch', 'ClubMemberInviteOne', 'ClubMemberClaimCodesSet', 'ClubMemberGuardianEnd', 'ClubMemberRequestDecide']) {
            const p = proc('Claims', name);
            expect(p).toMatch(/CALL `ClubAccessGet`\(/);
            expect(p).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code;/);
            expect(p).toMatch(/CALL `ClubWriteCheck`\(/);
        }
        for (const name of ['ClubMemberInvitesList', 'ClubMemberInviteRevoke', 'ClubMemberRequestsList']) {
            expect(proc('Claims', name)).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code;/);
        }
    });

    it('a guardian\'s contact details change at once; a statutory field never does without the secretary', () => {
        const contact = proc('Claims', 'MemberContactMineSet');
        expect(contact).toMatch(/k\.`MemberID` = _MemberID AND k\.`UserID` = _UserID/);          // only the caller's own row
        expect(contact).not.toMatch(/`BirthDate` =|`Name` = |`OibEnc`|MemberChanges/);
        const create = proc('Claims', 'MemberRequestCreate');
        expect(create).not.toMatch(/UPDATE `ClubMembers`/);
        expect(create).toMatch(/IFNULL\(_Field, ''\) NOT IN \('Name', 'Surname', 'Oib', 'BirthDate'\)/);
        expect([...CORRECTION_FIELDS]).toEqual(['Name', 'Surname', 'Oib', 'BirthDate']);
        const decide = proc('Claims', 'ClubMemberRequestDecide');
        // an accepted correction is logged in MemberChanges, once per field branch (+ LeftDate for a leave)
        expect((decide.match(/INSERT INTO `MemberChanges`/g) ?? []).length).toBe(5);
        expect(decide).toMatch(/VALUES \(mymember, myclub, 'BirthDate', DATE_FORMAT\(myoldbirth, '%Y-%m-%d'\), mynew, _UserID, mybyname\);/);
        expect(decide).toMatch(/o\.`ClubID` = myclub AND o\.`OibHash` = myhash AND o\.`MemberID` <> mymember\) THEN\s+SELECT 117503 AS exit_code;/);
    });

    it('the secretary\'s route to end a guardian\'s link: a guardian of THAT member, a reason, through GuardianEnd, audited', () => {
        const end = proc('Claims', 'ClubMemberGuardianEnd');
        expect(end).toMatch(/g\.`GuardianID` = _GuardianID AND g\.`ChildPersonID` = myperson AND g\.`EndedAt` IS NULL AND g\.`Level` = 'full'/);
        expect(end).toMatch(/IF CHAR_LENGTH\(myreason\) < 3 THEN\s+SELECT 117549 AS exit_code;/);
        expect(end).toMatch(/CALL `GuardianEnd`\(_GuardianID, _UserID, myerased, myphoto\);\s+UPDATE `Guardians` SET `EndReason` = myreason/);
        expect(end).not.toMatch(/UPDATE `Guardians` SET `EndedAt`/);
        const ctrl = readFileSync(join(__dirname, 'claims.controller.ts'), 'utf8');
        expect(ctrl).toMatch(/action: 'member\.guardian-end', targetType: 'member', targetID: param\.MemberID \},\s+\(\) => this\.members\.guardianEnd\(/);
        for (const a of ['members.invite-batch', 'members.claim-letters', 'member.request-decide']) expect(ctrl).toContain(`action: '${a}'`);
    });
});

describe('THE RULE AT 18 (PLAN §3.2 step 5, §9 question 10; GuardiansAge18Run)', () => {
    const run = proc('Claims', 'GuardiansAge18Run');

    it('the day somebody turns 18', () => {
        expect(birthdayAt('2008-11-12', 18)).toBe('2026-11-12');
        expect(birthdayAt('2008-02-29', 18)).toBe('2026-02-28');          // as MySQL's DATE_ADD
        expect(birthdayAt('2004-02-29', 20)).toBe('2024-02-29');
    });

    it('a notice 30 days before, once; the links end on the day unless the member keeps them on', () => {
        expect(AGE18_NOTICE_DAYS).toBe(30);
        const p = { keepGuardians: false, noticed: false, hasAdults: true };
        expect(age18Action({ ...p, birth: '2008-12-12' }, TODAY)).toBe('notice');         // in 30 days
        expect(age18Action({ ...p, birth: '2008-12-13' }, TODAY)).toBe('none');           // in 31 days
        expect(age18Action({ ...p, birth: '2008-11-20', noticed: true }, TODAY)).toBe('none');
        expect(age18Action({ ...p, birth: '2008-11-12' }, TODAY)).toBe('end');            // today
        expect(age18Action({ ...p, birth: '2000-01-01' }, TODAY)).toBe('end');            // a missed day still ends
        expect(age18Action({ ...p, birth: '2008-11-12', keepGuardians: true }, TODAY)).toBe('none');
        expect(age18Action({ ...p, birth: '2008-11-20', keepGuardians: true }, TODAY)).toBe('none');
        expect(age18Action({ ...p, birth: null }, TODAY)).toBe('none');
        expect(age18Action({ ...p, birth: '2008-11-12', hasAdults: false }, TODAY)).toBe('none');
    });

    it('the proc: the same window, the stamp, GuardianEnd for the end, "keep" respected', () => {
        expect(run).toMatch(/p\.`Age18NoticeAt` IS NULL AND p\.`KeepGuardians` = 0\s+AND DATE_ADD\(p\.`BirthDate`, INTERVAL 18 YEAR\) > mytoday AND DATE_ADD\(p\.`BirthDate`, INTERVAL 18 YEAR\) <= mytoday \+ INTERVAL 30 DAY/);
        expect(run).toMatch(/SET p\.`Age18NoticeAt` = NOW\(\);/);
        expect(run).toMatch(/WHERE g\.`EndedAt` IS NULL AND p\.`KeepGuardians` = 0 AND p\.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF\(YEAR, p\.`BirthDate`, mytoday\) >= 18/);
        expect(run).toMatch(/CALL `GuardianEnd`\(myguardian, 0, myerased, myphoto\);/);
        expect(run).toMatch(/'guardian_age18'/);
        // the member's own say, for themself only: the UserID is the token's
        const keep = proc('Claims', 'PersonKeepGuardiansSet');
        expect(keep).toMatch(/FROM `Persons` p WHERE p\.`UserID` = _UserID LIMIT 1;/);
        expect(keep).not.toMatch(/_PersonID/);
        // no new guardian link to an account of full age
        expect(proc('Guardians', 'GuardianAttach')).toMatch(/TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) >= 18\) THEN\s+SET _Code = 117309;/);
    });

    it('the mail: to the guardian about the child, to the member about themself', () => {
        const g = giveMeMailTemplateAge18Notice({ name: 'Dino Marić', onDate: '12.12.2026.', self: false }, 'hr');
        expect(g).toContain('Dino Marić');
        expect(g).toContain('12.12.2026.');
        const s = giveMeMailTemplateAge18Notice({ name: 'Dino Marić', onDate: '2026-12-12', self: true }, 'en');
        expect(s).toContain('you come of age');
        expect(s).not.toContain('Dino Marić');
    });

    it('it is a step of the daily job, and the invitations are a minute job', () => {
        expect(readFileSync(join(__dirname, 'guardiansAge18.worker.ts'), 'utf8')).toMatch(/this\.jobs\.register\(\{\s+name: GUARDIANS_AGE18_STEP,/);
        expect(readFileSync(join(__dirname, 'memberInvite.worker.ts'), 'utf8')).toMatch(/this\.jobs\.registerMinute\(\{\s+name: MEMBER_INVITES_JOB,/);
    });
});

describe('DB version 5: folded back, and covered by export and erase', () => {
    it('the transform and the table files agree', () => {
        expect(Number(readFileSync(join(API, 'mysql/currentDBversion.txt'), 'utf8').trim())).toBeGreaterThanOrEqual(5);
        const t = readFileSync(join(API, 'mysql/transform/ver4_to_ver5.sql'), 'utf8');
        const body = (sql: string): string => sql.slice(sql.indexOf('CREATE TABLE'));
        for (const f of ['222_MemberInvites.sql', '223_MemberRequests.sql']) {
            expect(t).toContain(body(readFileSync(join(API, 'mysql/tables', f), 'utf8')).trim());
        }
        for (const [file, col] of [['215_ClubMembers.sql', 'ClaimCodeHash'], ['215_ClubMembers.sql', 'PayerUserID'], ['218_MemberContacts.sql', 'UserID'],
            ['121_Guardians.sql', 'EndReason'], ['120_Persons.sql', 'KeepGuardians'], ['120_Persons.sql', 'Age18NoticeAt'], ['201_Clubs.sql', 'PreviewSeenAt']] as const) {
            expect(table(file)).toContain(`\`${col}\``);
            expect(t).toContain(`\`${col}\``);
        }
        for (const type of ['member_invite', 'member_request', 'member_request_decided', 'guardian_age18']) {
            expect(table('29_Notifications.sql')).toContain(`'${type}'`);
            expect(t).toContain(`'${type}'`);
        }
        expect(t).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 5 FROM DUAL WHERE NOT EXISTS/);
    });

    it('the new tables and columns are in UserDataExportGet and AdminUserErase', () => {
        const erase = proc('Users', 'AdminUserErase');
        const exp = proc('Users', 'UserDataExportGet');
        for (const t of ['MemberInvites', 'MemberRequests']) { expect(erase).toContain(`\`${t}\``); expect(exp).toContain(`\`${t}\``); }
        expect(erase).toMatch(/UPDATE `MemberContacts` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;/);
        expect(erase).toMatch(/UPDATE `ClubMembers` SET `PayerUserID` = NULL WHERE `PayerUserID` = _TargetUserID;/);
        expect(exp).toMatch(/m\.`PayerUserID` = _UserID/);
    });
});
