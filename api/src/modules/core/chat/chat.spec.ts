import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { FieldCryptoService } from '../../../common/crypto/fieldCrypto.service';
import { decryptField, encryptField, isEncryptedField, loadFieldKeys } from '../../../common/crypto/fieldCrypto';
import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { ChatService } from './chat.service';
import { openExportedMessages } from './chatExport';
import {
    CONCERN_MAX, CONCERN_MIN, DELETE_FOR_EVERYONE_HOURS, KEPT_DAYS, type ChatStanding, type RosterInput, accountCounts, autoGuardians, chatContext,
    concernContext, conversationAccess, deleteForEveryoneCode, directDecision, keptOnDelete, keptReasonValid, keptUntil, leaveCode, memberIsMinor,
    minorWithoutGuardian, photosAllowed, pickDecision, pollOptionsValid, removeCode, reportContext, rosterWant,
} from './chatRules';
import { ConcernDto, CreatePollDto, KeptOpenDto, ReactionDto, ReportDto, SendMessageDto } from './dto';

/**
 * THE CHAT WITH THE SAFEGUARDING RULES (task 18; PLAN §4.9): ONE TEST BLOCK PER RULE, named after it -- each holds the
 * rule's pure twin (chatRules.ts) to its cases AND the procs to the twin by reading their SQL (no database here:
 * chat.db.spec.ts runs ChatRosterSync and the access check on the local database; bin/e2eTask18.sh the whole flow through
 * the API). Then: the roster follows in the same call; the text is encrypted at rest; the DTOs.
 */
const API = join(__dirname, '../../../..');
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const proc = (dir: string, name: string): string => strip(readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8'));
const chat = (name: string): string => proc('Chat', name);
const allProcs = (): Array<{ dir: string; name: string; sql: string }> => readdirSync(join(API, 'mysql/proc'))
    .flatMap((dir) => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir, name: f.replace(/\.sql$/, ''), sql: proc(dir, f.replace(/\.sql$/, '')) })));
const chatProcs = (): Array<{ name: string; sql: string }> => allProcs().filter((p) => p.dir === 'Chat');
const src = (rel: string): string => readFileSync(join(API, 'src/modules/core/chat', rel), 'utf8');
/** `a` comes before `b` in `s` (both present). */
const before = (s: string, a: string | RegExp, b: string | RegExp): boolean => {
    const i = typeof a === 'string' ? s.indexOf(a) : s.search(a);
    const j = typeof b === 'string' ? s.indexOf(b) : s.search(b);
    return i > -1 && j > -1 && i < j;
};
interface VErr { constraints?: Record<string, string>; children?: VErr[] }
const flat = (e: VErr): string[] => [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)];
const codes = (o: object): string[] => (validateSync(o, { whitelist: true, forbidNonWhitelisted: true }) as VErr[]).flatMap(flat);

const TODAY = '2026-11-13';
const adult: ChatStanding = { staff: false, player: false, parent: true, minor: false };
const staff: ChatStanding = { staff: true, player: false, parent: false, minor: false };
const minor: ChatStanding = { staff: false, player: true, parent: false, minor: true };
const club = { parentChats: false, shareGroup: false };
const u = (id: number, s: ChatStanding) => ({ ...s, userID: id });

/** NK Primjer's U11 as the demo has it: two coaches, Luka (mother + father, a grandmother as pratnja), Ema (mother), Dino 16 with an account in U13. */
const demo = (): RosterInput => ({
    today: TODAY,
    groups: [{ groupID: 11, active: true, current: true, parentsChat: false }, { groupID: 13, active: true, current: true, parentsChat: false }],
    members: [
        { memberID: 6, birth: '2016-03-21', left: false, userID: null, groupIDs: [11] },
        { memberID: 7, birth: '2015-09-02', left: false, userID: null, groupIDs: [11] },
        { memberID: 10, birth: '2010-05-14', left: false, userID: 5, groupIDs: [13] },
    ],
    guardians: [
        { memberID: 6, userID: 61, level: 'full', ended: false }, { memberID: 6, userID: 62, level: 'full', ended: false },
        { memberID: 6, userID: 63, level: 'helper', ended: false },
        { memberID: 7, userID: 71, level: 'full', ended: false },
        { memberID: 10, userID: 101, level: 'full', ended: false },
    ],
    roles: [
        { userID: 3, role: 'coach', active: true, groupIDs: [11] }, { userID: 4, role: 'coach', active: true, groupIDs: [11, 13] },
        { userID: 10, role: 'president', active: true, groupIDs: [] },
    ],
    excluded: [],
});
const membersOf = (input: RosterInput, key: string): string => {
    const c = rosterWant(input).find((x) => x.key === key);
    return c ? [...c.members.entries()].sort((a, b) => a[0] - b[0]).map(([id, w]) => `${String(id)}:${w.standing}`).join(' ') : '-';
};

