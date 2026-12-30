import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { execFileSync } from 'child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readSheet } from 'read-excel-file/node';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { PdfService } from '../../../common/pdf/pdf.service';
import { type AudienceWorld, type WriterFacts } from '../clubAnnouncements/announcementRules';
import { SWEPT_PREFIXES } from '../storage/s3Sweep';
import {
    decisionFileKey, decisionLabel, decisionReader, decisionVisible, gapless, replaceOk, replacedText, replacesText, sessionDateOk,
} from './decisionRules';
import { renderPollXlsx, renderRegisterPdf, renderRegisterXlsx } from './glasExport';
import {
    POLL_NOTICE, answerCode, closesAtUtc, namesVisible, optionPercent, optionsOk, pollAccess, pollAlertText, pollAudience, pollMayAsk,
    questionOk, resultsVisible,
} from './pollRules';
import { DecisionCreateDto, PollAnswerDto, PollCreateDto } from './dto';

/**
 * GLAS KLUBA, FIRST STEP (task 24; PLAN §4.15, §9 question 27): the rules' pure twins (pollRules.ts, decisionRules.ts) on their
 * cases, and THE PROCS HELD TO THEM BY READING THEIR SQL (no database here: glas.db.spec.ts runs them on the local database --
 * the counter under parallel inserts, one answer per account, the tables of an anonymous poll, visibility; bin/e2eTask24.sh the
 * flow through the API). One describe per thing the task names.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const procOf = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const glasProcs = (): Array<{ name: string; sql: string }> => readdirSync(join(API, 'mysql/proc/Glas'))
    .filter((f) => f.endsWith('.sql')).map((f) => ({ name: f.replace(/\.sql$/, ''), sql: procOf('Glas', f.replace(/\.sql$/, '')) }));
/** Every proc of the schema, comments stripped. */
const allProcs = (): Array<{ name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'), { withFileTypes: true })
    .filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ name: f.replace(/\.sql$/, ''), sql: procOf(d.name, f.replace(/\.sql$/, '')) })));
const table = (file: string): string => readFileSync(join(API, 'mysql/tables', file), 'utf8');
const columnsOf = (file: string): string[] => [...table(file).matchAll(/^\s+`(\w+)`\s+(?:int|tinyint|smallint|varchar|text|enum|set|json|datetime|date|bigint)/gm)].map((m) => m[1]);
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o, { whitelist: true, forbidNonWhitelisted: true }) as VErr[]).flatMap(flat);

/** The demo's small club (as announcements.spec.ts): U9 (1), U11 (2), U13 (3). */
const world = (): AudienceWorld => ({
    clubID: 1,
    members: [
        { MemberID: 6, PersonID: 16, Name: 'Luka', Surname: 'Horvat', Left: false },
        { MemberID: 7, PersonID: 17, Name: 'Ema', Surname: 'Kovač', Left: false },
        { MemberID: 8, PersonID: 18, Name: 'Filip', Surname: 'Kovač', Left: false },
        { MemberID: 9, PersonID: 19, Name: 'Dino', Surname: 'Marić', Left: false },
        { MemberID: 27, PersonID: null, Name: 'Leon', Surname: 'Božić', Left: false },
    ],
    groups: [{ GroupID: 1, SectionID: 1, Current: true }, { GroupID: 2, SectionID: 1, Current: true }, { GroupID: 3, SectionID: 1, Current: true }],
    stays: [{ MemberID: 6, GroupID: 2 }, { MemberID: 7, GroupID: 2 }, { MemberID: 8, GroupID: 1 }, { MemberID: 9, GroupID: 3 }, { MemberID: 27, GroupID: 2 }],
    guardians: [
        { ChildPersonID: 16, AdultUserID: 6, Level: 'full', Relation: 'mother' },
        { ChildPersonID: 16, AdultUserID: 13, Level: 'full', Relation: 'father' },
        { ChildPersonID: 16, AdultUserID: 2, Level: 'helper', Relation: 'grandmother' },
        { ChildPersonID: 17, AdultUserID: 7, Level: 'full', Relation: 'mother' },
        { ChildPersonID: 18, AdultUserID: 7, Level: 'full', Relation: 'mother' },
        // a grandmother who is a helper of Ema but the legal guardian of Filip
        { ChildPersonID: 17, AdultUserID: 20, Level: 'helper', Relation: 'grandmother' },
        { ChildPersonID: 18, AdultUserID: 20, Level: 'full', Relation: 'legal_guardian' },
        { ChildPersonID: 19, AdultUserID: 9, Level: 'full', Relation: 'mother' },
    ],
    personAccounts: [{ PersonID: 19, UserID: 5 }],
    contacts: [{ ContactID: 31, MemberID: 27, Relation: 'mother', Email: 'leon.mama@x.hr', UserID: null }],
    roles: [
        { ClubRoleID: 1, UserID: 10, Role: 'president' }, { ClubRoleID: 2, UserID: 12, Role: 'secretary' }, { ClubRoleID: 3, UserID: 15, Role: 'treasurer' },
        { ClubRoleID: 4, UserID: 3, Role: 'coach' },
    ],
    groupCoaches: [{ GroupID: 1, ClubRoleID: 4 }, { GroupID: 2, ClubRoleID: 4 }],
    users: [2, 3, 5, 6, 7, 9, 10, 12, 13, 15, 20].map((id) => ({ UserID: id, Email: `u${String(id)}@x.hr`, Usable: true })),
    accountEmails: new Set<string>(),
    prefs: [{ UserID: 13, PushOn: false, EmailOn: true }],
});
const clubAll = { scope: 'club' as const, sectionIDs: [], groupIDs: [], toParents: true, toPlayers: true, toCoaches: false, toBoard: false };

