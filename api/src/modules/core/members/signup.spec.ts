import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import {
    ALL_PURPOSES, CONSENT_PURPOSES, CONSENT_TEXTS_DRAFT, CONSENT_VERSIONS, REQUIRED_PURPOSES, VOLUNTEER_PURPOSES, VOTE_PURPOSES, allConsentTexts, consentText, consentTextsFor,
} from '../../../common/legal/consentTexts';
import { MAIL_KINDS } from '../../../common/mails/mailLog';
import { consentsCells } from './consentsExport';
import { ConsentSetDto, SignupDecideDto, SignupFormDto, SignupRequestDto } from './dto';
import {
    ConsentRow, OverviewMember, SIGNUP_ACTIONS, SIGNUP_STATUSES, checkAnswers, consentStates, currentConsents, groupFitsBirth, groupsForBirth, hasConsent,
    maySignConsent, missingConsents, nextSignupStatus, overviewRows, overviewTotals, parsePurposes, signedOnForm, signupWhoAllowed, versionFor,
} from './signupRules';
import { giveMeMailTemplateSignupDecided } from './templates/signupMail.template';

/**
 * THE SIGN-UP FORM AND CONSENTS (task 11; PLAN §3.3, §5.12): the rules as pure functions, and the stored procedures
 * HELD TO THEM by reading their SQL (no database: bin/e2eTask11.sh runs the same against a real one).
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const table = (f: string): string => strip(readFileSync(join(API, 'mysql/tables', f), 'utf8'));
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .filter((d) => !d.includes('.'))
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir: d, name: f.replace(/\.sql$/, ''), sql: proc(d, f.replace(/\.sql$/, '')) })));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o) as VErr[]).flatMap(flat);
const TODAY = '2026-11-12';
// task 80 added 'minor_vote', task 83 'volunteering' (each with its own screen, not the sign-up form's)
const ENUM = "'notice','rules','photos_internal','public_web','social_media','live_stream','recording_archive','results_names','minor_vote','volunteering'";

describe('CONSENT ROWS ARE NEVER UPDATED OR DELETED (PLAN §5.12: "a consent row is never edited")', () => {
    it('no stored procedure updates or deletes MemberConsents (but the erase anonymising the signer, task 26); exactly two insert into it', () => {
        const touching = allProcs().filter((p) => /`MemberConsents`/.test(p.sql));
        for (const p of touching) {
            if (p.name === 'AdminUserErase') {
                // task 26: "consents they signed stay as rows with the signer anonymised" -- the ONE update, of the signer only
                const ups = [...p.sql.matchAll(/UPDATE\s+`MemberConsents`\s+SET\s+([^;]+);/gi)].map((m) => m[1].trim());
                expect(ups).toEqual(["`SignedByName` = myformer, `DeviceID` = '' WHERE `SignedByUserID` = _TargetUserID"]);
                expect(/DELETE\s+(\w+\s+)?FROM\s+`MemberConsents`/i.test(p.sql)).toBe(false);
                continue;
            }
            expect({ proc: p.name, edits: /UPDATE\s+`MemberConsents`/i.test(p.sql) }).toEqual({ proc: p.name, edits: false });
            expect({ proc: p.name, deletes: /DELETE\s+(\w+\s+)?FROM\s+`MemberConsents`/i.test(p.sql) }).toEqual({ proc: p.name, deletes: false });
            // nor through a join or an alias
            expect(p.sql).not.toMatch(/UPDATE[^;]*`MemberConsents`[^;]*\bSET\b/i);
            expect(p.sql).not.toMatch(/REPLACE\s+INTO\s+`MemberConsents`/i);
            expect(p.sql).not.toMatch(/INSERT[^;]*`MemberConsents`[^;]*ON DUPLICATE KEY/i);
        }
        const writers = touching.filter((p) => /INSERT INTO `MemberConsents`/.test(p.sql)).map((p) => p.name).sort();
        expect(writers).toEqual(['ClubSignupRequestDecide', 'MemberConsentSet']);
    });

    it('revoking ADDS a row: MemberConsentSet only inserts, and skips an item only when the newest row already says the same for the same text', () => {
        const set = proc('Consents', 'MemberConsentSet');
        expect(set.match(/INSERT INTO `MemberConsents`/g)).toHaveLength(1);
        expect(set).toMatch(/c\.`ConsentID` = \(SELECT MAX\(o\.`ConsentID`\) FROM `MemberConsents` o WHERE o\.`MemberID` = _MemberID AND o\.`Purpose` = j\.`Purpose` COLLATE utf8mb4_unicode_ci\)\s+AND c\.`Given` = j\.`Given` AND c\.`TextVersion` = LEFT\(IFNULL\(j\.`Version`, ''\), 20\) COLLATE utf8mb4_unicode_ci\)/);
    });

    it('the erase keeps the rows (the club\'s evidence), anonymises the signer (task 26) and says why; the export gives the signer every row they signed', () => {
        const erase = readFileSync(join(API, 'mysql/proc/Users/AdminUserErase.sql'), 'utf8');
        expect(erase).toMatch(/THE CONSENTS THEY SIGNED STAY \(append-only, the club's evidence\) WITH THE SIGNER ANONYMISED/);
        expect(strip(erase)).not.toMatch(/DELETE[^;]*`MemberConsents`/);
        expect(proc('Users', 'UserDataExportGet')).toMatch(/SELECT 'memberConsentsSignedByYou' AS _set[\s\S]*?WHERE k\.`SignedByUserID` = _UserID/);
    });

    it('the table keeps what the plan lists: the purpose, yes or no, the text\'s version, who signed, when, from which device', () => {
        const t = table('227_MemberConsents.sql');
        for (const col of ['Purpose', 'Given', 'TextVersion', 'SignedByUserID', 'SignedByName', 'SignedAt', 'DeviceID', 'AppName', 'Locale']) expect(t).toMatch(new RegExp('`' + col + '`'));
        expect(t).toContain(`\`Purpose\`          enum(${ENUM})`);
        // no unique key on (member, purpose): there are many rows per purpose
        expect(t).not.toMatch(/UNIQUE KEY/);
    });
});

describe('THE CURRENT STATE PER PURPOSE is the newest row', () => {
    const rows: ConsentRow[] = [
        { ConsentID: 1, Purpose: 'photos_internal', Given: 1, TextVersion: CONSENT_VERSIONS.photos_internal },
        { ConsentID: 2, Purpose: 'social_media', Given: 1, TextVersion: CONSENT_VERSIONS.social_media },
        { ConsentID: 5, Purpose: 'social_media', Given: 0, TextVersion: CONSENT_VERSIONS.social_media },     // revoked: a NEW row
        { ConsentID: 3, Purpose: 'public_web', Given: 0, TextVersion: CONSENT_VERSIONS.public_web },
        { ConsentID: 9, Purpose: 'public_web', Given: 1, TextVersion: CONSENT_VERSIONS.public_web },          // given later
    ];

    it('whatever order the rows come in', () => {
        for (const list of [rows, [...rows].reverse()]) {
            const now = currentConsents(list);
            expect(now.get('social_media')?.ConsentID).toBe(5);
            expect(now.get('public_web')?.ConsentID).toBe(9);
            expect(now.get('photos_internal')?.ConsentID).toBe(1);
            expect(now.has('live_stream')).toBe(false);
        }
    });

    it('"has this member consent X now?": yes only when the newest row says yes; no row = no', () => {
        expect(hasConsent(rows, 'photos_internal')).toBe(true);
        expect(hasConsent(rows, 'social_media')).toBe(false);       // revoked
        expect(hasConsent(rows, 'public_web')).toBe(true);          // refused, then given
        expect(hasConsent(rows, 'live_stream')).toBe(false);        // never asked
        expect(hasConsent([], 'photos_internal')).toBe(false);
    });

    it('MemberConsentCheck is that function in SQL, and the only proc that decides by reading the table', () => {
        const check = proc('Consents', 'MemberConsentCheck');
        expect(check).toMatch(/SELECT c\.`Given` INTO _Has FROM `MemberConsents` c\s+WHERE c\.`MemberID` = _MemberID AND c\.`Purpose` = _Purpose\s+ORDER BY c\.`ConsentID` DESC LIMIT 1;/);
        expect(check).toMatch(/SET _Has = IFNULL\(_Has, 0\);/);
        expect(check).not.toMatch(/SELECT '\w+' AS _set|exit_code/);   // internal: OUT only
        // the lists read the newest row the same way
        for (const name of ['MemberConsentsMine', 'ClubConsentsOverview']) expect(proc('Consents', name)).toMatch(/SELECT MAX\(o\.`ConsentID`\) AS `ConsentID` FROM `MemberConsents` o/);
    });

    it('the states a screen shows: given / refused / none, the required two first, an older text marked', () => {
        const states = consentStates(['photos_internal', 'social_media', 'live_stream'], [
            ...rows, { ConsentID: 10, Purpose: 'notice', Given: 1, TextVersion: '2020-01-01' }, { ConsentID: 11, Purpose: 'rules', Given: 1, TextVersion: 'v1' },
        ], 'v1');
        expect(states.map((s) => `${s.Purpose}:${s.State}`)).toEqual(['notice:given', 'rules:given', 'photos_internal:given', 'social_media:refused', 'live_stream:none']);
        expect(states.map((s) => s.Required)).toEqual([1, 1, 0, 0, 0]);
        expect(states[0].Outdated).toBe(1);      // the notice was read in an older version
        expect(states[1].Outdated).toBe(0);
        // missing = never answered, or answered under an older text; a "no" is an answer
        expect(missingConsents(states)).toEqual(['notice', 'live_stream']);
        expect(missingConsents(consentStates(['photos_internal'], [], ''))).toEqual(['notice', 'rules', 'photos_internal']);
        // the club's rules changed: ask again
        expect(consentStates([], [{ ConsentID: 1, Purpose: 'rules', Given: 1, TextVersion: 'v1' }], 'v2')[1].Outdated).toBe(1);
    });

    it('a purpose the club does not ask is not shown, and the stored list is read in OUR order', () => {
        expect(parsePurposes('social_media,photos_internal,bogus, live_stream')).toEqual(['photos_internal', 'social_media', 'live_stream']);
        expect(parsePurposes('')).toEqual([]);
        expect(parsePurposes(null)).toEqual([]);
        expect(consentStates(parsePurposes('public_web'), rows, '').map((s) => s.Purpose)).toEqual(['notice', 'rules', 'public_web']);
    });
});

describe('WHO MAY SIGN: only a guardian (full); a helper never; 16-17 with an own account: the guardian', () => {
    const minor = '2015-05-05'; const sixteen = '2010-03-03'; const adult = '1990-01-01';

    it('the rule', () => {
        expect(maySignConsent('full', minor, TODAY)).toBe('ok');
        expect(maySignConsent('full', sixteen, TODAY)).toBe('ok');          // the guardian still signs at 16-17
        expect(maySignConsent('helper', minor, TODAY)).toBe('helper');      // baka, djed: never
        expect(maySignConsent('', minor, TODAY)).toBe('none');
        expect(maySignConsent('own', sixteen, TODAY)).toBe('minor');        // an own account at 16-17 does not sign
        expect(maySignConsent('own', adult, TODAY)).toBe('ok');
        expect(maySignConsent('full', adult, TODAY)).toBe('adult');         // kept on after 18: the member signs
        expect(maySignConsent('own', '2008-11-12', TODAY)).toBe('ok');      // 18 today
        expect(maySignConsent('own', '2008-11-13', TODAY)).toBe('minor');   // 18 tomorrow
        expect(maySignConsent('own', null, TODAY)).toBe('ok');              // an adult member's record with no date
        expect(maySignConsent('full', null, TODAY)).toBe('ok');             // a guardian's child with no date is a child
    });

    it('MemberConsentSet asks MemberAccessCheck with the token\'s user and applies the same rule, in that order', () => {
        const set = proc('Consents', 'MemberConsentSet');
        expect(set).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, myclub\);/);
        expect(set).toMatch(/IF mylevel = 'helper' THEN\s+SELECT 117302 AS exit_code; LEAVE MyProc;/);
        expect(set).toMatch(/SET myadult = IF\(mybirth IS NULL, IF\(mylevel = 'own', 1, 0\), IF\(TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) >= 18, 1, 0\)\);/);
        expect(set).toMatch(/IF mylevel = 'own' AND myadult = 0 THEN\s+SELECT 117573 AS exit_code;/);
        expect(set).toMatch(/IF mylevel = 'full' AND myadult = 1 THEN\s+SELECT 117574 AS exit_code;/);
        // nothing is written before those checks
        expect(set.indexOf('SELECT 117574')).toBeLessThan(set.indexOf('INSERT INTO `MemberConsents`'));
        // the signer is the token's user, never a value from the request
        expect(set).toMatch(/j\.`Given`, LEFT\(IFNULL\(j\.`Version`, ''\), 20\), _UserID, mybyname, IF\(mylevel = 'own', 'self', 'guardian'\)/);
        // a helper's refusal is a 403
        expect(FORBIDDEN_EXIT_CODES.has(117302)).toBe(true);
    });

    it('the notice and the rules can only be confirmed, never "revoked"', () => {
        expect(proc('Consents', 'MemberConsentSet')).toMatch(/\(j\.`Purpose` IN \('notice', 'rules'\) AND j\.`Given` <> 1\)/);
        expect([...REQUIRED_PURPOSES]).toEqual(['notice', 'rules']);
    });

    it('a helper reads no consents either, and every parent-side consent proc goes through MemberAccessCheck', () => {
        const mine = proc('Consents', 'MemberConsentsMine');
        expect(mine).toMatch(/IF mylevel = 'helper' THEN\s+SELECT 117302 AS exit_code;/);
        expect(mine).toMatch(/g\.`AdultUserID` = _UserID\s+AND g\.`EndedAt` IS NULL AND g\.`Level` = 'full'/);
        for (const name of ['MemberConsentSet', 'MemberConsentsMine', 'MemberRulesFileGet']) expect(proc('Consents', name)).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, myclub\);/);
        // the club's side asks the caller's role
        for (const name of ['ClubConsentsOverview', 'ClubMemberConsentsGet']) {
            expect(proc('Consents', name)).toMatch(/CALL `ClubAccessGet`\(/);
            expect(proc('Consents', name)).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code;/);
        }
    });

    it('on the form: a child that is picked must be the sender\'s as a GUARDIAN; a typed child needs mama, tata or skrbnik', () => {
        const create = proc('Signup', 'SignupRequestCreate');
        expect(create).toMatch(/CALL `PersonAccessCheck`\(_UserID, _PersonID, mylevel\);/);
        expect(create).toMatch(/IF mylevel <> 'full' THEN\s+SELECT 117302 AS exit_code;/);
        expect(create).toMatch(/IF myrelation NOT IN \('mother', 'father', 'legal_guardian'\) THEN\s+SELECT 117547 AS exit_code;/);
        // an account that is not verified signs nothing
        expect(create).toMatch(/u\.`UserID` = _UserID AND u\.`Activity` = 1 AND u\.`DeletedAt` IS NULL\) THEN\s+SELECT 117104 AS exit_code;/);
    });

    it('what is signed on the form: the notice and the rules are required; versions are stamped by the API; a switch left off is a "no" on record', () => {
        expect(signedOnForm(['photos_internal'], { Notice: 1, Rules: 0 }, 'v1')).toBeNull();
        expect(signedOnForm(['photos_internal'], { Notice: 0, Rules: 1 }, 'v1')).toBeNull();
        expect(signedOnForm(['photos_internal', 'social_media'], { Notice: 1, Rules: 1, Purposes: { photos_internal: 1, live_stream: 1 } }, 'v1')).toEqual([
            { Purpose: 'notice', Given: 1, Version: CONSENT_VERSIONS.notice },
            { Purpose: 'rules', Given: 1, Version: 'v1' },
            { Purpose: 'photos_internal', Given: 1, Version: CONSENT_VERSIONS.photos_internal },
            { Purpose: 'social_media', Given: 0, Version: CONSENT_VERSIONS.social_media },      // asked, not ticked
        ]);                                                                                      // live_stream: not asked, not recorded
        expect(versionFor('rules', 'v7')).toBe('v7');
        expect(versionFor('public_web', 'v7')).toBe(CONSENT_VERSIONS.public_web);
        // no DTO lets a client send a version
        const dto = readFileSync(join(API, 'src/modules/core/members/dto/signup.dto.ts'), 'utf8');
        expect(dto).not.toMatch(/^\s+(Text)?Version[!?]:/m);
        expect(proc('Signup', 'SignupRequestCreate')).toMatch(/WHERE j\.`Purpose` IN \('notice', 'rules'\) AND j\.`Given` = 1\) <> 2 THEN\s+SELECT 117570 AS exit_code;/);
    });
});

describe('THE REQUEST\'S STATES', () => {
    it('only an open request moves; a question and its answer leave it open; a decided one is final', () => {
        expect([...SIGNUP_STATUSES]).toEqual(['open', 'approved', 'refused', 'withdrawn']);
        expect([...SIGNUP_ACTIONS]).toEqual(['approve', 'refuse', 'question']);
        expect(nextSignupStatus('open', 'approve')).toBe('approved');
        expect(nextSignupStatus('open', 'refuse')).toBe('refused');
        expect(nextSignupStatus('open', 'withdraw')).toBe('withdrawn');
        expect(nextSignupStatus('open', 'question')).toBe('open');
        expect(nextSignupStatus('open', 'answer')).toBe('open');
        for (const s of ['approved', 'refused', 'withdrawn'] as const) {
            for (const a of ['approve', 'refuse', 'question', 'withdraw', 'answer'] as const) expect(nextSignupStatus(s, a)).toBeNull();
        }
        expect(table('226_SignupRequests.sql')).toMatch(/`Status`\s+enum\('open','approved','refused','withdrawn'\)/);
    });

    it('every proc that moves a request reads only an OPEN one', () => {
        expect(proc('Signup', 'ClubSignupRequestDecide')).toMatch(/FROM `SignupRequests` r WHERE r\.`RequestID` = _RequestID AND r\.`Status` = 'open' LIMIT 1;/);
        for (const name of ['SignupRequestWithdraw', 'SignupRequestAnswer']) {
            expect(proc('Signup', name)).toMatch(/WHERE r\.`RequestID` = _RequestID AND r\.`ByUserID` = _UserID AND r\.`Status` = 'open' LIMIT 1;/);   // and only the sender's own
        }
        const decide = proc('Signup', 'ClubSignupRequestDecide');
        expect(decide).toMatch(/SET `Status` = 'approved', `MemberID` = mymember/);
        expect(decide).toMatch(/SET `Status` = 'refused', `OibEnc` = NULL, `OibHash` = NULL/);
        // a question changes no status
        expect(decide).toMatch(/UPDATE `SignupRequests` SET `Question` = mytext, `QuestionAt` = NOW\(\), `QuestionByName` = mybyname WHERE `RequestID` = _RequestID;/);
        expect(decide).toMatch(/\(_Action IN \('refuse', 'question'\) AND mytext = ''\) THEN\s+SELECT 117576 AS exit_code;/);
        expect(proc('Signup', 'SignupRequestWithdraw')).toMatch(/SET `Status` = 'withdrawn', `DecidedAt` = NOW\(\), `OibEnc` = NULL, `OibHash` = NULL/);
    });

    it('AN APPROVAL: the next member number, today as the joining date, the group, claimed with the sender as guardian, the form\'s consents', () => {
        const decide = proc('Signup', 'ClubSignupRequestDecide');
        expect(decide).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code;/);
        expect(decide).toMatch(/CALL `ClubWriteCheck`\(myclub, mycode\);/);
        const tx = decide.slice(decide.indexOf('START TRANSACTION;'));
        expect(tx).toMatch(/CALL `MemberNumberNext`\(myclub, 0, myno\);/);
        expect(tx).toMatch(/VALUES \(myclub, myno, myname, mysurname, myenc, myhash, mybirth, mysex, myaddress, mypostal, mycity, CURDATE\(\), 'active', _UserID\);/);
        expect(tx).toMatch(/INSERT INTO `MemberGroups` \(`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`\) VALUES \(mymember, mygroup, CURDATE\(\), _UserID\);/);
        // the one place a record gets its person: made or matched, the sender as guardian
        expect(tx).toMatch(/CALL `MemberClaimApply`\(mymember, myasker, IF\(mywho = 'self', 'self', 'guardian'\), myrelation, mymatch, 0, myperson, mycode\);\s+IF mycode <> 0 THEN\s+ROLLBACK;/);
        expect(decide).not.toMatch(/INSERT INTO `Persons`|INSERT INTO `Guardians`/);
        // the consents: signed by the SENDER, at the time the form was sent, from the form's device
        expect(tx).toMatch(/LEFT\(IFNULL\(j\.`Version`, ''\), 20\), myasker, myaskername,\s+IF\(mywho = 'self', 'self', 'guardian'\), mysentat, mydevice, myapp, mylocale, 'signup', _RequestID/);
        // number, record, group, claim, consents, status: all inside the one transaction
        for (const step of ['MemberNumberNext', 'INSERT INTO `ClubMembers`', 'MemberClaimApply', 'INSERT INTO `MemberConsents`', "SET `Status` = 'approved'"]) {
            expect(tx.indexOf(step)).toBeGreaterThan(0);
            expect(tx.indexOf(step)).toBeLessThan(tx.indexOf('COMMIT;'));
        }
        // a duplicate OIB and a person who is a member already are refused before anything is written
        expect(decide.indexOf('SELECT 117503')).toBeLessThan(decide.indexOf('START TRANSACTION;'));
        expect(decide.indexOf('SELECT 117566')).toBeLessThan(decide.indexOf('START TRANSACTION;'));
    });

    it('the sender is told: an alert in the proc, a mail from the API; the board is told of a new request', () => {
        expect(proc('Signup', 'ClubSignupRequestDecide')).toMatch(/SELECT myasker, _UserID, mytype, _RequestID,/);
        expect(proc('Signup', 'SignupRequestCreate')).toMatch(/'signup_request', myclub,[\s\S]*?r\.`Role` IN \('president', 'secretary'\)/);
        // later tasks append (task 13: slip_new): the values keep their places
        expect(table('29_Notifications.sql')).toMatch(/'guardian_age18','signup_request','signup_decided','signup_question'(,'[a-z_0-9]+')*\) NOT NULL/);
        expect(MAIL_KINDS).toEqual(expect.arrayContaining(['signup_decided', 'signup_question']));
        const controller = readFileSync(join(API, 'src/modules/core/members/signup.controller.ts'), 'utf8');
        expect(controller).toMatch(/action: 'signup\.decide'/);
        for (const lang of ['hr', 'en'] as const) {
            const input = { clubName: 'NK <Primjer>', memberName: 'Luka Horvat', groupName: 'U11', text: 'Nema mjesta & <b>', appLink: 'http://x/klubovi' };
            expect(giveMeMailTemplateSignupDecided('approved', input, lang)).toContain('U11');
            const refused = giveMeMailTemplateSignupDecided('refused', input, lang);
            expect(refused).toContain('Nema mjesta &amp; &lt;b&gt;');      // what the secretary typed is escaped
            expect(refused).not.toContain('<b>');
            expect(giveMeMailTemplateSignupDecided('question', input, lang)).toContain('NK &lt;Primjer&gt;');
        }
    });

    it('NOTHING REACHES A PARENT WHILE THE CLUB IS IN SETUP: the form is public only in an active club, and an approval goes through the claim\'s check', () => {
        for (const name of ['SignupFormPublicGet', 'SignupRequestCreate']) expect(proc('Signup', name)).toMatch(/c\.`Status` = 'active' AND f\.`Open` = 1/);
        expect(proc('Claims', 'MemberClaimApply')).toMatch(/CALL `ClubSendCheck`\(myclub, 'parents', mycode\);/);
        // task 26: a closed club is lost to its members and parents (PLAN §3.1)
        expect(proc('Consents', 'MemberConsentsMine')).toMatch(/c\.`Status` IN \('active', 'paused'\)/);
    });
});

describe('THE AGE FILTER OF GROUPS', () => {
    const u9 = { GroupID: 1, Name: 'U9', BornFrom: '2018-01-01', BornTo: '2019-12-31' };
    const u11 = { GroupID: 2, Name: 'U11', BornFrom: '2016-01-01', BornTo: '2017-12-31' };
    const seniors = { GroupID: 3, Name: 'Seniori', BornFrom: null, BornTo: '2008-12-31' };
    const school = { GroupID: 4, Name: 'Škola', BornFrom: '2019-01-01', BornTo: null };
    const everybody = { GroupID: 5, Name: 'Rekreacija', BornFrom: null, BornTo: null };
    const all = [u9, u11, seniors, school, everybody];

    it('BornFrom <= birth <= BornTo; a missing limit is open; the ends are inside', () => {
        expect(groupFitsBirth(u11, '2016-06-15')).toBe(true);
        expect(groupFitsBirth(u11, '2016-01-01')).toBe(true);
        expect(groupFitsBirth(u11, '2017-12-31')).toBe(true);
        expect(groupFitsBirth(u11, '2015-12-31')).toBe(false);
        expect(groupFitsBirth(u11, '2018-01-01')).toBe(false);
        expect(groupFitsBirth(seniors, '1990-01-01')).toBe(true);
        expect(groupFitsBirth(seniors, '2009-01-01')).toBe(false);
        expect(groupFitsBirth(school, '2021-03-03')).toBe(true);
        expect(groupFitsBirth(school, '2018-12-31')).toBe(false);
        expect(groupFitsBirth(everybody, '1950-01-01')).toBe(true);
        expect(groupFitsBirth({ BornFrom: '2016-01-01T00:00:00.000Z', BornTo: null }, '2016-01-01')).toBe(true);   // a DATE as the driver sends it
    });

    it('the groups offered for a date of birth; none typed yet = all of them', () => {
        expect(groupsForBirth(all, '2019-05-05').map((g) => g.Name)).toEqual(['U9', 'Škola', 'Rekreacija']);
        expect(groupsForBirth(all, '2016-05-05').map((g) => g.Name)).toEqual(['U11', 'Rekreacija']);
        expect(groupsForBirth(all, '1980-05-05').map((g) => g.Name)).toEqual(['Seniori', 'Rekreacija']);
        expect(groupsForBirth(all, '').map((g) => g.Name)).toHaveLength(5);
        expect(groupsForBirth(all, null)).toHaveLength(5);
    });

    it('the proc refuses a group that takes no new members (117568) or is for another age (117569), and only offers open groups of the current season', () => {
        const create = proc('Signup', 'SignupRequestCreate');
        expect(create).toMatch(/WHERE g\.`GroupID` = mygroup AND g\.`ClubID` = myclub AND g\.`Active` = 1 AND g\.`TakesNewMembers` = 1 LIMIT 1;\s+IF mygroupok = 0 THEN\s+SELECT 117568 AS exit_code;/);
        expect(create).toMatch(/IF \(mybornfrom IS NOT NULL AND mybirth < mybornfrom\) OR \(mybornto IS NOT NULL AND mybirth > mybornto\) THEN\s+SELECT 117569 AS exit_code;/);
        for (const name of ['SignupFormPublicGet', 'ClubPublicPageGet']) {
            expect(proc('Signup', name)).toMatch(/INNER JOIN `Seasons` s ON s\.`SeasonID` = g\.`SeasonID` AND s\.`IsCurrent` = 1/);
            expect(proc('Signup', name)).toMatch(/g\.`Active` = 1 AND g\.`TakesNewMembers` = 1/);
        }
    });

    it('who is signed up how: a child under 18 by a guardian; "me" only of full age', () => {
        expect(signupWhoAllowed('child', '2015-05-05', TODAY)).toBe('ok');
        expect(signupWhoAllowed('child', '2008-11-12', TODAY)).toBe('adult');       // 18 today
        expect(signupWhoAllowed('child', '2008-11-13', TODAY)).toBe('ok');
        expect(signupWhoAllowed('child', null, TODAY)).toBe('noBirthDate');
        expect(signupWhoAllowed('child', '2027-01-01', TODAY)).toBe('noBirthDate');
        expect(signupWhoAllowed('self', '1990-01-01', TODAY)).toBe('ok');
        expect(signupWhoAllowed('self', '2010-03-03', TODAY)).toBe('minor');        // 16: the guardian signs up
        expect(signupWhoAllowed('self', '', TODAY)).toBe('noBirthDate');
        const create = proc('Signup', 'SignupRequestCreate');
        expect(create).toMatch(/TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) >= 18 THEN\s+SELECT 117564 AS exit_code;/);
        expect(create).toMatch(/TIMESTAMPDIFF\(YEAR, mybirth, CURDATE\(\)\) < 18 THEN\s+SELECT 117565 AS exit_code;/);
    });
});

describe('the club\'s form, its questions and the public page', () => {
    const questions = [
        { QuestionID: 1, Kind: 'text', Label: 'Prethodni klub', Options: null, Required: 0 },
        { QuestionID: 2, Kind: 'choice', Label: 'Veličina dresa', Options: '["S","M","L"]', Required: 1 },
        { QuestionID: 3, Kind: 'yesno', Label: 'Zna li plivati?', Options: null, Required: 1 },
    ];

    it('the answers are held to the form: required, a choice among its options, yes / no; each kept WITH ITS LABEL', () => {
        expect(checkAnswers(questions, [{ QuestionID: 2, Value: 'M' }, { QuestionID: 3, Value: 'yes' }, { QuestionID: 99, Value: 'x' }])).toEqual({
            ok: true, answers: [{ QuestionID: 2, Label: 'Veličina dresa', Kind: 'choice', Value: 'M' }, { QuestionID: 3, Label: 'Zna li plivati?', Kind: 'yesno', Value: 'yes' }],
        });
        expect(checkAnswers(questions, [{ QuestionID: 3, Value: 'no' }])).toEqual({ ok: false, reason: 'required' });
        expect(checkAnswers(questions, [{ QuestionID: 2, Value: '  ' }, { QuestionID: 3, Value: 'no' }])).toEqual({ ok: false, reason: 'required' });
        expect(checkAnswers(questions, [{ QuestionID: 2, Value: 'XXL' }, { QuestionID: 3, Value: 'no' }])).toEqual({ ok: false, reason: 'value' });
        expect(checkAnswers(questions, [{ QuestionID: 2, Value: 'S' }, { QuestionID: 3, Value: 'maybe' }])).toEqual({ ok: false, reason: 'value' });
        expect(checkAnswers([], [])).toEqual({ ok: true, answers: [] });
    });

    it('the DTOs', () => {
        const form = (o: object): string[] => codes(plainToInstance(SignupFormDto, o));
        expect(form({ Open: 1, Purposes: ['photos_internal', 'social_media'], Questions: [{ Kind: 'choice', Label: 'Dres', Options: ['S', 'M'], Required: true }] })).toEqual([]);
        expect(form({ Open: 1, Purposes: ['notice'] })).toContain('42101');                                  // the required two are not a club's choice
        expect(form({ Open: 1, Purposes: ['bogus'] })).toContain('42101');
        expect(form({ Open: 1, Purposes: [], Questions: [{ Kind: 'choice', Label: 'Dres', Options: ['S'] }] })).toContain('42102');
        expect(form({ Open: 1, Purposes: [], Questions: [{ Kind: 'text', Label: ' ' }] })).toContain('42102');
        expect(form({ Open: 1, Purposes: [], Questions: Array.from({ length: 21 }, () => ({ Kind: 'text', Label: 'x' })) })).toContain('42102');
        const req = (o: object): string[] => codes(plainToInstance(SignupRequestDto, o));
        const ok = { Who: 'child', Name: 'Luka', Surname: 'Horvat', BirthDate: '2016-05-05', Relation: 'mother', Consents: { Notice: 1, Rules: 1, Purposes: { photos_internal: 1 } } };
        expect(req(ok)).toEqual([]);
        expect(req({ Who: 'child', PersonID: 7, Consents: { Notice: true, Rules: true } })).toEqual([]);       // a picked child needs no name
        expect(req({ ...ok, Name: '' })).toContain('42103');
        expect(req({ ...ok, BirthDate: '5.5.2016.' })).toContain('42103');
        expect(req({ ...ok, Relation: 'grandmother' })).toContain('42103');                                  // a helper's relation signs nobody up
        expect(req({ ...ok, Oib: '12345678901' })).toContain('42073');
        expect(req({ ...ok, Oib: '' })).toEqual([]);
        expect(req({ ...ok, Contacts: [{ Name: 'Ivan', Relation: 'father', Email: 'nije-mail' }] })).toContain('42104');
        expect(req({ ...ok, Contacts: Array.from({ length: 4 }, () => ({ Name: 'Ivan', Relation: 'father' })) })).toContain('42104');
        expect(req({ ...ok, Consents: undefined })).toContain('42107');
        const set = (o: object): string[] => codes(plainToInstance(ConsentSetDto, o));
        expect(set({ Items: [{ Purpose: 'social_media', Given: false }] })).toEqual([]);
        expect(set({ Items: [] })).toContain('42107');
        expect(set({ Items: [{ Purpose: 'everything', Given: 1 }] })).toContain('42107');
        expect(set({ Items: [{ Purpose: 'social_media', Given: 2 }] })).toContain('42107');
        expect(codes(plainToInstance(SignupDecideDto, { Action: 'approve', GroupID: 3 }))).toEqual([]);
        expect(codes(plainToInstance(SignupDecideDto, { Action: 'delete' }))).toContain('42108');
    });

    it('the form is kept by the president or the secretary, through the status guard; the rules\' version is stamped when they change', () => {
        for (const name of ['ClubSignupFormSave', 'ClubSignupRulesFileSet']) {
            const p = proc('Signup', name);
            expect(p).toMatch(/IF mypres = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code;/);
            expect(p).toMatch(/CALL `ClubWriteCheck`\(_ClubID, mycode\);/);
            expect(p).toMatch(/DATE_FORMAT\(UTC_TIMESTAMP\(\), '%Y-%m-%d %H:%i:%s'\)/);
        }
        expect(proc('Signup', 'ClubSignupFormSave')).toMatch(/j\.`p` NOT IN \('photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names'\)/);
        expect(proc('Admin', 'S3ReferencedKeysGet')).toMatch(/'SignupForms\.RulesFileS3Key'/);
    });

    it('THE PUBLIC PAGE: off by default, "not found" unless the club is active with the page on, and NO PERSON in it', () => {
        expect(table('201_Clubs.sql')).toMatch(/`PublicPage`\s+tinyint\(1\) UNSIGNED NOT NULL DEFAULT '0'/);
        const page = proc('Signup', 'ClubPublicPageGet');
        expect(page).toMatch(/c\.`Status` = 'active' AND c\.`PublicPage` = 1 LIMIT 1;\s+IF IFNULL\(myclub, 0\) = 0 THEN\s+SELECT 117561 AS exit_code;/);
        // neither public proc reads a table that holds people
        for (const name of ['ClubPublicPageGet', 'SignupFormPublicGet', 'SignupPublicFileGet']) {
            const p = proc('Signup', name);
            for (const t of ['ClubMembers', 'Persons', 'Users', 'ClubRoles', 'Guardians', 'MemberContacts', 'MemberGroups', 'GroupCoaches', 'SignupRequests', 'MemberConsents']) {
                expect({ name, t, reads: p.includes('`' + t + '`') }).toEqual({ name, t, reads: false });
            }
            expect(p).not.toMatch(/IN\s+_UserID/);
        }
        // each part by its own switch
        expect(page).toMatch(/WHERE mysports = 1 AND/);
        expect(page).toMatch(/WHERE mygroups = 1 AND/);
        expect(page).toMatch(/IF\(mycontact = 1, c\.`ContactEmail`, ''\) AS `ContactEmail`/);
        expect(page).toMatch(/IF\(mylogo = 1 AND c\.`LogoS3Key` IS NOT NULL, 1, 0\) AS `HasLogo`/);
        // the controller answers a real 404 and its public routes are throttled
        const controller = readFileSync(join(API, 'src/modules/core/members/signup.controller.ts'), 'utf8');
        expect(controller).toMatch(/notFoundAs404\('117561', \(\) => this\.members\.clubPublicPage\(requestID, param\.Slug\)\)/);
        expect(controller).toMatch(/@UseGuards\(ThrottlerGuard\)\s+@Throttle\(/);
        expect(controller.match(/@Public\(\)/g)).toHaveLength(4);
    });

    it('the checklist\'s signupForm line is built: green when the form is open, and it never blocks', () => {
        const state = proc('Clubs', 'ClubChecklistState');
        expect(state).toMatch(/SET myform = IF\(EXISTS \(SELECT 1 FROM `SignupForms` f WHERE f\.`ClubID` = _ClubID AND f\.`Open` = 1\), 1, 0\);/);
        expect(state).toMatch(/JSON_OBJECT\('Ord', 9,\s+'Key', 'signupForm', 'Required', 0, 'Task', 0,\s+'Done', myform,/);
    });

    it('the request\'s OIB is never readable in the database and is cleared when the club does not take the person in', () => {
        const t = table('226_SignupRequests.sql');
        expect(t).toMatch(/`OibEnc`\s+varchar\(160\)/);
        expect(t).not.toMatch(/`Oib`\s/);
        const controller = readFileSync(join(API, 'src/modules/core/members/signup.controller.ts'), 'utf8');
        expect(controller).toMatch(/oibEnc = this\.crypto\.encrypt\(scope, body\.Oib\);/);
        expect(controller).toMatch(/const scope = memberOibScope\(clubID\);/);
        // the list never carries it; one request does, for the two roles
        expect(proc('Signup', 'ClubSignupRequestsList')).not.toMatch(/OibEnc/);
        expect(proc('Signup', 'SignupRequestsMine')).not.toMatch(/Oib/);
        expect(proc('Users', 'AdminUserErase')).toMatch(/`OibEnc` = NULL, `OibHash` = NULL, `PersonID` = NULL,[\s\S]*?WHERE `ByUserID` = _TargetUserID AND `Status` <> 'approved';/);
    });
});

describe('THE CONSENT TEXTS (common/legal/consentTexts.ts): drafts, one per purpose, with a version', () => {
    it('six optional purposes, one switch each, and the two that are required', () => {
        expect([...CONSENT_PURPOSES]).toEqual(['photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names']);
        expect([...ALL_PURPOSES]).toEqual(['notice', 'rules', ...CONSENT_PURPOSES]);
        // the same list in the table, in the form's default and in the procs
        expect(table('227_MemberConsents.sql')).toContain(`enum(${ENUM})`);
        expect(table('224_SignupForms.sql')).toContain(`DEFAULT '${CONSENT_PURPOSES.join(',')}'`);
    });

    it('every text exists in hr and en, names the club, and every optional one says it can be withdrawn and is not a condition', () => {
        const texts = allConsentTexts();
        expect(Object.keys(texts).sort()).toEqual(['notice', ...CONSENT_PURPOSES, ...VOTE_PURPOSES, ...VOLUNTEER_PURPOSES].sort());
        for (const [purpose, byLang] of Object.entries(texts)) {
            expect(CONSENT_VERSIONS[purpose as keyof typeof CONSENT_VERSIONS]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            for (const lang of ['hr', 'en'] as const) {
                const t = byLang[lang];
                expect(t.title.length).toBeGreaterThan(5);
                expect(t.body.length).toBeGreaterThanOrEqual(3);
                expect(t.body.join(' ')).toContain('{{club}}');
                if (purpose !== 'notice') expect(t.body[t.body.length - 1]).toMatch(lang === 'hr' ? /povući u bilo kojem trenutku[\s\S]*ne gubi članstvo/ : /withdraw this consent at any time[\s\S]*does not lose the membership/);
            }
        }
        // the notice says it is a legal obligation, not a consent
        expect(texts.notice.hr.body.join(' ')).toMatch(/članku 12\. Zakona o udrugama[\s\S]*zakonska obveza[\s\S]*a ne privola/);
        expect(CONSENT_TEXTS_DRAFT).toBe(true);
    });

    it('what a screen gets: the notice, the rules with THE CLUB\'S version, then only the purposes the club asks, with the club\'s name', () => {
        const out = consentTextsFor(['social_media', 'photos_internal'], 'hr', 'NK Primjer', '2026-11-12 10:00');
        expect(out.map((t) => t.Purpose)).toEqual(['notice', 'rules', 'photos_internal', 'social_media']);
        expect(out.map((t) => t.Required)).toEqual([1, 1, 0, 0]);
        expect(out[1].Version).toBe('2026-11-12 10:00');
        expect(out[2].Version).toBe(CONSENT_VERSIONS.photos_internal);
        expect(out[2].Body[0]).toContain('NK Primjer');
        expect(out[2].Body.join(' ')).not.toContain('{{club}}');
        expect(consentText('live_stream', 'en', 'NK X').Title).toBe('Live stream of matches');
    });
});

describe('the board\'s overview and its export', () => {
    const members: OverviewMember[] = [
        { MemberID: 1, MemberNo: 7, Name: 'Luka', Surname: 'Horvat', BirthDate: '2015-05-05', Groups: 'U11', CanSign: 1 },
        { MemberID: 2, MemberNo: 8, Name: '=Ema', Surname: 'Kovač', BirthDate: null, Groups: '', CanSign: 0 },
    ];
    const current: ConsentRow[] = [
        { ConsentID: 1, MemberID: 1, Purpose: 'notice', Given: 1, TextVersion: CONSENT_VERSIONS.notice, SignedAt: '2026-11-10 10:00:00', SignedByName: 'Ana Horvat' },
        { ConsentID: 2, MemberID: 1, Purpose: 'rules', Given: 1, TextVersion: 'whatever' },
        { ConsentID: 3, MemberID: 1, Purpose: 'photos_internal', Given: 1, TextVersion: CONSENT_VERSIONS.photos_internal, SignedAt: '2026-11-10 10:00:00' },
        { ConsentID: 4, MemberID: 1, Purpose: 'social_media', Given: 0, TextVersion: CONSENT_VERSIONS.social_media, SignedAt: '2026-11-12 08:00:00' },
    ];

    it('one row per member with every purpose\'s state; missing is counted; a record nobody claimed misses everything', () => {
        const rows = overviewRows(members, current, ['photos_internal', 'social_media'], '');
        expect(rows[0].States.map((s) => s.State)).toEqual(['given', 'given', 'given', 'refused']);
        expect(rows[0].Missing).toBe(0);
        expect(rows[1].Missing).toBe(4);
        expect(overviewTotals(rows)).toEqual([
            { Purpose: 'notice', Given: 1, Refused: 0, None: 1 }, { Purpose: 'rules', Given: 1, Refused: 0, None: 1 },
            { Purpose: 'photos_internal', Given: 1, Refused: 0, None: 1 }, { Purpose: 'social_media', Given: 0, Refused: 1, None: 1 },
        ]);
    });

    it('the Excel rows: da / ne / empty with the date, in Croatian', () => {
        const rows = overviewRows(members, current, ['photos_internal', 'social_media'], '');
        const cells = consentsCells({ clubName: 'NK Primjer', groupName: 'U11', printedOn: TODAY, purposes: ['notice', 'rules', 'photos_internal', 'social_media'], rows, draft: true });
        expect(cells.header).toEqual(['Čl. br.', 'Prezime i ime', 'Datum rođenja', 'Grupe', 'Može potpisati', 'Obavijest o obradi', 'Datum', 'Pravila kluba', 'Datum',
            'Fotografije unutar kluba', 'Datum', 'Društvene mreže', 'Datum', 'Nedostaje']);
        expect(cells.rows[0]).toEqual(['7', 'Horvat Luka', '05.05.2015.', 'U11', 'da', 'da', '10.11.2026.', 'da', '', 'da', '10.11.2026.', 'ne', '12.11.2026.', '0']);
        expect(cells.rows[1].slice(4)).toEqual(['ne', '', '', '', '', '', '', '', '', '4']);
    });

    it('the overview and the export are the president\'s and the secretary\'s, and the export is audited', () => {
        const controller = readFileSync(join(API, 'src/modules/core/members/consents.controller.ts'), 'utf8');
        expect(controller).toMatch(/action: 'consents\.export', targetType: 'club'/);
        // every text cell of the file goes through safeCell
        expect(readFileSync(join(API, 'src/modules/core/members/consentsExport.ts'), 'utf8')).toMatch(/value: safeCell\(v\), type: String/);
    });
});