describe('RULE 1: no private chat between an adult and a minor, except the minor\'s own guardians', () => {
    it('a private chat with a minor is refused (117806) -- by staff, by a parent, by another minor', () => {
        expect(directDecision(u(4, staff), u(5, minor), club)).toBe(117806);
        expect(directDecision(u(5, minor), u(4, staff), club)).toBe(117806);
        expect(directDecision(u(61, adult), u(5, minor), { parentChats: true, shareGroup: true })).toBe(117806);
        expect(directDecision(u(6, minor), u(5, minor), club)).toBe(117806);
        expect(FORBIDDEN_EXIT_CODES.has(117806)).toBe(false); // a refusal of the pair, not "not found": the app offers the three-way
    });
    it('a minor is picked into a conversation only with a guardian who has an account (117842); with none, they are taken out (noGuardian)', () => {
        expect(pickDecision(minor, 0)).toBe(117842);
        expect(pickDecision(minor, 1)).toBe(0);
        for (const k of ['custom', 'player', 'direct'] as const) expect(minorWithoutGuardian(k, 0)).toBe(true);
        expect(minorWithoutGuardian('group', 0)).toBe(false); // a group's conversation is not a private one
        expect(minorWithoutGuardian('custom', 1)).toBe(false);
    });
    it('the procs: ChatDirectCheck in this order, asked before any row is made and on every write of a direct chat', () => {
        const d = chat('ChatDirectCheck');
        expect(before(d, 'SET _Code = 117805', 'SET _Code = 117809')).toBe(true);
        expect(before(d, 'SET _Code = 117809', 'SET _Code = 117806')).toBe(true);
        expect(d).toMatch(/IF myma = 1 OR mymb = 1 THEN\s+SET _Code = 117806/);
        const e = chat('ConversationDirectEnsure');
        expect(before(e, 'CALL `ChatDirectCheck`', 'INSERT INTO `Conversations`')).toBe(true);
        expect(chat('ConversationAccessCheck')).toMatch(/IF _Kind = 'direct' THEN[\s\S]+CALL `ChatDirectCheck`\(_ClubID, _UserID, myother, mydirect/);
        expect(chat('ChatPickCheck')).toMatch(/IF myguards = 0 THEN\s+SET _Code = 117842/);
        expect(chat('ConversationForMemberEnsure')).toMatch(/IF myguards = 0 THEN[\s\S]{0,200}SELECT 117830 AS exit_code/);
        expect(chat('ChatRosterSync')).toMatch(/c\.`Kind` IN \('custom', 'player', 'direct'\)[\s\S]+'removed', 'noGuardian'/);
    });
});

describe('RULE 2: guardians are in every conversation holding their child and an adult who is not their guardian -- added automatically, not removable, cannot leave (can mute)', () => {
    it('the U11 group conversation holds the coaches and the guardians of its minors, NOT the grandmother (pratnja)', () => {
        expect(membersOf(demo(), 'group:11')).toBe('3:staff 4:staff 61:guardian 62:guardian 71:guardian');
        expect(membersOf(demo(), 'group:11')).not.toContain('63:');
    });
    it('a minor\'s guardians come into any conversation with the minor (auto); a player conversation holds them even without the player\'s account', () => {
        expect(autoGuardians([4, 5], [{ userID: 5, guardians: [101, 5] }])).toEqual([101]);
        expect(autoGuardians([4], [], [61, 62])).toEqual([61, 62]);
    });
    it('an auto guardian cannot be removed nor leave (117826) -- muting is always allowed', () => {
        expect(removeCode('auto')).toBe(117826);
        expect(removeCode('picked')).toBe(0);
        expect(leaveCode('custom', 'auto')).toBe(117826);
        expect(leaveCode('player', 'auto')).toBe(117826);
        expect(leaveCode('custom', 'picked')).toBe(0);
        expect(leaveCode('group', 'system')).toBe(117827);
        expect(chat('ConversationMuteSet')).not.toMatch(/Source/);
    });
    it('the procs: ChatRosterSync adds the guardians as Source \'auto\'; removing or leaving checks it before writing', () => {
        const s = chat('ChatRosterSync');
        expect(s).toMatch(/INSERT INTO `ConversationMembers` \(`ConversationID`, `UserID`, `Standing`, `Source`, `ForMemberID`, `ClearedUpToID`, `LastReadMessageID`\)\s+SELECT a\.`ConversationID`, a\.`UserID`, 'guardian', 'auto'/);
        expect(s).toMatch(/c\.`Kind` = 'player' AND c\.`ClosedAt` IS NULL/); // the player's guardians
        expect(before(chat('ConversationMembersSet'), "cm.`Source` = 'auto'", 'START TRANSACTION')).toBe(true);
        expect(chat('ConversationMembersSet')).toMatch(/IF myauto > 0 THEN[\s\S]{0,140}SELECT 117826 AS exit_code/);
        expect(chat('ConversationLeave')).toMatch(/IF mysource = 'auto' THEN\s+SELECT 117826 AS exit_code/);
        // the maker of a conversation with a minor never skips it: create, add and the three-way all end in the roster rule
        for (const n of ['ConversationCustomCreate', 'ConversationMembersSet', 'ConversationForMemberEnsure', 'ConversationLeave']) {
            expect(`${n}: ${String(/CALL `ChatRosterSync`\(/.test(chat(n)))}`).toBe(`${n}: true`);
        }
    });
});

describe('RULE 3: under 16 there is no account, so the guardians are in the chats instead', () => {
    it('an account counts only from 16 by the record\'s birth date (none = no); a member without one is a minor', () => {
        expect(accountCounts('2010-11-13', TODAY)).toBe(true);
        expect(accountCounts('2010-11-14', TODAY)).toBe(false);
        expect(accountCounts(null, TODAY)).toBe(false);
        expect(memberIsMinor(null, TODAY)).toBe(true);
        expect(memberIsMinor('2008-11-13', TODAY)).toBe(false);
    });
    it('a 15-year-old whose person somehow has an account is not in the group\'s conversation; the guardians are', () => {
        const x = demo();
        x.members.push({ memberID: 12, birth: '2011-12-01', left: false, userID: 99, groupIDs: [11] });
        x.guardians.push({ memberID: 12, userID: 121, level: 'full', ended: false });
        expect(membersOf(x, 'group:11')).toBe('3:staff 4:staff 61:guardian 62:guardian 71:guardian 121:guardian');
        // Dino, 16, is in U13 himself AND his mother is there (he is a minor)
        expect(membersOf(x, 'group:13')).toBe('4:staff 5:player 101:guardian');
    });
    it('the procs: a player\'s account only from 16, in the roster, the standing and the three-way', () => {
        expect(chat('ChatRosterSync')).toMatch(/IF\(m\.`BirthDate` IS NOT NULL AND m\.`BirthDate` <= CURDATE\(\) - INTERVAL 16 YEAR AND u\.`UserID` IS NOT NULL, p\.`UserID`, NULL\)/);
        expect(chat('ChatStandingGet')).toMatch(/m\.`BirthDate` IS NOT NULL AND m\.`BirthDate` <= CURDATE\(\) - INTERVAL 16 YEAR/);
        expect(chat('ConversationForMemberEnsure')).toMatch(/IF mybirth IS NOT NULL AND mybirth <= CURDATE\(\) - INTERVAL 16 YEAR THEN\s+SELECT p\.`UserID` INTO myplayer/);
        // and no account under 16 can exist at all (tasks 05 and 10)
        expect(proc('Guardians', 'GuardianInviteAttach')).toMatch(/117307/);
        expect(proc('Claims', 'MemberClaimApply')).toMatch(/117553/);
    });
});

describe('RULE 4: direct chats only staff <-> an adult, and parent <-> parent of the same group if the club allows; minors none', () => {
    it('staff <-> a parent, an adult player or staff: yes', () => {
        expect(directDecision(u(4, staff), u(61, adult), club)).toBe(0);
        expect(directDecision(u(61, adult), u(4, staff), club)).toBe(0);
        expect(directDecision(u(4, staff), u(9, { ...adult, parent: false, player: true }), club)).toBe(0);
        expect(directDecision(u(4, staff), u(3, staff), club)).toBe(0);
    });
    it('parent <-> parent: only of one group AND when the club allows (117807); other pairs not in v1 (117808); no standing 117809; oneself 117805', () => {
        expect(directDecision(u(61, adult), u(71, adult), { parentChats: true, shareGroup: true })).toBe(0);
        expect(directDecision(u(61, adult), u(71, adult), { parentChats: false, shareGroup: true })).toBe(117807);
        expect(directDecision(u(61, adult), u(71, adult), { parentChats: true, shareGroup: false })).toBe(117807);
        expect(directDecision(u(9, { ...adult, parent: false, player: true }), u(61, adult), club)).toBe(117808);
        expect(directDecision(u(63, { staff: false, player: false, parent: false, minor: false }), u(4, staff), club)).toBe(117809);
        expect(directDecision(u(4, staff), u(4, staff), club)).toBe(117805);
    });
    it('the procs: the club\'s switch and a shared CURRENT group; asked again on every write (a pair no longer allowed reads, writes nothing)', () => {
        const d = chat('ChatDirectCheck');
        expect(d).toMatch(/SELECT c\.`ParentChats` INTO myparentchats/);
        expect(d).toMatch(/`IsCurrent` = 1/);
        expect(d).toMatch(/IF IFNULL\(myparentchats, 0\) = 1 AND myshared > 0 THEN\s+LEAVE MyProc;/);
        expect(conversationAccess({ exists: true, myStanding: 'parent', clubStatus: 'active', closed: false, nonStaff: true, kind: 'direct', directCode: 117807 }))
            .toEqual({ code: 0, writeCode: 117807 });
    });
});

describe('RULE 5: contact details stay hidden -- a name and the role ("Ana, mama Luke"), never a phone or an e-mail', () => {
    it('no chat proc hands out an e-mail, a phone, an address or an OIB', () => {
        for (const p of chatProcs()) {
            const selects = [...p.sql.matchAll(/SELECT '[a-zA-Z]+' AS _set[\s\S]*?(;|\bFROM\b)/g)].map((m) => m[0]).join('\n');
            expect(`${p.name}: ${String(/`(Email|Phone|Address|OibEnc|Oib|PostalCode|City)`/.test(selects))}`).toBe(`${p.name}: false`);
            expect(`${p.name}: ${String(/u\.`(Email|Phone)`/.test(p.sql))}`).toBe(`${p.name}: false`);
        }
    });
    it('a member of a conversation is the name and why: roles, the relation and the child', () => {
        const g = chat('ConversationGet');
        expect(g).toMatch(/SELECT 'members' AS _set, cm\.`UserID`, LEFT\(TRIM\(CONCAT\(u\.`Name`, ' ', u\.`Surname`\)\), 101\) AS `Name`, cm\.`Standing`, cm\.`Source`,/);
        expect(g).toMatch(/AS `Roles`/);
        expect(g).toMatch(/gd\.`Relation`/);
        expect(g).toMatch(/AS `Children`/);
        expect(chat('ChatPeopleGet')).toMatch(/SELECT 'people' AS _set, t\.`UserID`, LEFT\(TRIM\(CONCAT\(u\.`Name`, ' ', u\.`Surname`\)\), 101\) AS `Name`, t\.`Standing`,/);
    });
});

describe('RULE 6: photos in a conversation with minors are off unless the club switches them on; then the sender sees who has no "internal photos" consent', () => {
    it('the twin', () => {
        expect(photosAllowed(true, false)).toBe(false);
        expect(photosAllowed(true, true)).toBe(true);
        expect(photosAllowed(false, false)).toBe(true);
    });
    it('MessagePhotosSend refuses (117810) before anything is written; the API asks first and stores no file when refused', () => {
        const s = chat('MessagePhotosSend');
        expect(s).toMatch(/IF myminors = 1 AND IFNULL\(myphotos, 0\) = 0 THEN\s+SELECT 117810 AS exit_code/);
        expect(before(s, 'SELECT 117810', 'START TRANSACTION')).toBe(true);
        const c = src('chat.controller.ts');
        expect(before(c, 'this.chat.photoCheck(requestID, userID, p.ConversationID)', 'this.s3.putPrivate(')).toBe(true);
    });
    it('the consent comes from task 11\'s one function, never from the table', () => {
        const s = chat('ConversationPhotoCheck');
        expect(s).toMatch(/CALL `MemberConsentCheck`\(mymember, 'photos_internal', myhas\)/);
        expect(s).not.toMatch(/FROM `MemberConsents`/);
        for (const p of chatProcs()) expect(`${p.name}: ${String(/`MemberConsents`/.test(p.sql))}`).toBe(`${p.name}: false`);
    });
});

describe('RULE 7: report a message -- to the safeguarding contact and the president, kept even if it is deleted afterwards', () => {
    it('the report keeps its own copy of the ciphertext, the sender and the time; the alert names the club, never the text', () => {
        const s = chat('MessageReportCreate');
        expect(s).toMatch(/`MsgKind`, `MsgFromUserID`, `MsgFromName`, `MsgSentAt`, `BodyEnc`\)\s+SELECT [\s\S]+m\.`Kind`, m\.`FromUserID`, m\.`FromName`, m\.`SentAt`, m\.`Body`/);
        expect(s).toMatch(/r\.`Role` = 'president'[\s\S]+r2\.`UserID` = mycontact/);
        expect(s).toMatch(/'chat_report', myreport, LEFT\(IFNULL\(myclubname, ''\), 255\)/);
    });
    it('deleting a reported message keeps its pictures, and no proc deletes a report or rewrites its copy', () => {
        expect(chat('MessageDelete')).toMatch(/IF myreported = 0 THEN[\s\S]{0,200}DELETE FROM `MessagePhotos`/);
        expect(chat('ChatKeptPurge')).toMatch(/`Reported` = 0/);
        for (const p of allProcs()) {
            expect(`${p.name}: ${String(/DELETE[\s\S]{0,30}FROM\s+`MessageReports`/.test(p.sql))}`).toBe(`${p.name}: false`);
            expect(`${p.name}: ${String(/UPDATE `MessageReports` SET[^;]*`BodyEnc`/.test(p.sql))}`).toBe(`${p.name}: false`);
        }
    });
    it('only the club\'s safeguarding contact and its presidents read a report (117832, a 403)', () => {
        for (const n of ['ClubChatReportGet', 'ClubChatReportPhotoGet', 'ClubChatReportHandle']) {
            expect(chat(n)).toMatch(/CALL `ChatSafeguardingWho`\(myclub, _UserID, myiscontact, myispres\);[\s\S]+myiscontact = 0 AND myispres = 0/);
        }
        expect(FORBIDDEN_EXIT_CODES.has(117832)).toBe(true);
    });
});