describe('EVERY POLL IS ADVISORY: "Anketa: savjetodavno, nije odluka kluba" on the poll, its alert and its results', () => {
    it('the notice is the plan\'s words, in both languages; the alert puts it FIRST so it is never cut', () => {
        expect(POLL_NOTICE.hr).toBe('Anketa: savjetodavno, nije odluka kluba');
        expect(POLL_NOTICE.en).toBe('Poll: advisory, not a decision of the club');
        const long = pollAlertText(5, 'NK Primjer', 'x'.repeat(400));
        expect(long.startsWith(POLL_NOTICE.hr)).toBe(true);
        expect(long.length).toBe(255);
        expect(pollAlertText(1, 'NK Primjer', ' Datum skupštine? ')).toBe('Poll: advisory, not a decision of the club · NK Primjer: Datum skupštine?');
    });
    it('ClubPollCreate writes the alert with the notice first, in the receiver\'s language (the twin\'s format)', () => {
        const sql = procOf('Glas', 'ClubPollCreate');
        expect(sql).toContain("IF(a.`LangID` = 1, 'Poll: advisory, not a decision of the club', 'Anketa: savjetodavno, nije odluka kluba')");
        expect(sql).toMatch(/' · ', IFNULL\(myclubname, ''\), ': ', TRIM\(_Question\)\), 255\)/);
    });
    it('every front end says it: the shared, app and console texts carry the sentence; the API sends `notice` with every poll answer', () => {
        for (const f of ['app/HR.json', 'srv/HR.json']) {
            expect(readFileSync(join(API, '../app/src/assets/i18n', f), 'utf8')).toContain(POLL_NOTICE.hr);
        }
        for (const f of ['app/EN.json', 'srv/EN.json']) {
            expect(readFileSync(join(API, '../app/src/assets/i18n', f), 'utf8')).toContain(POLL_NOTICE.en);
        }
        const ctl = readFileSync(join(__dirname, 'polls.controller.ts'), 'utf8');
        expect((ctl.match(/notice: POLL_NOTICE/g) ?? []).length).toBeGreaterThanOrEqual(3);
    });
    it('the results\' Excel carries the notice on top', async () => {
        const buf = await renderPollXlsx({
            poll: { ClubName: 'NK Primjer', Question: 'Termin?', AuthorName: 'Tajnica', CreatedAt: '2026-11-13T09:00:00Z', ClosesAt: '2026-11-20T18:00:00Z', IsClosed: 1, Anonymous: 1, Multiple: 0 },
            options: [{ OptionID: 1, Label: 'Utorak', Votes: 3 }, { OptionID: 2, Label: '=Srijeda', Votes: 1 }], counts: { Answered: 4, Recipients: 9 }, people: null, targets: [], lang: 'hr',
        });
        const rows = await readSheet(buf);
        expect(rows[1][0]).toBe(POLL_NOTICE.hr);
        expect(rows.some((r) => r[0] === 'Utorak' && r[1] === 3 && r[2] === 75)).toBe(true);
        expect(rows.some((r) => r[0] === "'=Srijeda")).toBe(true);           // escaped (PLAN §5.12)
    });
});

