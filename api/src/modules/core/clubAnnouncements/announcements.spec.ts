import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { SWEPT_PREFIXES } from '../storage/s3Sweep';
import {
    type Audience, type AudienceWorld, type WriterFacts, announcementAccess, announcementFileKey, fileNameFor, idList, mailStateFor, mayWrite,
    resolveAudience, titleOk, viaOf,
} from './announcementRules';
import { AnnouncementCreateDto, AnnouncementPrefsDto } from './dto';
import { announcementMailSubject, giveMeMailTemplateAnnouncement, whyText } from './templates/announcementMail.template';

/**
 * A CLUB'S ANNOUNCEMENTS (task 19; PLAN §4.10): the rules' pure twins (announcementRules.ts) on their cases, and THE PROCS HELD
 * TO THEM BY READING THEIR SQL (no database here: announcements.db.spec.ts runs the audience rule on the local database;
 * bin/e2eTask19.sh the whole flow through the API). One block each for what the task names: the audience's resolution, the
 * mail rule for important ones, seen-by, who may write to whom; then corrections / withdrawals, the files, the export.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (name: string, dir = 'ClubAnnouncements'): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const annProcs = (): Array<{ name: string; sql: string }> => readdirSync(join(API, 'mysql/proc/ClubAnnouncements'))
    .filter((f) => f.endsWith('.sql')).map((f) => ({ name: f.replace(/\.sql$/, ''), sql: proc(f.replace(/\.sql$/, '')) }));
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o, { whitelist: true, forbidNonWhitelisted: true }) as VErr[]).flatMap(flat);

const aud = (over: Partial<Audience> = {}): Audience => ({
    scope: 'groups', sectionIDs: [], groupIDs: [2], toParents: true, toPlayers: false, toCoaches: false, toBoard: false, ...over,
});
const facts = (roles: string[], over: Partial<WriterFacts> = {}): WriterFacts => ({
    roles: new Set(roles), coachGroupIDs: new Set([2]), clubSectionIDs: new Set([1]), clubGroupIDs: new Set([1, 2, 3]), status: 'active', ...over,
});

/**
 * A small club like the demo's: U9 (1), U11 (2), U13 (3) of section 1; a group of last season (9).
 *   Luka (M6, person 16): mother 6, father 13 (full), grandmother 2 (helper) -- U11
 *   Ema (M7, person 17): mother 7, father 14 -- U11;  Filip (M8, person 18): mother 7, father 14 -- U9
 *   Dino (M9, person 19, own account 5): mother 9 -- U13;  Nika (M10, person 20): mother 8 -- U13, LEFT
 *   Leon (M27, no person): the club's contact leon.mama@x (no account) -- U11; and the same address on Toma (M29) -- U11
 *   a contact whose address IS an account's (ana@x = user 6): never a contact
 *   coaches: 3 (U9, U11), 4 (U11, U13); board: president 10, secretary 12, treasurer 15
 */