describe('RULE 8: deleted for everyone in a conversation with a minor -- gone for the members, kept 90 days for the safeguarding contact, opened only through a logged request', () => {
    it('the twins: 90 days, 24 hours to delete, only one\'s own, never a system line; kept only with minors', () => {
        expect(KEPT_DAYS).toBe(90);
        expect(DELETE_FOR_EVERYONE_HOURS).toBe(24);
        const now = new Date('2026-11-13T12:00:00Z');
        expect(keptUntil(now).toISOString()).toBe('2027-02-11T12:00:00.000Z');
        expect(deleteForEveryoneCode({ mine: false, kind: 'text', sentAt: now, deleted: false }, now)).toBe(117813);
        expect(deleteForEveryoneCode({ mine: true, kind: 'system', sentAt: now, deleted: false }, now)).toBe(117815);
        expect(deleteForEveryoneCode({ mine: true, kind: 'text', sentAt: new Date(now.getTime() - 25 * 3600e3), deleted: false }, now)).toBe(117814);
        expect(keptOnDelete(true)).toBe(true);
        expect(keptOnDelete(false)).toBe(false);
        expect(keptReasonValid('kratko')).toBe(false);
        expect(keptReasonValid('Prijava roditelja 12.11., provjera sadržaja')).toBe(true);
    });
    it('MessageDelete copies the ciphertext to MessageKept for 90 days BEFORE it blanks the message, and only with minors', () => {
        const s = chat('MessageDelete');
        expect(s).toMatch(/IF myminors = 1 THEN\s+INSERT INTO `MessageKept`[\s\S]+NOW\(\) \+ INTERVAL 90 DAY/);
        expect(before(s, 'INSERT INTO `MessageKept`', "SET `IsDeleted` = 1, `DeletedAt` = NOW(), `Body` = ''")).toBe(true);
    });
    it('opening a copy: the safeguarding contact ONLY (not the president), a reason, the log row written before the text is handed out', () => {
        const s = chat('ClubChatKeptOpen');
        expect(s).toMatch(/IF myiscontact = 0 THEN\s+SELECT 117833 AS exit_code/);
        expect(s).not.toMatch(/myispres = 1/);
        expect(before(s, 'SELECT 117834', 'INSERT INTO `MessageKeptOpens`')).toBe(true);
        expect(before(s, 'INSERT INTO `MessageKeptOpens`', "SELECT 'kept' AS _set")).toBe(true);
        // the list without the text, the copies for the contact only
        const g = chat('ClubChatSafeguardingGet');
        expect(g).toMatch(/WHERE kp\.`ClubID` = _ClubID AND myiscontact = 1/);
        expect(g).not.toMatch(/BodyEnc/);
        // the log is append-only (an erase clears the id only)
        const writers = allProcs().filter((p) => /INSERT INTO `MessageKeptOpens`/.test(p.sql)).map((p) => p.name);
        expect(writers).toEqual(['ClubChatKeptOpen']);
        for (const p of allProcs()) {
            expect(`${p.name}: ${String(/DELETE[\s\S]{0,30}FROM\s+`MessageKeptOpens`/.test(p.sql))}`).toBe(`${p.name}: false`);
            // the erase clears the id and (task 26) puts "Bivši korisnik" for the name: nothing else ever changes a row
            for (const m of p.sql.matchAll(/UPDATE `MessageKeptOpens` SET ([^;]+);/g)) {
                expect([`${p.name}: \`UserID\` = NULL WHERE \`UserID\` = _TargetUserID`, `${p.name}: \`UserName\` = myformer WHERE \`UserID\` = _TargetUserID`])
                    .toContain(`${p.name}: ${m[1].trim()}`);
            }
        }
        // and removed after 90 days by the daily step
        expect(chat('ChatKeptPurge')).toMatch(/FROM `MessageKept` k WHERE k\.`KeptUntil` <= NOW\(\)/);
        expect(src('chatJobs.worker.ts')).toMatch(/name: CHAT_KEPT_PURGE_STEP/);
    });
});