describe('WHO ASKS WHOM AND WHO IT REACHES: the announcements\' rule, without helpers and typed contacts, ONE ROW PER ACCOUNT', () => {
    const facts = (roles: string[]): WriterFacts => ({ roles: new Set(roles), coachGroupIDs: new Set([2]), clubSectionIDs: new Set([1]), clubGroupIDs: new Set([1, 2, 3]), status: 'active' });
    it('pollMayAsk: the board anyone; a coach own groups (117962); the treasurer nobody (117961); setup 117009', () => {
        expect(pollMayAsk(facts(['secretary']), clubAll, true).code).toBe(0);
        expect(pollMayAsk(facts(['coach']), clubAll, true).code).toBe(117962);
        expect(pollMayAsk(facts(['coach']), { ...clubAll, scope: 'groups', groupIDs: [2] }, true).code).toBe(0);
        expect(pollMayAsk(facts(['coach']), { ...clubAll, scope: 'groups', groupIDs: [3] }, true).code).toBe(117962);
        expect(pollMayAsk(facts(['treasurer']), clubAll, true).code).toBe(117961);
        expect(pollMayAsk({ ...facts(['president']), status: 'setup' }, clubAll, true).code).toBe(117009);
        expect(pollMayAsk(facts([]), clubAll, false).code).toBe(117001);
        // the proc is the announcements' check with the codes mapped -- one rule, never two
        expect(procOf('Glas', 'PollWriteCheck')).toContain('CALL `ClubAnnouncementWriteCheck`');
        expect(procOf('Glas', 'PollAudienceFill')).toContain('CALL `ClubAnnouncementAudienceFill`');
    });
    it('ONE ANSWER PER ACCOUNT: the mother of Ema and Filip is ONE recipient with both children; the grandmother (helper) gets nothing; the typed contact nothing', () => {
        const rows = pollAudience(world(), 12, clubAll);
        expect(rows.map((r) => r.UserID)).toEqual([5, 6, 7, 9, 13, 20]);
        const mama = rows.find((r) => r.UserID === 7);
        expect(mama?.Kinds).toEqual(['parent']);
        expect(mama?.Via.map((v) => v.Name).sort()).toEqual(['Ema Kovač', 'Filip Kovač']);
        expect(rows.some((r) => r.UserID === 2)).toBe(false);                       // pratnja do not get polls (PLAN §2.1)
        // a helper of one child who is the full guardian of another keeps that child only
        expect(rows.find((r) => r.UserID === 20)?.Via.map((v) => v.Name)).toEqual(['Filip Kovač']);
        expect(rows.find((r) => r.UserID === 5)?.Kinds).toEqual(['player']);
        expect(rows.find((r) => r.UserID === 13)?.Push).toBe(false);                // the person's switch for the club
    });
    it('PollAudienceFill drops helpers and contacts, groups by account (the primary key is the account)', () => {
        const sql = procOf('Glas', 'PollAudienceFill');
        expect(sql).toContain("DELETE FROM `tmpAnnRaw` WHERE `Kind` IN ('helper', 'contact') OR `UserID` = 0");
        expect(sql).toMatch(/`UserID`\s+int\(11\) UNSIGNED NOT NULL PRIMARY KEY/);
        expect(table('304_PollRecipients.sql')).toContain('UNIQUE KEY `UK_PollRecipients_User` (`PollID`, `UserID`)');
    });
});