const world = (): AudienceWorld => ({
    clubID: 1,
    members: [
        { MemberID: 6, PersonID: 16, Name: 'Luka', Surname: 'Horvat', Left: false },
        { MemberID: 7, PersonID: 17, Name: 'Ema', Surname: 'Kovač', Left: false },
        { MemberID: 8, PersonID: 18, Name: 'Filip', Surname: 'Kovač', Left: false },
        { MemberID: 9, PersonID: 19, Name: 'Dino', Surname: 'Marić', Left: false },
        { MemberID: 10, PersonID: 20, Name: 'Nika', Surname: 'Babić', Left: true },
        { MemberID: 27, PersonID: null, Name: 'Leon', Surname: 'Božić', Left: false },
        { MemberID: 29, PersonID: null, Name: 'Toma', Surname: 'Grgić', Left: false },
    ],
    groups: [
        { GroupID: 1, SectionID: 1, Current: true }, { GroupID: 2, SectionID: 1, Current: true }, { GroupID: 3, SectionID: 1, Current: true },
        { GroupID: 9, SectionID: 1, Current: false },
    ],
    stays: [
        { MemberID: 6, GroupID: 2 }, { MemberID: 7, GroupID: 2 }, { MemberID: 8, GroupID: 1 }, { MemberID: 9, GroupID: 3 }, { MemberID: 10, GroupID: 3 },
        { MemberID: 27, GroupID: 2 }, { MemberID: 29, GroupID: 2 }, { MemberID: 9, GroupID: 9 },
    ],
    guardians: [
        { ChildPersonID: 16, AdultUserID: 6, Level: 'full', Relation: 'mother' },
        { ChildPersonID: 16, AdultUserID: 13, Level: 'full', Relation: 'father' },
        { ChildPersonID: 16, AdultUserID: 2, Level: 'helper', Relation: 'grandmother' },
        { ChildPersonID: 17, AdultUserID: 7, Level: 'full', Relation: 'mother' },
        { ChildPersonID: 17, AdultUserID: 14, Level: 'full', Relation: 'father' },
        { ChildPersonID: 18, AdultUserID: 7, Level: 'full', Relation: 'mother' },
        { ChildPersonID: 18, AdultUserID: 14, Level: 'full', Relation: 'father' },
        { ChildPersonID: 19, AdultUserID: 9, Level: 'full', Relation: 'mother' },
        { ChildPersonID: 20, AdultUserID: 8, Level: 'full', Relation: 'mother' },
    ],
    personAccounts: [{ PersonID: 19, UserID: 5 }],
    contacts: [
        { ContactID: 31, MemberID: 27, Relation: 'mother', Email: 'leon.mama@x.hr', UserID: null },
        { ContactID: 33, MemberID: 29, Relation: 'mother', Email: 'Leon.Mama@x.hr ', UserID: null },
        { ContactID: 40, MemberID: 6, Relation: 'mother', Email: 'ana@x.hr', UserID: null },
        { ContactID: 41, MemberID: 6, Relation: 'father', Email: 'ivan@x.hr', UserID: 13 },
    ],
    roles: [
        { ClubRoleID: 1, UserID: 10, Role: 'president' }, { ClubRoleID: 2, UserID: 12, Role: 'secretary' }, { ClubRoleID: 3, UserID: 15, Role: 'treasurer' },
        { ClubRoleID: 4, UserID: 3, Role: 'coach' }, { ClubRoleID: 5, UserID: 4, Role: 'coach' },
    ],
    groupCoaches: [{ GroupID: 1, ClubRoleID: 4 }, { GroupID: 2, ClubRoleID: 4 }, { GroupID: 2, ClubRoleID: 5 }, { GroupID: 3, ClubRoleID: 5 }],
    users: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15].map((id) => ({ UserID: id, Email: id === 14 ? '' : `u${String(id)}@x.hr`, Usable: true })),
    accountEmails: new Set(['ana@x.hr', 'ivan@x.hr']),
    prefs: [{ UserID: 13, PushOn: false, EmailOn: false }],
});
const who = (rows: ReturnType<typeof resolveAudience>): string[] => rows.map((r) => (r.UserID ? `u${String(r.UserID)}:${r.Kinds.join('+')}` : `c${String(r.ContactID)}`));