describe('RULE 9: no back door -- the board reads only the conversations it is in; our admin reads none', () => {
    it('ConversationAccessCheck: only the caller\'s OWN OPEN ROW lets them in -- no role is asked', () => {
        const s = chat('ConversationAccessCheck');
        expect(s).toMatch(/WHERE cm\.`ConversationID` = _ConversationID AND cm\.`UserID` = _UserID AND cm\.`LeftAt` IS NULL/);
        expect(s).not.toMatch(/ClubAccessGet|`ClubRoles`|`Role`|president|SafeguardingUserID|`Users`/);
        expect(conversationAccess({ exists: true, myStanding: null, clubStatus: 'active', closed: false, nonStaff: true, kind: 'group' }))
            .toEqual({ code: 117801, writeCode: 117801 });
        expect(FORBIDDEN_EXIT_CODES.has(117801)).toBe(true);
    });
    it('every chat proc that reads a message\'s text asks ConversationAccessCheck first -- except the safeguarding contact\'s / president\'s copies', () => {
        const readers = chatProcs().filter((p) => /(m|r|lm|k)\.`(Body|BodyEnc)`/.test(p.sql) || /`Body`,/.test(p.sql));
        const viaSafeguarding = ['ClubChatReportGet', 'ClubChatKeptOpen', 'ClubConcernGet'];
        for (const p of readers) {
            if (p.name === 'MessageSentSelect') continue; // internal: called by a send AFTER its ConversationAccessCheck
            if (p.name === 'ConversationsMine') {
                // the list IS the rule on many rows: only the caller's own open rows (and nothing for parents in setup)
                expect(p.sql).toMatch(/WHERE cm\.`UserID` = _UserID AND cm\.`LeftAt` IS NULL AND cm\.`HiddenAt` IS NULL/);
                continue;
            }
            if (p.name === 'MessageInsert' || p.name === 'MessageReportCreate' || p.name === 'MessageDelete') {
                expect(`${p.name}: ${String(p.name === 'MessageInsert' || /CALL `ConversationAccessCheck`/.test(p.sql))}`).toBe(`${p.name}: true`);
                continue;
            }
            const gate = viaSafeguarding.includes(p.name) ? /CALL `ChatSafeguardingWho`/ : /CALL `ConversationAccessCheck`/;
            expect(`${p.name}: ${String(gate.test(p.sql))}`).toBe(`${p.name}: true`);
        }
        for (const n of ['MessageSend', 'MessagePhotosSend', 'MessagePollCreate']) expect(before(chat(n), 'CALL `ConversationAccessCheck`', 'CALL `MessageSentSelect`')).toBe(true);
    });
    it('our admin\'s console gets counts only, and our admin\'s copy of an account\'s export carries no chat text', () => {
        const a = chat('AdminClubChatCounts');
        expect(a).not.toMatch(/`Body`|`BodyEnc`|`Title`|`Name`|`FromName`/);
        expect(a).toMatch(/IF mysysrole IS NULL OR mysysrole <> 0 THEN/);
        const user = readFileSync(join(API, 'src/modules/core/user/user.controller.ts'), 'utf8');
        expect(user).toMatch(/openExportedMessages\(groupSets\(retData\['data'\]\), \(\) => null\)/);
        expect(openExportedMessages({ messagesYouSent: [{ ConversationID: 1, Body: 'v1:abc' }] }, () => null).messagesYouSent[0].Body).toBeNull();
    });
});