describe('ONE ANSWER PER ACCOUNT, final (PollAnswerSet is the ONE writer)', () => {
    const base = { isRecipient: true, answered: false, closed: false, writeCode: 0, multiple: false, pollOptionIDs: [1, 2, 3], chosen: [2] };
    it('answerCode: the proc\'s order -- not asked 117966, answered 117969, closed 117968, the club, the options 117970', () => {
        expect(answerCode(base)).toBe(0);
        expect(answerCode({ ...base, isRecipient: false })).toBe(117966);
        expect(answerCode({ ...base, answered: true })).toBe(117969);
        expect(answerCode({ ...base, closed: true })).toBe(117968);
        expect(answerCode({ ...base, writeCode: 117004 })).toBe(117004);
        expect(answerCode({ ...base, chosen: [] })).toBe(117970);
        expect(answerCode({ ...base, chosen: [1, 2] })).toBe(117970);
        expect(answerCode({ ...base, multiple: true, chosen: [1, 2] })).toBe(0);
        expect(answerCode({ ...base, multiple: true, chosen: [1, 1] })).toBe(117970);
        expect(answerCode({ ...base, chosen: [9] })).toBe(117970);
    });
    it('the recipient row is LOCKED and its AnsweredAt checked inside the transaction; a second answer is 117969', () => {
        const sql = procOf('Glas', 'PollAnswerSet');
        const tx = sql.indexOf('START TRANSACTION');
        const lock = sql.indexOf('FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` = _UserID LIMIT 1 FOR UPDATE');
        expect(tx).toBeGreaterThan(0);
        expect(lock).toBeGreaterThan(tx);
        expect(sql.indexOf('IF myansweredat IS NOT NULL THEN', lock)).toBeGreaterThan(lock);
        expect(sql).toContain('SELECT 117969 AS exit_code');
    });
    it('NO OTHER PROC writes an answer: PollAnswers, the tally, AnsweredAt (the erase only clears ids)', () => {
        for (const p of allProcs()) {
            const s = p.sql;
            if (p.name !== 'PollAnswerSet') {
                expect({ p: p.name, w: /INSERT\s+(IGNORE\s+)?INTO\s+`PollAnswers`/i.test(s) }).toEqual({ p: p.name, w: false });
                expect({ p: p.name, w: /UPDATE\s+`PollOptions`/i.test(s) }).toEqual({ p: p.name, w: false });
                expect({ p: p.name, w: /UPDATE\s+`PollRecipients`[^;]*`AnsweredAt`\s*=/i.test(s) }).toEqual({ p: p.name, w: false });
            }
            if (p.name !== 'PollAnswerSet' && p.name !== 'AdminUserErase') {
                expect({ p: p.name, w: /UPDATE\s+`(PollRecipients|PollAnswers)`/i.test(s) }).toEqual({ p: p.name, w: false });
            }
            expect({ p: p.name, w: /DELETE\s+FROM\s+`(Polls|PollOptions|PollRecipients|PollAnswers|PollTargets)`/i.test(s) }).toEqual({ p: p.name, w: false });
        }
    });
    it('the DTO takes a list of option ids, 1..10', () => {
        expect(codes(plainToInstance(PollAnswerDto, { OptionIDs: [3] }))).toEqual([]);
        expect(codes(plainToInstance(PollAnswerDto, { OptionIDs: [] }))).toContain('42191');
        expect(codes(plainToInstance(PollAnswerDto, { OptionIDs: ['x'] }))).toContain('42191');
    });
});

describe('ANONYMITY IN THE TABLES: an anonymous poll stores no link an admin could read back', () => {
    it('no table links an account to an option except PollAnswers -- and an anonymous poll never writes PollAnswers', () => {
        expect(columnsOf('304_PollRecipients.sql')).not.toContain('OptionID');
        expect(columnsOf('303_PollOptions.sql')).not.toContain('UserID');
        expect(columnsOf('303_PollOptions.sql')).toContain('Votes');
        const sql = procOf('Glas', 'PollAnswerSet');
        // the only INSERT INTO PollAnswers sits inside IF myanon = 0
        const ifAt = sql.indexOf('IF myanon = 0 THEN');
        const ins = sql.indexOf('INSERT INTO `PollAnswers`');
        const endIf = sql.indexOf('END IF;', ins);
        expect(ifAt).toBeGreaterThan(0);
        expect(ins).toBeGreaterThan(ifAt);
        expect(sql.slice(ifAt, endIf)).not.toMatch(/END IF;/);
        expect((sql.match(/INSERT INTO `PollAnswers`/g) ?? []).length).toBe(1);
    });
    it('nobody reads who chose what of an anonymous poll: PollGet\'s people only for a manager of a NAMED poll; not even who answered', () => {
        const sql = procOf('Glas', 'PollGet');
        expect(sql).toContain("IF mymgr = 1 AND myanon = 0 THEN");
        expect(sql).toContain("IF(myanon = 1, '', IFNULL((SELECT GROUP_CONCAT(a.`OptionID`");
        expect(namesVisible({ isManager: true, anonymous: true })).toBe(false);
        expect(namesVisible({ isManager: true, anonymous: false })).toBe(true);
        expect(namesVisible({ isManager: false, anonymous: false })).toBe(false);
        // the person's own export: no choice for an anonymous poll, none in our admin's copy
        const exp = procOf('Users', 'UserDataExportGet');
        expect(exp).toContain("IF(p.`Anonymous` = 1 OR IFNULL(_ForStaff, 0) = 1, NULL,");
        // no Admin* proc reads the answers
        for (const p of allProcs().filter((x) => x.name.startsWith('Admin') && x.name !== 'AdminUserErase')) {
            expect({ p: p.name, r: /`PollAnswers`|`PollRecipients`/.test(p.sql) }).toEqual({ p: p.name, r: false });
        }
    });
    it('the controller never logs nor audits an answer (no request body is logged; poll.create / close / export only)', () => {
        const ctl = readFileSync(join(__dirname, 'polls.controller.ts'), 'utf8');
        expect(ctl).not.toMatch(/action: 'poll\.answer'/);
        expect(ctl).not.toMatch(/logger\.\w+\([^)]*OptionIDs/);
    });
});