describe('THE AUDIENCE: who an announcement reaches (resolveAudience <-> ClubAnnouncementAudienceFill)', () => {
    it('U11 to its parents: both parents of each child, the grandmother (pratnja gets her child\'s groups), the club\'s contact once per address -- not U9 / U13, not the author', () => {
        const rows = resolveAudience(world(), 12, aud(), false);
        expect(who(rows)).toEqual(['c31', 'u2:helper', 'u6:parent', 'u7:parent', 'u13:parent', 'u14:parent']);
        // the contact on two records is one mail, with both children
        expect(rows.find((r) => r.ContactID === 31)?.Via.map((v) => v.Name).sort()).toEqual(['Leon Božić', 'Toma Grgić']);
        // a contact whose address an account has is that account's, never a second mail
        expect(rows.some((r) => r.ContactID === 40 || r.ContactID === 41)).toBe(false);
        // the author is never told
        expect(who(resolveAudience(world(), 6, aud(), false))).not.toContain('u6:parent');
    });

    it('the scope: sections = every current group of them, club = every member who has not left; a member who left is nobody\'s reason; last season\'s group counts for nothing', () => {
        expect(who(resolveAudience(world(), 12, aud({ scope: 'groups', groupIDs: [3] }), false))).toEqual(['u9:parent']);
        expect(who(resolveAudience(world(), 12, aud({ scope: 'groups', groupIDs: [9] }), false))).toEqual([]);
        const club = who(resolveAudience(world(), 12, aud({ scope: 'club', groupIDs: [] }), false));
        expect(club).toContain('u9:parent');
        expect(club).not.toContain('u8:parent');
        expect(who(resolveAudience(world(), 12, aud({ scope: 'sections', sectionIDs: [1], groupIDs: [] }), false))).toEqual(club);
    });

    it('players = the members\' own accounts; coaches = the scope\'s groups\' coaches (the club\'s all for "club"); board = president, treasurer, secretary', () => {
        expect(who(resolveAudience(world(), 12, aud({ groupIDs: [3], toParents: false, toPlayers: true }), false))).toEqual(['u5:player']);
        expect(who(resolveAudience(world(), 12, aud({ groupIDs: [1], toParents: false, toCoaches: true }), false))).toEqual(['u3:coach']);
        expect(who(resolveAudience(world(), 12, aud({ scope: 'club', groupIDs: [], toParents: false, toCoaches: true }), false))).toEqual(['u3:coach', 'u4:coach']);
        expect(who(resolveAudience(world(), 3, aud({ scope: 'club', groupIDs: [], toParents: false, toBoard: true }), false))).toEqual(['u10:board', 'u12:board', 'u15:board']);
        // one person in two ways is ONE row with both kinds
        const both = resolveAudience({ ...world(), guardians: [...world().guardians, { ChildPersonID: 17, AdultUserID: 3, Level: 'full', Relation: 'father' }] },
            12, aud({ toCoaches: true }), false);
        expect(who(both)).toContain('u3:parent+coach');
    });

    it('an erased or inactive account is nobody', () => {
        const w = world();
        w.users = w.users.map((u) => (u.UserID === 7 ? { ...u, Usable: false } : u));
        expect(who(resolveAudience(w, 12, aud(), false))).not.toContain('u7:parent');
    });

    it('THE SQL: one rule, called by the send AND the preview; the same steps as the twin', () => {
        const sql = proc('ClubAnnouncementAudienceFill');
        const create = proc('ClubAnnouncementCreate');
        expect(create).toMatch(/CALL `ClubAnnouncementAudienceFill`\(/);
        expect(create.indexOf('CALL `ClubAnnouncementAudienceFill`')).toBeLessThan(create.indexOf("IF IFNULL(_Apply, 0) = 0 THEN"));
        // nothing else decides who gets one
        for (const p of annProcs().filter((x) => x.name !== 'ClubAnnouncementAudienceFill' && x.name !== 'ClubAnnouncementCreate')) {
            expect(p.sql).not.toMatch(/INSERT INTO `ClubAnnouncementRecipients`/);
        }
        expect(sql).toMatch(/`Seasons` se ON se\.`SeasonID` = g\.`SeasonID` AND se\.`IsCurrent` = 1/);
        expect(sql).toMatch(/m\.`LeftDate` IS NULL OR m\.`LeftDate` > CURDATE\(\)/);
        expect(sql).toMatch(/mg\.`ToDate` IS NULL/);
        expect(sql).toMatch(/IF\(g\.`Level` = 'full', 'parent', 'helper'\)/);
        expect(sql).toMatch(/g\.`EndedAt` IS NULL/);
        expect(sql).toMatch(/NOT EXISTS \(SELECT 1 FROM `Users` u WHERE u\.`Email` = TRIM\(c\.`Email`\)\)/);
        expect(sql).toMatch(/MIN\(c\.`ContactID`\)/);
        expect(sql).toMatch(/r\.`UserID` = IFNULL\(_AuthorUserID, 0\)/);
        expect(sql).toMatch(/u\.`DeletedAt` IS NOT NULL OR u\.`Activity` <> 1/);
    });
});

describe('THE MAIL RULE: important ones always go by mail (mailStateFor <-> the audience rule and the mail claim)', () => {
    it('the switch decides for an ordinary one, never for an important one; no address = noEmail', () => {
        expect(mailStateFor(false, null, true)).toBe('queued');
        expect(mailStateFor(false, true, true)).toBe('queued');
        expect(mailStateFor(false, false, true)).toBe('off');
        expect(mailStateFor(true, false, true)).toBe('queued');
        expect(mailStateFor(true, false, false)).toBe('noEmail');
        const rows = resolveAudience(world(), 12, aud(), false);
        expect(rows.find((r) => r.UserID === 13)).toMatchObject({ Push: false, MailState: 'off' });
        expect(rows.find((r) => r.UserID === 14)).toMatchObject({ Push: true, MailState: 'noEmail' });
        expect(rows.find((r) => r.ContactID === 31)).toMatchObject({ Push: false, MailState: 'queued' });
        expect(resolveAudience(world(), 12, aud(), true).find((r) => r.UserID === 13)).toMatchObject({ Push: false, MailState: 'queued' });
    });

    it('THE SQL: queued when important OR the switch is on (no row = on); the claim re-checks the switch, never for an important one', () => {
        const sql = proc('ClubAnnouncementAudienceFill');
        expect(sql).toMatch(/IF\(IFNULL\(_Important, 0\) = 1 OR IFNULL\(p\.`EmailOn`, 1\) = 1, 'queued', 'off'\)/);
        expect(sql).toMatch(/a\.`Push` = IFNULL\(p\.`PushOn`, 1\)/);
        const claim = proc('ClubAnnouncementMailClaim');
        expect(claim).toMatch(/p\.`EmailOn` = 0[\s\S]*SET r\.`MailState` = 'off'[\s\S]*a\.`IsImportant` = 0/);
        expect(claim).toMatch(/a\.`WithdrawnAt` IS NOT NULL OR c\.`Status` <> 'active'/);
        expect(claim).toMatch(/ORDER BY a\.`IsImportant` DESC/);
    });

    it('the mail: the receiver\'s own children only, the switch\'s way out, "VAŽNO" in the subject, the text escaped', () => {
        const input = {
            clubName: 'NK Primjer', title: 'Roditeljski sastanak', body: 'U petak <b>u 18</b>\nu klupskoj sobi.', important: true, authorName: 'Tanja Tajnić',
            authorRole: 'secretary', corrected: false, fileNames: ['raspored.pdf'], kinds: ['parent'],
            via: [{ MemberID: 6, PersonID: 16, Name: 'Luka Horvat', Relation: 'mother' }], hasAccount: true, link: 'http://x/obavijest/5',
        };
        expect(announcementMailSubject(input, 'hr')).toBe('NK Primjer: VAŽNO: Roditeljski sastanak');
        const html = giveMeMailTemplateAnnouncement(input, 'hr');
        expect(html).toContain('&lt;b&gt;u 18&lt;/b&gt;<br>u klupskoj sobi.');
        expect(html).toContain('Luka H.');
        expect(html).toContain('raspored.pdf');
        expect(html).not.toContain('Luka Horvat');
        expect(whyText({ ...input, kinds: ['contact'], hasAccount: false }, 'hr')).toContain('kao kontakt člana Luka H.');
        expect(giveMeMailTemplateAnnouncement({ ...input, hasAccount: false }, 'en')).not.toContain('http://x/obavijest/5');
    });
});

describe('WHO MAY WRITE TO WHOM (mayWrite <-> ClubAnnouncementWriteCheck)', () => {
    it('the president and the secretary anyone; a coach their own groups only, never the board; the treasurer alone nobody; no role = not found', () => {
        expect(mayWrite(facts(['president']), aud({ scope: 'club', toBoard: true }), true)).toEqual({ code: 0, role: 'president' });
        expect(mayWrite(facts(['secretary']), aud({ scope: 'sections', sectionIDs: [1] }), true)).toEqual({ code: 0, role: 'secretary' });
        expect(mayWrite(facts(['coach']), aud({ groupIDs: [2] }), true)).toEqual({ code: 0, role: 'coach' });
        expect(mayWrite(facts(['coach']), aud({ groupIDs: [2, 3] }), true).code).toBe(117852);
        expect(mayWrite(facts(['team_manager']), aud({ groupIDs: [3] }), true).code).toBe(117852);
        expect(mayWrite(facts(['coach']), aud({ scope: 'club' }), true).code).toBe(117852);
        expect(mayWrite(facts(['coach']), aud({ toBoard: true }), true).code).toBe(117852);
        expect(mayWrite(facts(['treasurer']), aud(), true).code).toBe(117851);
        expect(mayWrite(facts([]), aud(), true).code).toBe(117001);
        expect(mayWrite(facts(['coach', 'secretary']), aud({ groupIDs: [3] }), true)).toEqual({ code: 0, role: 'secretary' });
        expect(mayWrite(facts(['secretary']), aud({ groupIDs: [77] }), true).code).toBe(117853);
        expect(mayWrite(facts(['secretary']), aud({ scope: 'sections', sectionIDs: [] }), true).code).toBe(117853);
    });

    it('nothing in setup (117009); paused / closed are read-only; the preview and the picker ask without the status', () => {
        expect(mayWrite(facts(['president'], { status: 'setup' }), aud(), true).code).toBe(117009);
        expect(mayWrite(facts(['president'], { status: 'paused' }), aud(), true).code).toBe(117004);
        expect(mayWrite(facts(['president'], { status: 'closed' }), aud(), true).code).toBe(117003);
        expect(mayWrite(facts(['president'], { status: 'setup' }), aud(), false).code).toBe(0);
    });

    it('THE SQL: the same order -- ClubAccessGet, the role, the scope, a coach\'s groups by GroupCoaches, then ClubWriteCheck and ClubSendCheck \'parents\'', () => {
        const sql = proc('ClubAnnouncementWriteCheck');
        const at = (s: string): number => sql.indexOf(s);
        expect(at('CALL `ClubAccessGet`')).toBeGreaterThan(-1);
        expect(at('SET _Code = 117851')).toBeGreaterThan(at('CALL `ClubAccessGet`'));
        expect(sql).toMatch(/_Role IN \('coach', 'team_manager'\) AND \(_Scope <> 'groups' OR IFNULL\(_ToBoard, 0\) = 1\)/);
        expect(sql).toMatch(/FROM `GroupCoaches` gc[\s\S]*r\.`UserID` = _UserID AND r\.`Active` = 1/);
        expect(at('CALL `ClubWriteCheck`')).toBeGreaterThan(at('SET _Code = 117852'));
        expect(at("CALL `ClubSendCheck`(_ClubID, 'parents', _Code)")).toBeGreaterThan(at('CALL `ClubWriteCheck`'));
        // every writer asks ClubWriteCheck; the send through the write check
        for (const name of ['ClubAnnouncementCorrect', 'ClubAnnouncementWithdraw']) expect(proc(name)).toMatch(/CALL `ClubWriteCheck`\(/);
        expect(proc('ClubAnnouncementCreate')).toMatch(/CALL `ClubAnnouncementWriteCheck`\(_UserID, _ClubID, _Scope, _SectionIDs, _GroupIDs, _ToBoard, IF\(IFNULL\(_Apply, 0\) = 1, 1, 0\)/);
        // the picker offers what the check allows
        const opt = proc('ClubAnnouncementOptions');
        expect(opt).toMatch(/IF\(myboard = 1, 'club,sections,groups', 'groups'\)/);
        expect(opt).toMatch(/myboard = 1 OR EXISTS \(SELECT 1 FROM `GroupCoaches`/);
    });

    it('the refusals that are about WHO are 403s', () => {
        for (const c of [117851, 117852, 117856, 117857, 117859, 117860, 117861]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [117853, 117854, 117855, 117858, 117862]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });
});

describe('SEEN BY (announcementAccess <-> ClubAnnouncementAccess, ClubAnnouncementSeenSet, ClubAnnouncementSeenBy)', () => {
    it('a recipient reads; the author and the president / secretary read, manage and see "seen by"; a withdrawn one hides its text from recipients', () => {
        expect(announcementAccess({ isRecipient: true, isAuthor: false, isBoard: false, withdrawn: false })).toEqual({ read: true, manage: false, seenBy: false, hidden: false });
        expect(announcementAccess({ isRecipient: false, isAuthor: true, isBoard: false, withdrawn: false })).toEqual({ read: true, manage: true, seenBy: true, hidden: false });
        expect(announcementAccess({ isRecipient: false, isAuthor: false, isBoard: true, withdrawn: true })).toEqual({ read: true, manage: false, seenBy: true, hidden: false });
        expect(announcementAccess({ isRecipient: true, isAuthor: false, isBoard: false, withdrawn: true })).toMatchObject({ read: true, hidden: true });
        expect(announcementAccess({ isRecipient: false, isAuthor: false, isBoard: false, withdrawn: false }).read).toBe(false);
    });

    it('THE SQL: only a RECIPIENT counts, the first open is kept, the alerts are marked read; "seen by" never carries a contact', () => {
        const seen = proc('ClubAnnouncementSeenSet');
        expect(seen).toMatch(/IF myrec = 1 THEN[\s\S]*SET `SeenAt` = NOW\(\)[\s\S]*`SeenAt` IS NULL/);
        expect(seen).toMatch(/n\.`Type` IN \('announcement', 'announcement_corrected'\)/);
        const by = proc('ClubAnnouncementSeenBy');
        expect(by).toMatch(/IF \(myauth \+ myboard\) = 0 THEN\s*SELECT 117859/);
        const people = by.slice(by.indexOf("'people' AS _set"));
        expect(people).not.toMatch(/Email|Phone|Address|Oib/i);
        expect(people).toMatch(/r\.`SeenAt`, r\.`MailState`/);
        const access = proc('ClubAnnouncementAccess');
        expect(access).toMatch(/cr\.`Role` IN \('president', 'secretary'\)/);
        // a withdrawn one: no text, no files, no old versions for a recipient
        const get = proc('ClubAnnouncementGet');
        expect(get).toMatch(/SET myhide = IF\(mywd = 1 AND myauth = 0 AND myboard = 0, 1, 0\)/);
        expect(get).toMatch(/IF\(myhide = 1, '', a\.`Body`\)/);
        expect(proc('ClubAnnouncementFileGet')).toMatch(/mywd = 1 AND \(myauth \+ myboard\) = 0/);
        // nobody's contact in any announcement proc's answer
        for (const p of annProcs().filter((x) => x.name !== 'ClubAnnouncementMailClaim' && x.name !== 'ClubAnnouncementAudienceFill' && x.name !== 'ClubAnnouncementPrefsGet')) {
            const selects = p.sql.split(/SELECT '/).slice(1).join(' ');
            expect({ proc: p.name, leaks: /`Email`|`Phone`|`Address`|`OibEnc`/.test(selects) }).toEqual({ proc: p.name, leaks: false });
        }
    });
});

describe('NEVER SILENTLY CHANGED: corrections and withdrawals', () => {
    it('a correction keeps the old text (append-only) and marks the time; who had opened it is told; a withdrawn one cannot be corrected', () => {
        const c = proc('ClubAnnouncementCorrect');
        expect(c.indexOf('INSERT INTO `ClubAnnouncementEdits`')).toBeLessThan(c.indexOf('UPDATE `ClubAnnouncements` SET `Title`'));
        expect(c).toMatch(/`CorrectedAt` = NOW\(\)/);
        expect(c).toMatch(/r\.`SeenAt` IS NOT NULL/);
        expect(c).toMatch(/IF mywd = 1 THEN\s*SELECT 117858/);
        for (const p of annProcs()) {
            expect(p.sql).not.toMatch(/UPDATE `ClubAnnouncementEdits`|DELETE FROM `ClubAnnouncementEdits`|DELETE FROM `ClubAnnouncements`/);
        }
        const w = proc('ClubAnnouncementWithdraw');
        expect(w).toMatch(/SET `MailState` = 'dropped'/);
        expect(w).toMatch(/`WithdrawnAt` IS NULL/);
    });
});

describe('the fields, the files, the export', () => {
    it('the DTO: a title on one line, the scope, the ids of a multipart form, the switches', () => {
        const ok = plainToInstance(AnnouncementCreateDto, { Title: 'Trening se seli', Body: 'U dvoranu.', Scope: 'groups', GroupIDs: '2,3', ToParents: '1' });
        expect(codes(ok)).toEqual([]);
        expect(ok.GroupIDs).toEqual([2, 3]);
        expect(ok.ToParents).toBe(1);
        expect(codes(plainToInstance(AnnouncementCreateDto, { Title: 'a\nb', Body: 'x', Scope: 'groups' }))).toContain('42153');
        expect(codes(plainToInstance(AnnouncementCreateDto, { Title: 'Naslov', Body: 'x', Scope: 'everyone' }))).toContain('42151');
        expect(codes(plainToInstance(AnnouncementCreateDto, { Title: 'Naslov', Body: 'x'.repeat(5001), Scope: 'club' }))).toContain('42154');
        const prefs = plainToInstance(AnnouncementPrefsDto, { ClubID: 1, EmailOn: 0 });
        expect(codes(prefs)).toEqual([]);
        expect(prefs.PushOn).toBeUndefined();
        expect(titleOk('  ab ')).toBe(false);
        expect(idList('3, 3,x,0,5')).toEqual([3, 5]);
        expect(viaOf('[{"MemberID":6,"PersonID":16,"Name":"Luka Horvat","Relation":"mother"}]')[0].Name).toBe('Luka Horvat');
    });

    it('files live under the club\'s own prefix, which the sweep knows; a name carries no path', () => {
        expect(announcementFileKey(1, 'u-u-i-d', 'pdf')).toBe('announcements/1/u-u-i-d.pdf');
        expect(SWEPT_PREFIXES).toContain('announcements/');
        expect(fileNameFor('C:\\x\\..\\Raspored "zima".PDF', 'pdf')).toBe('Raspored zima.pdf');
        expect(fileNameFor(undefined, 'jpg')).toBe('privitak.jpg');
        expect(proc('S3ReferencedKeysGet', 'Admin')).toMatch(/ClubAnnouncementFiles/);
    });

    it('the export and the erase name every new table', () => {
        const exp = proc('UserDataExportGet', 'Users');
        const erase = proc('AdminUserErase', 'Users');
        for (const t of ['ClubAnnouncementRecipients', 'ClubAnnouncements', 'ClubAnnouncementEdits', 'ClubAnnouncementPrefs']) {
            expect(exp).toContain(`\`${t}\``);
            expect(erase).toContain(`\`${t}\``);
        }
    });
});