describe('RULE 10: report a concern -- a form in ☰ to the safeguarding contact, with the note about the police (192) and the duty to report', () => {
    it('the concern is stored ENCRYPTED only, and goes to the contact, else to the presidents; the alert names the club only', () => {
        const t = readFileSync(join(API, 'mysql/tables/272_ConcernReports.sql'), 'utf8');
        expect(t).toMatch(/`BodyEnc`\s+text/);
        expect(t).not.toMatch(/`Text`|`Body` /);
        const s = chat('ConcernReportCreate');
        expect(s).toMatch(/IF mycontactok = 1 THEN[\s\S]+'chat_concern'[\s\S]+ELSE[\s\S]+r\.`Role` = 'president'/);
        expect(s).toMatch(/IF \(mys \+ myq \+ myp\) = 0 THEN\s+SELECT 117837 AS exit_code/);
        expect(src('chatSafeguarding.controller.ts')).toMatch(/this\.chat\.sealConcern\(body\.ClubID, body\.Text\)/);
        expect([CONCERN_MIN, CONCERN_MAX]).toEqual([10, 4000]);
    });
    it('the form says it: urgent cases to the police (192), and everybody in sport must report abuse (Zakon o sportu čl. 29/2)', () => {
        for (const lang of ['HR', 'EN']) {
            const t = JSON.parse(readFileSync(join(API, '../app/src/assets/i18n/app', `${lang}.json`), 'utf8')) as { concern: Record<string, string> };
            expect(t.concern.police).toMatch(/192/);
            expect(t.concern.duty).toMatch(/29/);
        }
    });
});