describe('RESULTS: after answering or after closing; a manager all along', () => {
    it('resultsVisible / pollAccess', () => {
        expect(resultsVisible({ isManager: true, isClosed: false, resultsWhen: 'closed', answered: false })).toBe(true);
        expect(resultsVisible({ isManager: false, isClosed: false, resultsWhen: 'closed', answered: true })).toBe(false);
        expect(resultsVisible({ isManager: false, isClosed: true, resultsWhen: 'closed', answered: false })).toBe(true);
        expect(resultsVisible({ isManager: false, isClosed: false, resultsWhen: 'answered', answered: true })).toBe(true);
        expect(resultsVisible({ isManager: false, isClosed: false, resultsWhen: 'answered', answered: false })).toBe(false);
        expect(pollAccess({ isRecipient: false, isManager: false })).toEqual({ read: false, manage: false });
        expect(pollAccess({ isRecipient: true, isManager: false })).toEqual({ read: true, manage: false });
        expect(procOf('Glas', 'PollGet')).toContain("SET myvisible = IF(mymgr = 1 OR myclosed = 1 OR (mywhen = 'answered' AND myansweredat IS NOT NULL), 1, 0);");
        expect(procOf('Glas', 'PollGet')).toContain('IF(myvisible = 1, o.`Votes`, NULL) AS `Votes`');
        expect(optionPercent(1, 3)).toBe(33);
        expect(optionPercent(2, 3)).toBe(67);
        expect(optionPercent(0, 0)).toBeNull();
    });
});

describe('A NEW POLL\'S BODY', () => {
    it('question, options, closing time', () => {
        expect(questionOk('Termin?')).toBe(true);
        expect(questionOk('ab')).toBe(false);
        expect(questionOk('a\nb c')).toBe(false);
        expect(optionsOk(['Da', 'Ne'])).toBe(true);
        expect(optionsOk(['Da'])).toBe(false);
        expect(optionsOk(['Da', ' da '])).toBe(false);
        expect(optionsOk(Array.from({ length: 11 }, (_, i) => `O${String(i)}`))).toBe(false);
        expect(optionsOk(['Da', 'x'.repeat(121)])).toBe(false);
        const now = new Date('2026-11-13T10:00:00Z');
        expect(closesAtUtc('2026-11-20T17:00:00.000Z', now)).toBe('2026-11-20 17:00:00');
        expect(closesAtUtc('2026-11-20T18:00:00+01:00', now)).toBe('2026-11-20 17:00:00');
        expect(closesAtUtc('2026-11-13T10:01:00Z', now)).toBeNull();          // under 5 minutes
        expect(closesAtUtc('2027-03-01T10:00:00Z', now)).toBeNull();          // over 90 days
        expect(closesAtUtc('2026-11-20 17:00', now)).toBeNull();              // no zone
        const ok = { Question: 'Termin?', Options: ['Utorak', 'Srijeda'], ResultsWhen: 'closed', ClosesAt: '2026-11-20T17:00:00Z', Scope: 'club', ToParents: '1' };
        expect(codes(plainToInstance(PollCreateDto, ok))).toEqual([]);
        expect(codes(plainToInstance(PollCreateDto, { ...ok, ResultsWhen: 'never' }))).toContain('42190');
        expect(codes(plainToInstance(PollCreateDto, { ...ok, Options: ['a'] }))).toContain('42189');
        expect(codes(plainToInstance(PollCreateDto, { ...ok, Scope: 'world' }))).toContain('42187');
    });
});

describe('THE COUNTER: the next number of the year, no gaps (DecisionNumberNext is the ONE place)', () => {
    it('only DecisionNumberNext writes DecisionCounters; ClubDecisionCreate calls it INSIDE its transaction, before the insert', () => {
        for (const p of allProcs()) {
            if (p.name === 'DecisionNumberNext') continue;
            expect({ p: p.name, w: /(INSERT\s+(IGNORE\s+)?INTO|UPDATE|DELETE\s+FROM)\s+`DecisionCounters`/i.test(p.sql) }).toEqual({ p: p.name, w: false });
        }
        expect(procOf('Glas', 'DecisionNumberNext')).toContain('ON DUPLICATE KEY UPDATE `LastNumber` = `LastNumber` + 1');
        const sql = procOf('Glas', 'ClubDecisionCreate');
        const tx = sql.indexOf('START TRANSACTION');
        const n = sql.indexOf('CALL `DecisionNumberNext`(_ClubID, myyear, myno)');
        const ins = sql.indexOf('INSERT INTO `Decisions`');
        const commit = sql.indexOf('COMMIT;');
        expect(tx).toBeGreaterThan(0);
        expect(n).toBeGreaterThan(tx);
        expect(ins).toBeGreaterThan(n);
        expect(commit).toBeGreaterThan(ins);
        // the year is the decision's day's
        expect(sql).toContain('SET myyear = YEAR(_SessionDate);');
        expect(table('306_Decisions.sql')).toContain('UNIQUE KEY `UK_Decisions_Number` (`ClubID`, `Year`, `Number`)');
    });
    it('the label and gapless()', () => {
        expect(decisionLabel(7, 2027)).toBe('7/2027');
        expect(gapless([3, 1, 2])).toBe(true);
        expect(gapless([1, 3])).toBe(false);
        expect(gapless([1, 1, 2])).toBe(false);
    });
});