describe('THE ROSTER FOLLOWS IN THE SAME CALL: every proc that moves people calls ChatRosterSync (or its per-person form)', () => {
    it('each writer of MemberGroups, Guardians, ClubRoles, GroupCoaches, a person\'s account or birth date, or a group\'s switches', () => {
        const writes = (sql: string): boolean => /(INSERT( IGNORE)? INTO|UPDATE|DELETE[\s\S]{0,20}FROM) `(MemberGroups|Guardians|ClubRoles|GroupCoaches)`/.test(sql)
            || /UPDATE `Persons` SET[^;]*`(UserID|BirthDate)`/.test(sql)
            || /UPDATE `ClubGroups` SET[^;]*`(Active|ParentsChat)`/.test(sql);
        // reviewed: the erase empties the person's conversations itself; the age-18 step and the guardians' routes end links
        // through GuardianEnd; PersonKeepGuardiansSet changes no link; PersonEraseIfOrphan / PersonAccountSync touch a person
        // no club points at / the name; the sign-up form's TakesNewMembers is no roster; the claim code / invite batches
        // call MemberClaimApply / GuardianAttach; task 21's ChildWorkBanGroupsEnforce is CALLED BY ChatRosterSync (its first step)
        const reviewed = new Set(['AdminUserErase', 'GuardiansAge18Run', 'PersonKeepGuardiansSet', 'PersonEraseIfOrphan', 'PersonAccountSync',
            'ClubSignupFormSave', 'ClubMemberGuardianEnd', 'GuardianRemove', 'AdminGuardianRemove', 'GuardianInviteAttach', 'ChildWorkBanGroupsEnforce']);
        const offenders = allProcs().filter((p) => writes(p.sql) && !reviewed.has(p.name) && !/CALL `ChatRosterSync(Person)?`\(/.test(p.sql)).map((p) => p.name);
        expect(offenders).toEqual([]);
        for (const n of ['ClubMemberGroupsSet', 'ClubMemberLeftSet', 'ClubMemberSave', 'ClubSeasonNew', 'ClubImportApply', 'ClubSignupRequestDecide', 'ClubMemberRequestDecide']) {
            const dir = ['ClubSeasonNew'].includes(n) ? 'Structure' : n === 'ClubImportApply' ? 'Import' : n === 'ClubSignupRequestDecide' ? 'Signup' : n === 'ClubMemberRequestDecide' ? 'Claims' : 'Members';
            // INSIDE the caller's transaction: before its COMMIT
            expect(`${n}: ${String(before(proc(dir, n), 'CALL `ChatRosterSync`', 'COMMIT;'))}`).toBe(`${n}: true`);
        }
        for (const [dir, n] of [['Guardians', 'GuardianAttach'], ['Guardians', 'GuardianEnd'], ['Guardians', 'GuardianLevelSet'], ['Claims', 'MemberClaimApply'], ['Persons', 'PersonUpdate'], ['Guardians', 'GuardianInviteAttach']]) {
            expect(`${n}: ${String(/CALL `ChatRosterSyncPerson`\(/.test(proc(dir, n)))}`).toBe(`${n}: true`);
        }
        // the routes that end a guardian's link go through GuardianEnd, the age-18 step too
        for (const [dir, n] of [['Claims', 'ClubMemberGuardianEnd'], ['Guardians', 'GuardianRemove'], ['Guardians', 'AdminGuardianRemove'], ['Claims', 'GuardiansAge18Run']]) {
            expect(`${n}: ${String(/CALL `GuardianEnd`\(/.test(proc(dir, n)))}`).toBe(`${n}: true`);
        }
        // the sync itself opens no transaction (it runs inside the caller's) and never leaks NOT FOUND into a caller's cursor
        const s = chat('ChatRosterSync');
        expect(s).not.toMatch(/START TRANSACTION|COMMIT/);
        expect(s).toMatch(/DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;/);
    });
    it('helpers are in no conversation: the roster reads only FULL guardian links', () => {
        const s = chat('ChatRosterSync');
        // each join on Guardians, up to the next join or WHERE (a join runs over two lines)
        const links = [...s.matchAll(/`Guardians` gd ON [\s\S]*?(?=INNER JOIN|LEFT JOIN|WHERE)/g)].map((m) => m[0]);
        expect(links.length).toBeGreaterThan(2);
        for (const l of links) expect(l).toMatch(/gd\.`Level` = 'full'/);
        const x = demo();
        x.guardians = x.guardians.map((g) => ({ ...g, level: 'helper' as const }));
        expect(membersOf(x, 'group:11')).toBe('3:staff 4:staff');
    });
    it('the system conversations: staff all roles, board the board; a parents\' conversation only while switched on and the group has minors', () => {
        expect(membersOf(demo(), 'staff')).toBe('3:staff 4:staff 10:staff');
        expect(membersOf(demo(), 'board')).toBe('10:staff');
        expect(membersOf(demo(), 'parents:11')).toBe('-');
        const x = demo();
        x.groups[0].parentsChat = true;
        expect(membersOf(x, 'parents:11')).toBe('3:staff 4:staff 61:guardian 62:guardian 71:guardian');
        x.excluded = [3];
        expect(membersOf(x, 'group:11')).toBe('4:staff 61:guardian 62:guardian 71:guardian'); // task 21: kept out as staff
        expect(membersOf(x, 'staff')).toContain('3:staff');
    });
});

describe('THE TEXT IS ENCRYPTED AT REST (PLAN §5.7: task 02\'s field-encryption helper)', () => {
    const K = 'a'.repeat(64);
    const service = (): ChatService => {
        const prev = process.env.FIELD_ENCRYPTION_KEY;
        process.env.FIELD_ENCRYPTION_KEY = K;
        const crypto = new FieldCryptoService();
        crypto.onModuleInit();
        process.env.FIELD_ENCRYPTION_KEY = prev;
        return new ChatService({} as never, crypto);
    };
    it('a message is sealed for its conversation: ciphertext, not the text; it opens there and nowhere else', () => {
        const c = service();
        const enc = c.sealBody(17, 'Trening sutra u 17:00, ponesite vodu');
        expect(isEncryptedField(enc)).toBe(true);
        expect(enc).not.toContain('Trening');
        expect(c.openBody(17, enc)).toBe('Trening sutra u 17:00, ponesite vodu');
        expect(c.openBody(18, enc)).toBeNull();
        expect(c.sealBody(17, '')).toBe('');
        const keys = loadFieldKeys({ FIELD_ENCRYPTION_KEY: K } as NodeJS.ProcessEnv);
        expect(decryptField(keys, chatContext(17), enc)).toBe('Trening sutra u 17:00, ponesite vodu');
        expect(decryptField(keys, reportContext(1), encryptField(keys, reportContext(1), 'x'))).toBe('x');
        expect(decryptField(keys, concernContext(1), encryptField(keys, reportContext(1), 'x'))).toBeNull();
    });
    it('without a key nothing is stored (117844), never a plain value', () => {
        const prev = process.env.FIELD_ENCRYPTION_KEY;
        delete process.env.FIELD_ENCRYPTION_KEY;
        const crypto = new FieldCryptoService();
        crypto.onModuleInit();
        process.env.FIELD_ENCRYPTION_KEY = prev;
        expect(() => new ChatService({} as never, crypto).sealBody(1, 'x')).toThrow('117844');
    });
    it('the controllers hand the procs ciphertext only, and log no text', () => {
        const c = src('chat.controller.ts');
        expect(c).toMatch(/const enc = this\.chat\.sealBody\(p\.ConversationID, body\.Body\);\s+const row = pickRow\(\(await this\.chat\.send\(requestID, userID, p\.ConversationID, enc,/);
        expect(c).toMatch(/this\.chat\.sealBody\(conv, body\.Question\),\s+body\.Options\.map\(\(o\) => this\.chat\.sealBody\(conv, o\.trim\(\)\)\)/);
        for (const f of ['chat.controller.ts', 'chatSafeguarding.controller.ts', 'chat.service.ts', 'chatNotify.service.ts', 'chatJobs.worker.ts']) {
            for (const m of src(f).matchAll(/this\.logger\.(log|warn|error)\(\{[^}]*\}/g)) expect(`${f}: ${m[0]}`).not.toMatch(/Body|Text|Note|Reason|plain|body\./);
        }
        // the procs store what they get and never build a text of their own into a message (system lines aside)
        expect(chat('MessageSend')).toMatch(/CALL `MessageInsert`\(_ConversationID, myclub, _UserID, 'text', _BodyEnc,/);
    });
});

describe('poll options, the DTOs', () => {
    it('2..10 options, different, at most 100 characters', () => {
        expect(pollOptionsValid(['Da', 'Ne'])).toBe(true);
        expect(pollOptionsValid(['Pizza', 'pizza'])).toBe(false);
        expect(pollOptionsValid(['Da'])).toBe(false);
        expect(pollOptionsValid(['Da', 'x'.repeat(101)])).toBe(false);
    });
    it('the DTOs refuse what the procs would', () => {
        expect(codes(plainToInstance(SendMessageDto, { Body: '' }))).toContain('42141');
        expect(codes(plainToInstance(SendMessageDto, { Body: 'x'.repeat(4001) }))).toContain('42141');
        expect(codes(plainToInstance(SendMessageDto, { Body: 'Bok', ReplyToMessageID: 3 }))).toEqual([]);
        expect(codes(plainToInstance(CreatePollDto, { Question: 'Tko dolazi?', Options: ['Da'] }))).toContain('42142');
        expect(codes(plainToInstance(ReactionDto, { Emoji: '💩' }))).toContain('42143');
        expect(codes(plainToInstance(ReactionDto, { Emoji: '👍' }))).toEqual([]);
        expect(codes(plainToInstance(ReportDto, { Reason: 'spam' }))).toContain('42145');
        expect(codes(plainToInstance(KeptOpenDto, { Reason: 'kratko' }))).toContain('42147');
        expect(codes(plainToInstance(ConcernDto, { ClubID: 1, Text: 'premalo' }))).toContain('42146');
        expect(codes(plainToInstance(ConcernDto, { ClubID: 1, Text: 'Trener viče na djecu na svakom treningu.' }))).toEqual([]);
    });
});

describe('the twin of the access check, in its order', () => {
    const base = { exists: true, myStanding: 'guardian' as const, closed: false, nonStaff: true, kind: 'group' as const };
    it('setup: staff read and write their own, parents nothing yet; paused / closed: read only; a closed conversation: read only', () => {
        expect(conversationAccess({ ...base, clubStatus: 'setup' })).toEqual({ code: 117009, writeCode: 117009 });
        expect(conversationAccess({ ...base, myStanding: 'staff', clubStatus: 'setup' })).toEqual({ code: 0, writeCode: 117009 });
        expect(conversationAccess({ ...base, myStanding: 'staff', nonStaff: false, clubStatus: 'setup', kind: 'staff' })).toEqual({ code: 0, writeCode: 0 });
        expect(conversationAccess({ ...base, clubStatus: 'paused' })).toEqual({ code: 0, writeCode: 117004 });
        expect(conversationAccess({ ...base, clubStatus: 'closed' })).toEqual({ code: 0, writeCode: 117003 });
        expect(conversationAccess({ ...base, clubStatus: 'active', closed: true })).toEqual({ code: 0, writeCode: 117802 });
        expect(conversationAccess({ ...base, clubStatus: 'active' })).toEqual({ code: 0, writeCode: 0 });
    });
    it('the proc asks in the same order', () => {
        const s = chat('ConversationAccessCheck');
        const order = ['SET _ClubID = 0, _Kind = \'\', _Code = 117801', "CALL `ClubSendCheck`(_ClubID, 'parents', mysend)", 'CALL `ClubWriteCheck`(_ClubID, mywc)',
            'SET _WriteCode = 117802', "CALL `ClubSendCheck`(_ClubID, IF(mynonstaff > 0, 'parents', 'staff'), mysend)", "IF _Kind = 'direct' THEN"];
        let at = 0;
        for (const step of order) { const i = s.indexOf(step, at); expect(`${step}: ${String(i > -1)}`).toBe(`${step}: true`); at = i; }
    });
});

describe('the twin of the roster against a random roster (the SQL runs against the same in chat.db.spec.ts)', () => {
    it('is deterministic and puts staff first, then the player, then the guardian', () => {
        const x = demo();
        // the coach of U11 is also Luka's father: in as staff
        x.guardians.push({ memberID: 6, userID: 3, level: 'full', ended: false });
        expect(membersOf(x, 'group:11')).toBe('3:staff 4:staff 61:guardian 62:guardian 71:guardian');
        // a member who left and an ended link drop out
        x.members[1].left = true;
        x.guardians = x.guardians.map((g) => (g.userID === 62 ? { ...g, ended: true } : g));
        expect(membersOf(x, 'group:11')).toBe('3:staff 4:staff 61:guardian');
    });
});