describe('A DECISION CANNOT BE UPDATED: no proc changes or deletes one; a correction is a new decision that names it', () => {
    it('no proc UPDATEs or DELETEs Decisions / DecisionFiles -- only AdminUserErase clears the person\'s id (and, task 26, puts "Bivši korisnik" for who entered it)', () => {
        for (const p of allProcs()) {
            const ups = [...p.sql.matchAll(/UPDATE\s+`(Decisions|DecisionFiles)`\s+SET\s+([^;]+);/gi)].map((m) => `${m[1]}: ${m[2].trim()}`);
            if (p.name === 'AdminUserErase') {
                expect(ups).toEqual([
                    'DecisionFiles: `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID',
                    'Decisions: `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID',
                    'Decisions: `EnteredByUserID` = NULL WHERE `EnteredByUserID` = _TargetUserID',
                    'DecisionFiles: `AddedByUserID` = NULL WHERE `AddedByUserID` = _TargetUserID',
                ]);
            } else {
                expect({ p: p.name, ups }).toEqual({ p: p.name, ups: [] });
            }
            expect({ p: p.name, d: /DELETE\s+(\w+\s+)?FROM\s+`(Decisions|DecisionFiles)`/i.test(p.sql) }).toEqual({ p: p.name, d: false });
            expect({ p: p.name, u: /UPDATE\s+`Decisions`\s+\w+\s+(INNER|LEFT)?\s*JOIN/i.test(p.sql) }).toEqual({ p: p.name, u: false });
        }
    });
    it('"zamijenjena odlukom 9/2027" is read from the NEWER row (ReplacesDecisionID): the old one is never touched; one replacement each', () => {
        expect(procOf('Glas', 'ClubDecisionsList')).toContain('LEFT JOIN `Decisions` n ON n.`ReplacesDecisionID` = d.`DecisionID`');
        expect(procOf('Glas', 'DecisionGet')).toContain('WHERE n.`ReplacesDecisionID` = _DecisionID');
        expect(table('306_Decisions.sql')).toContain('UNIQUE KEY `UK_Decisions_Replaces` (`ReplacesDecisionID`)');
        expect(replacedText('correction', '9/2027')).toBe('zamijenjena odlukom 9/2027');
        expect(replacedText('repeal', '9/2027')).toBe('stavljena izvan snage odlukom 9/2027');
        expect(replacesText('correction', '3/2027')).toBe('ispravlja odluku 3/2027');
        expect(replacesText('repeal', '3/2027', 'en')).toBe('repeals decision 3/2027');
        expect(replaceOk(0, '')).toBe(true);
        expect(replaceOk(5, 'correction')).toBe(true);
        expect(replaceOk(5, '')).toBe(false);
        expect(replaceOk(0, 'repeal')).toBe(false);
    });
    it('the API refuses an edit and a delete with 117979, audited as decision.edit (the routes call no proc)', () => {
        const ctl = readFileSync(join(__dirname, 'decisions.controller.ts'), 'utf8');
        const put = ctl.slice(ctl.indexOf("@Put('/decisions/:DecisionID')"), ctl.indexOf("@Delete('/decisions/:DecisionID')"));
        const del = ctl.slice(ctl.indexOf("@Delete('/decisions/:DecisionID')"), ctl.indexOf('private async refuseChange'));
        for (const route of [put, del]) {
            expect(route).toContain('await this.refuseChange(requestID, uid(res), p.DecisionID);');
            expect(route).not.toContain('this.glas.');
        }
        const refuse = ctl.slice(ctl.indexOf('private async refuseChange'), ctl.indexOf("@Get('/decisions/:DecisionID/files/:FileID')"));
        expect(refuse).toContain("action: 'decision.edit'");
        expect(refuse).toContain("throw new HttpException('117979', HttpStatus.NOT_ACCEPTABLE);");
        // and no route of the module changes a decision's fields
        expect(ctl).not.toMatch(/@Patch\(/);
    });
    it('the files are append-only and swept under decisions/<ClubID>/', () => {
        expect(decisionFileKey(4, 'u', 'pdf')).toBe('decisions/4/u.pdf');
        expect(SWEPT_PREFIXES).toContain('decisions/');
        expect(procOf('Admin', 'S3ReferencedKeysGet')).toContain('DecisionFiles.S3Key');
    });
    it('the DTO: body, visibility, the day, the replacement kind', () => {
        const ok = { Body: 'board', SessionDate: '2026-11-12', Title: 'Članarina 2027', Text: 'Članarina iznosi 30 €.', Visibility: 'members' };
        expect(codes(plainToInstance(DecisionCreateDto, ok))).toEqual([]);
        expect(codes(plainToInstance(DecisionCreateDto, { ...ok, Body: 'king' }))).toContain('42192');
        expect(codes(plainToInstance(DecisionCreateDto, { ...ok, SessionDate: '12.11.2026' }))).toContain('42194');
        expect(codes(plainToInstance(DecisionCreateDto, { ...ok, ReplaceKind: 'undo' }))).toContain('42192');
        expect(sessionDateOk('2026-11-13', '2026-11-13')).toBe(true);
        expect(sessionDateOk('2026-11-14', '2026-11-13')).toBe(false);
        expect(sessionDateOk('1990-01-01', '2026-11-13')).toBe(false);
        expect(sessionDateOk('2026-02-30', '2026-11-13')).toBe(false);
    });
});

describe('VISIBILITY: the board every decision; staff, a member and a member\'s FULL guardian the published ones; a helper nothing', () => {
    const f = (roles: string[], ownMember = false, fullGuardian = false, clubStatus = 'active') => decisionReader({ roles: new Set(roles), ownMember, fullGuardian, clubStatus });
    it('decisionReader / decisionVisible', () => {
        expect(f(['treasurer'])).toEqual({ code: 0, board: true, enter: false });
        expect(f(['secretary'])).toEqual({ code: 0, board: true, enter: true });
        expect(f(['coach'])).toEqual({ code: 0, board: false, enter: false });
        expect(f([], true)).toEqual({ code: 0, board: false, enter: false });
        expect(f([], false, true)).toEqual({ code: 0, board: false, enter: false });
        expect(f([]).code).toBe(117001);                                      // a helper's link counts for nothing: the caller passes fullGuardian false
        expect(f([], true, false, 'setup').code).toBe(117001);               // nothing to members in setup
        expect(f(['president'], false, false, 'setup').code).toBe(0);
        expect(decisionVisible(false, 'board')).toBe(false);
        expect(decisionVisible(false, 'members')).toBe(true);
        expect(decisionVisible(true, 'board')).toBe(true);
    });
    it('DecisionAccess counts only a FULL guardian\'s link and an active / paused / closed club; every reading proc applies Visibility', () => {
        const acc = procOf('Glas', 'DecisionAccess');
        expect(acc).toContain("g.`EndedAt` IS NULL AND g.`Level` = 'full'");
        expect(acc).toContain("mystatus IN ('active', 'paused')");
        for (const name of ['ClubDecisionsList', 'DecisionsMine']) expect(procOf('Glas', name)).toMatch(/OR d\.`Visibility` = 'members'/);
        for (const name of ['DecisionGet', 'DecisionFileGet']) expect(procOf('Glas', name)).toContain("(myboard = 0 AND myvis <> 'members')");
        expect(procOf('Glas', 'DecisionsMine')).toContain("g.`Level` = 'full'");
        // a reader learns only the NUMBER of a board-only decision a published one names
        expect(procOf('Glas', 'DecisionGet')).toContain("IF(myboard = 1 OR o.`Visibility` = 'members', o.`Title`, '') AS `Title`");
    });
    it('the 403s', () => {
        for (const c of [117961, 117962, 117966, 117967, 117976, 117977, 117978, 117987]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [117968, 117969, 117970, 117979, 117981]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });
});

describe('THE REGISTER AS PDF AND EXCEL (Uprava)', () => {
    const club = { ShortName: 'NK Primjer', LegalName: 'Nogometni klub Primjer', Oib: '12345678903', Address: 'Ulica 1', PostalCode: '10000', City: 'Zagreb' };
    const decisions = [
        { DecisionID: 2, Year: 2026, Number: 2, Label: '2/2026', Body: 'board', SessionDate: '2026-11-12', Session: '3. sjednica UO', Title: 'Ispravak članarine', Text: 'Članarina iznosi 30 €.', Visibility: 'members', ReplacesLabel: '1/2026', ReplaceKind: 'correction', ReplacedByLabel: '', Files: 1, EnteredByName: 'Zoran Predsjednić', EnteredAt: '2026-11-13T09:00:00Z', PollQuestion: '' },
        { DecisionID: 1, Year: 2026, Number: 1, Label: '1/2026', Body: 'assembly', SessionDate: '2026-11-10', Session: 'Skupština', Title: 'Članarina čćđšž', Text: 'Članarina iznosi 25 €.\nPlaća se do 15. u mjesecu.', Visibility: 'members', ReplacesLabel: '', ReplaceKind: '', ReplacedByLabel: '2/2026', ReplacedByKind: 'correction', Files: 0, EnteredByName: 'Tajnica', EnteredAt: '2026-11-12T09:00:00Z', PollQuestion: 'Koliko članarina?' },
    ];
    it('the PDF: the header, the register\'s order, both links, the texts, č ć đ š ž', async () => {
        const buf = await renderRegisterPdf(new PdfService(), { club, decisions, year: 2026, lang: 'hr', today: '2026-11-13' });
        const tmp = '/tmp/nt24-spec'; mkdirSync(tmp, { recursive: true });
        writeFileSync(join(tmp, 'knjiga-odluka.pdf'), buf);
        const text = execFileSync('node', [join(API, 'bin/pdfText.js'), join(tmp, 'knjiga-odluka.pdf')], { encoding: 'utf8' });
        expect(text).toContain('KNJIGA ODLUKA ZA 2026. GODINU');
        expect(text).toContain('Nogometni klub Primjer');
        expect(text).toContain('ZAMIJENJENA ODLUKOM 2/2026');
        expect(text).toContain('ispravlja odluku 1/2026');
        expect(text).toContain('Članarina čćđšž');
        expect(text).toContain('TEKSTOVI ODLUKA');
        expect(text).toContain('savjetodavna anketa: Koliko članarina?');
        expect(text.indexOf('1/2026')).toBeLessThan(text.indexOf('2/2026'));
    });
    it('the Excel: a row per decision in order, the text in its column, escaped cells', async () => {
        const rows = await readSheet(await renderRegisterXlsx({ club, decisions, year: 2026, lang: 'hr', today: '2026-11-13' }));
        expect(rows[3][0]).toBe('Broj');
        expect(rows[4][0]).toBe('1/2026');
        expect(rows[5][0]).toBe('2/2026');
        expect(String(rows[4][7])).toContain('Plaća se do 15.');
        expect(String(rows[4][8])).toContain('ZAMIJENJENA ODLUKOM 2/2026');
    });
    it('only the board exports, in every plan (task 84)', () => {
        const sql = procOf('Glas', 'ClubDecisionsList');
        expect(sql).toContain('SELECT 117978 AS exit_code');
        expect(sql).not.toMatch(/CALL `Club(PlanCheck|FeatureWriteCheck)`/);
    });
});

describe('every Glas proc that writes asks the status guard', () => {
    it('ClubWriteCheck in each writer (PollWriteCheck asks it through the announcements\' check when asking)', () => {
        for (const p of glasProcs().filter((x) => ['ClubDecisionCreate', 'DecisionFileAdd', 'PollAnswerSet', 'PollClose'].includes(x.name))) {
            expect({ p: p.name, c: /CALL `Club(Feature)?WriteCheck`/.test(p.sql) }).toEqual({ p: p.name, c: true });
        }
    });
});
