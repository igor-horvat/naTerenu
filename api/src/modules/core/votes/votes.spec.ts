import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES } from '../../../common/database/exitStatus';
import { BodyMembersDto, ObjectionAddDto, RollCorrectDto, StatuteDraftDto, VoteCreateDto } from './dto';
import { rollCells, rollHeadLines, rollPdfName } from './voteRollPdf';
import {
    DECISION_TYPES, DEFAULT_BODIES, DEFAULT_DECISION_TYPES, REASON_TEXT, ROLL_REASONS, type RollMember, type RollRules, type StatuteInput, ageOn,
    articleText, boardOf, mayConfirm, rollEntry, rollOpen, statuteRefusal, voteLabel, voteNotice,
} from './voteRules';

const API = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(API, p), 'utf8');
const strip = (sql: string): string => sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--([ \t][^\n]*)?$/gm, ' ');
const proc = (name: string): string => strip(read(`mysql/proc/Votes/${name}.sql`));
const allProcs = (): { dir: string; name: string; sql: string }[] => readdirSync(join(API, 'mysql/proc'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ dir: d.name, name: f.replace(/\.sql$/, ''), sql: strip(readFileSync(join(API, 'mysql/proc', d.name, f), 'utf8')) })));
const VOTE_PROCS = readdirSync(join(API, 'mysql/proc/Votes')).filter((f) => f.endsWith('.sql')).map((f) => f.replace(/\.sql$/, ''));
/** Called by other procs only (no caller of their own to check); VoteAuditSets also by bin/CheckVoteChain.js, never by a route. */
const INTERNAL = ['VoteBoardAccess', 'VoteNumberNext', 'VoteRollFill', 'VoteRollChangeApply',
    // task 81
    'VoteChainAdd', 'VoteContentBuild', 'VoteMineFill', 'VoteTellFill', 'VoteOpenApply', 'VoteCountFill', 'VoteFinishApply', 'VoteRemindApply',
    'VoteTickApply', 'VoteTick', 'VoteBallotSets', 'VoteAuditSets'];
/** The minute job's (votes.step.ts): no caller to ask, the service calls it. */
const JOB = ['VotesTickDue'];
const TABLES = ['356_ClubStatutes', '357_StatuteBodies', '358_StatuteDecisionTypes', '359_ClubBodyMembers', '360_Votes', '361_VoteCounters',
    '362_VoteRoll', '363_VoteRollChanges', '364_VoteObjections'];

const TODAY = '2027-03-01';
const statute = (over: Partial<StatuteInput> = {}): StatuteInput => ({
    AdoptedOn: '2024-03-28', Reference: 'Statut NK Primjer, 28. 3. 2024.', VoterCategories: ['active', 'executive'], VotersArticle: '12',
    FeeRule: 'none', FeeArticle: '', MinorsVote: 0, MinorsArticle: '', ParentVotes: 0, ParentVotesArticle: '', ProxiesAllowed: 0, ProxyLimit: 0,
    ProxiesArticle: '', SecretAllowed: 1, SecretArticle: '21',
    Bodies: [{ Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: 1, EVoteArticle: '20' }],
    Types: DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t })),
    ...over,
});

/**
 * TASK 80 (PLAN §4.25): THE STATUTE'S RULES, THE KINDS OF DECISION AND THE VOTER ROLL -- the pure rules, then the procs read for the
 * rules the database runs hold (votes.db.spec.ts runs VoteRollFill against rollEntry on random members, the freeze, the counter).
 */
describe('the statute\'s rules: every rule that says something names its article; the defaults are proposals', () => {
    it('a whole statute passes; the rules that do not fit together are 42255', () => {
        expect(statuteRefusal(statute(), TODAY)).toBe('');
        expect(statuteRefusal(statute({ Bodies: [] }), TODAY)).toBe('42255');
        expect(statuteRefusal(statute({ Bodies: [...statute().Bodies, ...statute().Bodies] }), TODAY)).toBe('42255');
        expect(statuteRefusal(statute({ Types: statute().Types.slice(1) }), TODAY)).toBe('42255');
        expect(statuteRefusal(statute({ Types: statute().Types.map((t) => (t.TypeCode === 'fee' ? { ...t, Body: 'board' as const } : t)) }), TODAY)).toBe('42255');
        expect(statuteRefusal(statute({ SecretAllowed: 0, SecretArticle: '' }), TODAY)).toBe('42255');   // the election is secret by default
        expect(statuteRefusal(statute({ VoterCategories: [] }), TODAY)).toBe('42255');
        expect(statuteRefusal(statute({ ProxiesAllowed: 1, ProxyLimit: 0, ProxiesArticle: '14' }), TODAY)).toBe('42255');
        expect(statuteRefusal(statute({ AdoptedOn: '2027-03-02' }), TODAY)).toBe('42255');
    });
    it('42256: who votes, each body and its quorum, electronic voting, the fee, minors, a parent, proxies, secret ballots -- each with its article', () => {
        expect(statuteRefusal(statute({ VotersArticle: ' ' }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ FeeRule: 'membership' }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ FeeRule: 'membership', FeeArticle: '13' }), TODAY)).toBe('');
        expect(statuteRefusal(statute({ MinorsVote: 1 }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ ParentVotes: 1 }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ ProxiesAllowed: 1, ProxyLimit: 2 }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ SecretArticle: '' }), TODAY)).toBe('42256');
        const body = statute().Bodies[0];
        expect(statuteRefusal(statute({ Bodies: [{ ...body, Article: '' }] }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ Bodies: [{ ...body, QuorumArticle: '' }] }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ Bodies: [{ ...body, Quorum: 'none', QuorumArticle: '' }] }), TODAY)).toBe('');
        expect(statuteRefusal(statute({ Bodies: [{ ...body, EVoteArticle: '' }] }), TODAY)).toBe('42256');
        expect(statuteRefusal(statute({ Bodies: [{ ...body, EVote: 0, EVoteArticle: '' }] }), TODAY)).toBe('');
        // a kind's article may stay empty: then it is the app's proposal
        expect(statuteRefusal(statute({ Types: statute().Types.map((t) => ({ ...t, Article: '' })) }), TODAY)).toBe('');
    });
    it('the defaults: the assembly only, all six kinds with a source each; no electronic voting until the statute says so', () => {
        expect(DEFAULT_BODIES).toEqual([{ Body: 'assembly', Article: '', Quorum: 'half', QuorumArticle: '', EVote: 0, EVoteArticle: '', NoticeDays: 0, NoticeArticle: '',
            // task 82: in person only, a tie not adopted, no wait for a quorum -- until the statute says otherwise
            Remote: 0, RemoteArticle: '', TieRule: 'not_adopted', TieArticle: '', WaitMinutes: 0, WaitQuorum: 'none', WaitArticle: '' }]);
        expect(DEFAULT_DECISION_TYPES.map((t) => t.TypeCode)).toEqual([...DECISION_TYPES]);
        for (const t of DEFAULT_DECISION_TYPES) {
            expect(t.Article).toBe('');
            expect(t.source.hr.length).toBeGreaterThan(20);
            expect(t.source.en.length).toBeGreaterThan(20);
        }
        expect(DEFAULT_DECISION_TYPES.find((t) => t.TypeCode === 'statute_change')?.Majority).toBe('all_two_thirds');
        expect(DEFAULT_DECISION_TYPES.find((t) => t.TypeCode === 'election')?.Secret).toBe(1);
        // the controller sends them with their source, in the reader's language
        expect(read('src/modules/core/votes/votes.controller.ts')).toMatch(/defaults: \{ Bodies: DEFAULT_BODIES, Types: DEFAULT_DECISION_TYPES\.map\(\(\{ source, \.\.\.t \}\) => \(\{ \.\.\.t, Source: source\[lang\] \}\)\) \}/);
    });
    it('the DTO: articles of 30 characters at most, the six kinds, a body list of at most 30, an ISO start', () => {
        const codes = (cls: new () => object, o: object): string[] => validateSync(plainToInstance(cls, o) as object)
            .flatMap(function flat(e): string[] { return [...Object.values(e.constraints ?? {}), ...(e.children ?? []).flatMap(flat)]; });
        const good = { ...statute(), AdoptedOn: '2024-03-28' };
        expect(codes(StatuteDraftDto, good)).toEqual([]);
        expect(codes(StatuteDraftDto, { ...good, VotersArticle: 'x'.repeat(31) })).toContain('42255');
        expect(codes(StatuteDraftDto, { ...good, VotersArticle: '12<script>' })).toContain('42255');
        expect(codes(StatuteDraftDto, { ...good, VoterCategories: ['king'] })).toContain('42255');
        expect(codes(BodyMembersDto, { MemberIDs: Array.from({ length: 31 }, (_, i) => i + 1) })).toContain('42262');
        const call = { EndsAt: '2027-03-12T17:00:00Z', Proposals: [{ Title: 'Godišnje izvješće', Kind: 'yes_no' }] };   // task 81
        expect(codes(VoteCreateDto, { Title: 'Godišnja skupština 2027.', TypeCode: 'annual_report', StartsAt: '2027-03-10T17:00:00Z', ...call })).toEqual([]);
        expect(codes(VoteCreateDto, { Title: 'Dva\nretka', TypeCode: 'annual_report', StartsAt: '2027-03-10T17:00:00Z', ...call })).toContain('42257');
        expect(codes(VoteCreateDto, { Title: 'Skupština', TypeCode: 'budget', StartsAt: '2027-03-10', ...call })).toContain('42257');
        expect(codes(RollCorrectDto, { Eligible: 1, Note: 'ok' })).toContain('42258');
        expect(codes(ObjectionAddDto, { MemberID: 5, Text: 'ne' })).toContain('42259');
    });
    it('confirming: any board member but the one who typed it; the console\'s buttons from the roles', () => {
        expect(mayConfirm(7, 3, true)).toBe(true);
        expect(mayConfirm(3, 3, true)).toBe(false);
        expect(mayConfirm(7, 3, false)).toBe(false);
        expect(mayConfirm(7, null, true)).toBe(false);
        expect(boardOf(['treasurer'])).toEqual({ board: true, types: false, enters: false });
        expect(boardOf(['president'])).toEqual({ board: true, types: true, enters: true });
        expect(boardOf(['secretary', 'coach'])).toEqual({ board: true, types: false, enters: true });
        expect(boardOf(['coach', 'team_manager'])).toEqual({ board: false, types: false, enters: false });
    });
});

const member = (over: Partial<RollMember> = {}): RollMember => ({ Category: 'active', Age: 30, OwnAccount: true, Consent: false, FeeOwed: false, ...over });
const rules = (over: Partial<RollRules> = {}): RollRules => ({ Body: 'assembly', VoterCategories: ['active', 'executive'], FeeRule: 'none', MinorsVote: false, ParentVotes: false, ...over });

describe('the roll: who may vote on the day of the call, and why not -- in the proc\'s order', () => {
    it('an adult active member votes; each reason in its order, the first that holds', () => {
        expect(rollEntry(member(), rules())).toEqual({ Eligible: 1, Reason: '', Casts: 'self' });
        expect(rollEntry(member({ Category: 'honorary' }), rules())).toEqual({ Eligible: 0, Reason: 'category', Casts: 'self' });
        // the category comes first, even for a child
        expect(rollEntry(member({ Category: 'honorary', Age: 9 }), rules()).Reason).toBe('category');
        expect(rollEntry(member({ Age: null, OwnAccount: false }), rules()).Reason).toBe('no_birth_date');
        expect(rollEntry(member({ Age: null, OwnAccount: true }), rules()).Reason).toBe('');      // an own account and no date: an adult
        expect(rollEntry(member({ Age: 13 }), rules()).Reason).toBe('minor_under14');
        expect(rollEntry(member({ Age: 14 }), rules()).Reason).toBe('minor_not_allowed');
        expect(rollEntry(member({ Age: 17 }), rules({ MinorsVote: true })).Reason).toBe('minor_no_consent');
        expect(rollEntry(member({ Age: 17, Consent: true }), rules({ MinorsVote: true })).Reason).toBe('');
        expect(rollEntry(member({ Age: 18 }), rules()).Reason).toBe('');                         // 18: of full age, no consent asked
        expect(rollEntry(member({ FeeOwed: true }), rules()).Reason).toBe('');                   // the statute names no fee rule
        expect(rollEntry(member({ FeeOwed: true }), rules({ FeeRule: 'membership' })).Reason).toBe('fee_unpaid');
        expect(rollEntry(member({ Age: 15, Consent: true, FeeOwed: true }), rules({ MinorsVote: true, FeeRule: 'any' })).Reason).toBe('fee_unpaid');
    });
    it('A PARENT NEVER VOTES IN A CHILD\'S NAME unless the statute says so: then for a child under 14 only, the checks go on', () => {
        expect(rollEntry(member({ Age: 10 }), rules()).Casts).toBe('self');
        expect(rollEntry(member({ Age: 10 }), rules({ ParentVotes: true }))).toEqual({ Eligible: 1, Reason: '', Casts: 'guardian' });
        expect(rollEntry(member({ Age: 10, FeeOwed: true }), rules({ ParentVotes: true, FeeRule: 'membership' }))).toEqual({ Eligible: 0, Reason: 'fee_unpaid', Casts: 'guardian' });
        // 14-17 vote themselves (with the written consent), never through a parent
        expect(rollEntry(member({ Age: 15, Consent: true }), rules({ ParentVotes: true, MinorsVote: true })).Casts).toBe('self');
    });
    it('a body\'s members always vote (the statute put them there)', () => {
        expect(rollEntry(member({ Category: 'honorary', Age: null, OwnAccount: false, FeeOwed: true }), rules({ Body: 'board', FeeRule: 'any' })))
            .toEqual({ Eligible: 1, Reason: '', Casts: 'self' });
    });
    it('the age is whole years on the day, as TIMESTAMPDIFF; none without a date', () => {
        expect(ageOn('2013-03-01', '2027-03-01')).toBe(14);
        expect(ageOn('2013-03-02', '2027-03-01')).toBe(13);
        expect(ageOn('2009-02-28', '2027-02-28')).toBe(18);
        expect(ageOn(null, '2027-03-01')).toBeNull();
        expect(ageOn('2030-01-01', '2027-03-01')).toBe(0);
    });
    it('every reason has its text in both languages; the roll\'s PDF says it the same way', () => {
        for (const r of ROLL_REASONS) for (const l of ['hr', 'en'] as const) expect(REASON_TEXT[l][r].length).toBeGreaterThan(5);
        const row = { MemberNo: 7, Name: 'Ana', Surname: 'Kovač', Category: 'active', Eligible: 0, Reason: 'fee_unpaid', AddedLater: 0, Casts: 'self' };
        expect(rollCells(row, 'hr').why).toContain(REASON_TEXT.hr.fee_unpaid);
        expect(rollCells(row, 'hr').right).toBe('Ne');
        // the roll is open for corrections and objections while called and not yet opened
        const now = new Date('2027-03-01T10:00:00Z');
        expect(rollOpen('called', '2027-03-10T17:00:00Z', now)).toBe(true);
        expect(rollOpen('called', '2027-03-01T09:59:59Z', now)).toBe(false);
        expect(rollOpen('cancelled', '2027-03-10T17:00:00Z', now)).toBe(false);
    });
    it('the table\'s enum of reasons is the rules\' list; the change log names only real reasons', () => {
        const t = read('mysql/tables/362_VoteRoll.sql');
        const en = /`Reason`\s+enum\(([^)]*)\)/.exec(t)?.[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')) ?? [];
        expect(en).toEqual([...ROLL_REASONS]);
        const f = proc('VoteRollFill');
        for (const r of ROLL_REASONS.filter((x) => x && x !== 'corrected')) expect({ r, inFill: f.includes(`'${r}'`) }).toEqual({ r, inFill: true });
    });
});

describe('WITHOUT A STATUTE CLAUSE FOR ELECTRONIC VOTING A VOTE IS ONLY A CONSULTATION -- on every screen, alert and paper', () => {
    it('the notice: a consultation says so first and never calls it a decision; a binding vote names its article', () => {
        const c = voteNotice({ Binding: 0, Body: 'assembly' }, 'hr');
        expect(c.startsWith('Savjetovanje, nije odluka kluba:')).toBe(true);
        expect(c).toContain('ne predviđa elektroničko glasanje skupštine');
        expect(voteNotice({ Binding: 0, Body: 'board' }, 'en').startsWith('A consultation, not a decision of the club:')).toBe(true);
        expect(voteNotice({ Binding: 1, Body: 'assembly', EVoteArticle: '20' }, 'hr')).toBe('Obvezujuće glasanje: statut kluba (čl. 20) predviđa elektroničko glasanje skupštine.');
        expect(voteNotice({ Binding: '1', Body: 'supervisory', EVoteArticle: '' }, 'en')).toBe('A binding vote: the club\'s statute provides for electronic voting of the supervisory board.');
        expect(articleText(' 12. st. 2 ', 'hr')).toBe('čl. 12. st. 2');
    });
    it('the call copies Binding from the body\'s EVote ONLY; the alert starts with "Savjetovanje, nije odluka kluba" for a consultation', () => {
        const c = proc('ClubVoteCreate');
        expect(c).toMatch(/IF\(myevote = 1, 1, 0\), IF\(myevote = 1, myeart, ''\)/);
        expect(c).toMatch(/IF\(myevote = 1, IF\(t\.`LangID` = 1, 'Vote', 'Glasanje'\),\s+IF\(t\.`LangID` = 1, 'Consultation, not a decision of the club', 'Savjetovanje, nije odluka kluba'\)\)/);
        // the rules a vote is called under are copied into it: a later statute does not change a called vote
        for (const col of ['Majority', 'Quorum', 'QuorumArticle', 'Secret', 'TypeArticle', 'Binding', 'EVoteArticle']) expect(c).toContain(`\`${col}\``);
        // every answer about a vote carries the notice
        const ctl = read('src/modules/core/votes/votes.controller.ts');
        expect((ctl.match(/withNotice\(/g) ?? []).length).toBe(5);   // mine, mineGet, list, preview, get
    });
    it('the roll\'s PDF: the notice on every page, the vote\'s number and the roll\'s day in its head', () => {
        const vote = { No: 1, Year: 2027, Title: 'Godišnja skupština', Binding: 0, Body: 'assembly', RollDate: '2027-03-01', ClubName: 'NK Primjer', TypeCode: 'annual_report', RollSize: 3, RollEligible: 2 };
        const head = rollHeadLines(vote, 'hr').join('\n');
        expect(head).toContain('1/2027');
        expect(head).toContain('2027');
        const pdf = read('src/modules/core/votes/voteRollPdf.ts');
        expect(pdf).toMatch(/voteNotice\(/);
        expect(rollPdfName(vote, 'hr')).toMatch(/\.pdf$/);
        expect(voteLabel(1, 2027)).toBe('1/2027');
    });
    it('the polls of task 24 stay as they are: always advisory, no statute involved', () => {
        expect(read('src/modules/core/glas/pollRules.ts')).toContain('POLL_NOTICE');
        for (const p of allProcs().filter((x) => x.dir === 'Glas')) expect({ p: p.name, statute: /ClubStatutes|VoteRoll/.test(p.sql) }).toEqual({ p: p.name, statute: false });
    });
});

describe('the procs: who, in which order; one writer each; nothing frozen ever changes', () => {
    it('every public proc asks its caller first: the board through VoteBoardAccess, a member or a parent through MemberAccessCheck / the own-and-full rule', () => {
        for (const n of VOTE_PROCS.filter((x) => !INTERNAL.includes(x) && !JOB.includes(x))) {
            const s = proc(n);
            const first = Math.min(...['CALL `VoteBoardAccess`(', 'CALL `MemberAccessCheck`(', 'INSERT IGNORE INTO `tmpVoteMine`', 'myby <> IFNULL(_UserID, 0)', 'CALL `VoteMineFill`(']
                .map((k) => s.indexOf(k)).filter((i) => i >= 0));
            expect({ n, asks: Number.isFinite(first) }).toEqual({ n, asks: true });
            for (const w of ['START TRANSACTION', 'INSERT INTO `Votes`', 'UPDATE `ClubStatutes`']) {
                if (s.includes(w)) expect({ n, w, before: first < s.indexOf(w) }).toEqual({ n, w, before: true });
            }
        }
        expect(proc('VoteBoardAccess')).toMatch(/CALL `ClubAccessGet`\(_ClubID, _UserID/);
    });
    it('A WRITE ASKS ClubWriteCheck AFTER THE ROLE; whatever is sent in the club\'s name asks ClubSendCheck', () => {
        const writers = ['ClubStatuteDraftSave', 'ClubStatuteConfirm', 'ClubStatuteReturn', 'ClubBodyMembersSet', 'ClubVoteCreate', 'VoteRollCorrect',
            'VoteCancel', 'VoteObjectionAdd', 'VoteObjectionWithdraw', 'VoteObjectionDecide'];
        for (const n of writers) {
            const s = proc(n);
            const role = Math.min(...['CALL `VoteBoardAccess`(', 'CALL `MemberAccessCheck`(', 'myby <> IFNULL(_UserID, 0)'].map((k) => s.indexOf(k)).filter((i) => i >= 0));
            expect({ n, write: Number.isFinite(role) && s.search(/CALL `Club(?:Feature)?WriteCheck`\(/) > role }).toEqual({ n, write: true });
        }
        expect(proc('ClubVoteCreate')).toMatch(/CALL `ClubSendCheck`\(_ClubID, 'parents', mysendcode\)/);
        expect(proc('VoteCancel')).toMatch(/CALL `ClubSendCheck`\(/);
        expect(proc('VoteObjectionAdd')).toMatch(/CALL `ClubSendCheck`\(myclub, 'staff'/);
        expect(proc('VoteObjectionDecide')).toMatch(/CALL `ClubSendCheck`\(/);
        // readers write nothing
        for (const n of ['ClubStatuteGet', 'ClubVotesList', 'VoteGet', 'VotesMine', 'VoteMineGet']) {
            expect({ n, writes: /(INSERT INTO|UPDATE|DELETE FROM) `(?!tmp)[A-Z]\w*`/.test(proc(n)) }).toEqual({ n, writes: false });
        }
    });
    it('THE PRESIDENT TYPES (118222), ANOTHER BOARD MEMBER CONFIRMS (118223); a confirmed version is never edited, only replaced', () => {
        expect(proc('ClubStatuteDraftSave')).toMatch(/IF mypres = 0 THEN\s+SELECT 118222/);
        for (const n of ['ClubStatuteConfirm', 'ClubStatuteReturn']) expect(proc(n)).toMatch(/IF IFNULL\(mytypist, 0\) = _UserID THEN\s+ROLLBACK;\s+SELECT 118223/);
        for (const p of allProcs()) {
            const s = p.sql;
            for (const m of s.matchAll(/UPDATE `ClubStatutes` s\s+SET([\s\S]*?);/g)) {
                const stmt = m[0];
                const ok = /WHERE s\.`StatuteID` = (_StatuteID|mydraft) AND s\.`Status` = 'draft'/.test(stmt) || /SET s\.`Status` = 'replaced'[\s\S]*s\.`Status` = 'confirmed'/.test(stmt);
                expect({ p: p.name, ok }).toEqual({ p: p.name, ok: true });
            }
            for (const t of ['StatuteBodies', 'StatuteDecisionTypes']) {
                if (new RegExp(`(UPDATE|DELETE FROM) \`${t}\``).test(s)) {
                    expect({ p: p.name, t }).toEqual({ p: 'ClubStatuteDraftSave', t });
                    expect(s).toMatch(new RegExp(`DELETE FROM \`${t}\` WHERE \`StatuteID\` = mydraft\\s+AND EXISTS \\(SELECT 1 FROM \`ClubStatutes\` s WHERE s\\.\`StatuteID\` = mydraft AND s\\.\`Status\` = 'draft'\\)`));
                }
            }
        }
    });
    it('THE ROLL IS FROZEN: inserted at the call, changed only by the one writer (VoteRollChangeApply) with its log row; the frozen columns never move', () => {
        const writers: Record<string, string[]> = {};
        for (const p of allProcs()) {
            for (const t of ['VoteRoll', 'VoteRollChanges', 'Votes', 'VoteCounters']) {
                for (const k of ['INSERT INTO', 'UPDATE', 'DELETE FROM']) {
                    if (new RegExp(`${k} \`${t}\`(\\s|\\()`).test(p.sql)) (writers[`${k} ${t}`] ??= []).push(p.name);
                }
            }
            expect({ p: p.name, frozen: /`Frozen(Eligible|Reason)` =/.test(p.sql) }).toEqual({ p: p.name, frozen: false });
        }
        // task 82: a session freezes its roll at its call as a vote does, and each round copies the session's frozen roll
        expect(writers['INSERT INTO VoteRoll']?.sort()).toEqual(['AssemblyCreate', 'AssemblyRoundOpen', 'ClubVoteCreate', 'VoteRollChangeApply']);
        expect(writers['UPDATE VoteRoll']).toEqual(['VoteRollChangeApply']);
        expect(writers['INSERT INTO VoteRollChanges']).toEqual(['VoteRollChangeApply']);
        expect(writers['UPDATE VoteRollChanges']).toEqual(['AdminUserErase']);       // the erase anonymises the board member, nothing else
        expect(writers['INSERT INTO Votes']?.sort()).toEqual(['AssemblyCreate', 'AssemblyRoundOpen', 'ClubVoteCreate']);
        // task 81: the clock (opened, counted, reminded) and the register's entry write their own columns; nothing edits the rules or the roll
        // task 82: a session's opening, end and postponing the same
        expect(writers['UPDATE Votes']?.sort()).toEqual(['AdminUserErase', 'AssemblyEnd', 'AssemblyOpen', 'AssemblyPostpone', 'VoteCancel', 'VoteDecisionEnter',
            'VoteFinishApply', 'VoteOpenApply', 'VoteRemindApply']);
        expect(writers['INSERT INTO VoteCounters']).toEqual(['VoteNumberNext']);
        for (const t of ['VoteRoll', 'VoteRollChanges', 'Votes', 'VoteCounters']) expect(writers[`DELETE FROM ${t}`]).toBeUndefined();
        // the erase changes only who did it, never the roll's rows
        expect(read('mysql/proc/Users/AdminUserErase.sql')).toMatch(/UPDATE `VoteRollChanges` SET `ByUserID` = NULL, `ByName` = myformer WHERE `ByUserID` = _TargetUserID;/);
        const cancel = proc('VoteCancel');
        expect(cancel).toMatch(/UPDATE `Votes` v\s+SET v\.`Status` = 'cancelled', v\.`CancelledByUserID` = _UserID, v\.`CancelledByName` = IFNULL\(myname, ''\),\s+v\.`CancelledAt` = UTC_TIMESTAMP\(\), v\.`CancelReason` = LEFT\(TRIM\(_Reason\), 300\)\s+WHERE v\.`VoteID` = _VoteID AND v\.`Status` = 'called';/);
    });
    it('a correction and an objection only while the vote is called and has not opened (118232 / 118237), under the vote\'s row lock', () => {
        for (const n of ['VoteRollCorrect', 'VoteObjectionDecide']) {
            expect(proc(n)).toMatch(/v\.`Status` = 'called' AND v\.`StartsAt` > UTC_TIMESTAMP\(\)[\s\S]*FOR UPDATE;\s+IF myopen = 0 THEN\s+ROLLBACK;\s+SELECT 118232/);
        }
        expect(proc('VoteObjectionAdd')).toMatch(/FOR UPDATE;\s+IF myopen = 0 THEN\s+ROLLBACK;\s+SELECT 118237/);
        // a member added later was a member on the roll's day (118234); the roll already saying so is 118235
        const a = proc('VoteRollChangeApply');
        expect(a).toMatch(/\(m\.`JoinedDate` IS NULL OR m\.`JoinedDate` <= myday\) AND \(m\.`LeftDate` IS NULL OR m\.`LeftDate` > myday\)\) THEN\s+SET _Code = 118234/);
        expect(a).toMatch(/SET _Code = 118235/);
        expect(proc('VoteRollCorrect')).toMatch(/IF CHAR_LENGTH\(TRIM\(IFNULL\(_Note, ''\)\)\) < 3 THEN\s+SELECT 118233/);
    });
    it('objections: the member for themself or a full guardian for a minor -- never a helper (118236); one open at a time (118238)', () => {
        const o = proc('VoteObjectionAdd');
        expect(o).toMatch(/CALL `MemberAccessCheck`\(_UserID, _MemberID, mylevel, mymclub\)/);
        expect(o).toMatch(/mylevel = 'helper'/);
        expect(o).toMatch(/SELECT 118236/);
        expect(o).toMatch(/SELECT 118238/);
        expect(proc('VoteObjectionWithdraw')).toMatch(/SELECT 118239/);
        // the decision on an accepted one goes through THE writer, with the objection named in the log
        expect(proc('VoteObjectionDecide')).toMatch(/CALL `VoteRollChangeApply`\(myvote, mymember, [^;]*_ObjectionID/);
    });
    it('a member\'s side: own records, and a full guardian\'s only for a member under 18 (or with no date); never a helper; a closed club drops out', () => {
        for (const n of ['VotesMine', 'VoteMineFill']) {   // task 81 moved VoteMineGet's rows into VoteMineFill (VoteCast and VoteFileGet ask it too)
            const s = proc(n);
            expect(s).toMatch(/g\.`Level` = 'full'/);
            expect(s).not.toMatch(/'helper'/);
            expect(s).toMatch(/\(m\.`BirthDate` IS NULL OR TIMESTAMPDIFF\(YEAR, m\.`BirthDate`, mytoday\) < 18\)/);
        }
        for (const n of ['VotesMine', 'VoteMineGet', 'VoteCast', 'VoteFileGet']) expect({ n, club: /c\.`Status` IN \('active', 'paused'\)/.test(proc(n)) }).toEqual({ n, club: true });
        // a member's change log carries the reason and the board's role, never who
        expect(proc('VoteMineGet')).toMatch(/SELECT 'changes' AS _set, h\.`ChangeID`, h\.`MemberID`, h\.`FromEligible`, h\.`ToEligible`, h\.`ToReason`, h\.`Note`, h\.`ByRole`,/);
    });
    it('MINORS: the consent is decided ONLY by MemberConsentCheck \'minor_vote\'; MemberConsentSet takes it only for 14-17 (118241)', () => {
        for (const n of ['VoteRollFill', 'VotesMine']) {
            expect(proc(n)).toMatch(/CALL `MemberConsentCheck`\(myid, 'minor_vote', myhas\)/);
            expect(proc(n)).not.toMatch(/`MemberConsents`/);
        }
        const set = strip(read('mysql/proc/Consents/MemberConsentSet.sql'));
        expect(set).toContain("'minor_vote'");
        expect(set).toMatch(/SELECT 118241/);
        // task 83 added 'volunteering' after it
        expect(read('mysql/tables/227_MemberConsents.sql')).toMatch(/'results_names','minor_vote'[,)]/);
        expect(read('src/common/legal/consentTexts.ts')).toMatch(/minor_vote: '\d{4}-\d{2}-\d{2}'/);
        // the controller stamps the version; no DTO takes one
        expect(read('src/modules/core/votes/votes.controller.ts')).toContain("Version: CONSENT_VERSIONS.minor_vote");
        expect(read('src/modules/core/votes/dto/votes.dto.ts')).not.toMatch(/Version/);
    });
    it('the call: the number of the year in the transaction (VoteNumberNext), at least one voter (118229), the start (118230), the confirmed statute (118227)', () => {
        const c = proc('ClubVoteCreate');
        expect(c.indexOf('START TRANSACTION')).toBeLessThan(c.indexOf('CALL `VoteNumberNext`('));
        expect(c).toMatch(/IF myeligible = 0 THEN\s+SELECT 118229/);
        expect(c).toMatch(/_StartsAt > UTC_TIMESTAMP\(\) \+ INTERVAL 180 DAY THEN\s+SELECT 118230/);
        expect(c).toMatch(/s\.`Status` = 'confirmed';\s+IF mystat = 0 THEN\s+SELECT 118227/);
        expect(proc('VoteNumberNext')).toMatch(/ON DUPLICATE KEY UPDATE `LastNumber` = `LastNumber` \+ 1;/);
        // the preview writes nothing
        const preview = c.slice(c.indexOf("IF IFNULL(_Apply, 0) = 0 THEN\n        SELECT 'preview'"), c.indexOf('IF myeligible = 0 THEN'));
        expect(preview).not.toMatch(/INSERT|UPDATE|DELETE/);
    });
});

describe('codes, routes, the service, the tables', () => {
    it('every code the procs raise is in the registry; the access refusals are 403s', () => {
        const reg = read('src/common/errors/errorCode.service.ts');
        const raised = new Set(VOTE_PROCS.flatMap((n) => [...proc(n).matchAll(/(?:SELECT|SET _Code =) (11\d{4})/g)].map((m) => m[1])));
        for (const c of raised) expect({ c, inRegistry: new RegExp(`^${c}=`, 'm').test(reg) }).toEqual({ c, inRegistry: true });
        for (const c of [118222, 118223, 118225, 118226, 118231, 118236, 118239]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(true);
        for (const c of [118221, 118224, 118227, 118229, 118230, 118232, 118241]) expect(FORBIDDEN_EXIT_CODES.has(c)).toBe(false);
    });
    it('the service calls every public proc, and none of the internal ones', () => {
        const svc = read('src/modules/core/votes/votes.service.ts');
        for (const n of VOTE_PROCS) expect({ n, called: svc.includes(`'${n}'`) }).toEqual({ n, called: !INTERNAL.includes(n) });
        expect(JOB).toEqual(['VotesTickDue']);
        expect(read('src/modules/core/votes/votes.step.ts')).toContain('this.svc.tickDue(');
    });
    it('every board write is audited; a member\'s objection and consent are the club\'s own records', () => {
        const ctl = read('src/modules/core/votes/votes.controller.ts');
        for (const a of ['statute.draft', 'statute.confirm', 'statute.return', 'bodies.set', 'vote.call', 'vote.roll-correct', 'vote.objection-decide',
            'vote.cancel', 'vote.roll-export']) expect(ctl).toContain(`action: '${a}'`);
        expect(ctl).not.toMatch(/summary: `[^`]*\$\{b\.(Text|Note|Reason|Title)/);
    });
    it('THE TRANSFORM = THE TABLES: the nine tables word for word, the two enums widened at the end, version 30', () => {
        const tr = read('mysql/transform/ver29_to_ver30.sql');
        const create = (sql: string, t: string): string => new RegExp(`CREATE TABLE IF NOT EXISTS \`${t}\` \\([\\s\\S]*?\\) ENGINE=InnoDB[^;]*;`).exec(sql)?.[0] ?? `missing ${t}`;
        // the tables as task 80 left them: what the later transforms add or change -- columns, keys, an enum widened (ver30_to_ver31,
        // task 81; ver31_to_ver32, task 82) -- taken out of both sides
        const next = read('mysql/transform/ver30_to_ver31.sql') + read('mysql/transform/ver31_to_ver32.sql');
        const added = (t: string): string[] => [
            ...[...next.matchAll(new RegExp(`TABLE_NAME = '${t}' AND (?:COLUMN|INDEX|CONSTRAINT)_NAME = '(\\w+)'`, 'g'))].map((m) => m[1]),
            ...[...next.matchAll(new RegExp(`ALTER TABLE \`${t}\` MODIFY COLUMN \`(\\w+)\``, 'g'))].map((m) => m[1]),
        ];
        const asTask80 = (sql: string, t: string): string => sql.split('\n').filter((l) => !added(t).some((c) => l.includes(`\`${c}\``)))
            .map((l) => l.replace(/,\s*$/, '')).join('\n');
        for (const f of TABLES) {
            const t = f.replace(/^\d+_/, '');
            expect({ t, same: asTask80(create(tr, t), t) === create(asTask80(read(`mysql/tables/${f}.sql`), t), t) }).toEqual({ t, same: true });
        }
        const col = (file: string, name: string): string => new RegExp(`\`${name}\`\\s+(enum|ENUM)\\([^)]*\\)`).exec(read(file))?.[0].replace(/\s+/g, ' ') ?? `missing ${name}`;
        const trCol = (table: string, name: string): string => new RegExp(`ALTER TABLE \`${table}\` MODIFY COLUMN \`${name}\`\\s+(enum|ENUM)\\([^)]*\\)`).exec(tr)?.[0]
            .replace(/^ALTER TABLE `\w+` MODIFY COLUMN /, '').replace(/\s+/g, ' ') ?? `missing ${table}.${name}`;
        expect(col('mysql/tables/29_Notifications.sql', 'Type').toLowerCase().startsWith(trCol('Notifications', 'Type').toLowerCase().replace(/\)$/, ''))).toBe(true);
        expect(trCol('Notifications', 'Type')).toMatch(/'vote_called','vote_objection','vote_objection_decided','vote_cancelled'\)$/);
        // a later task widens it again at the end (task 83: 'volunteering'): the v30 list is the start of today's
        expect(col('mysql/tables/227_MemberConsents.sql', 'Purpose').toLowerCase().startsWith(trCol('MemberConsents', 'Purpose').toLowerCase().replace(/\)$/, ''))).toBe(true);
        expect(tr).toMatch(/INSERT INTO `VersionDB` \(`Version`\) SELECT 30 FROM DUAL WHERE NOT EXISTS/);
        expect(Number(read('mysql/currentDBversion.txt').trim())).toBeGreaterThanOrEqual(30);
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(29\),\s*\(30\)/);
        for (const t of ['vote_called', 'vote_cancelled', 'vote_objection', 'vote_objection_decided']) expect(read('src/modules/core/clubs/clubsNotify.service.ts')).toContain(`${t}:`);
    });
    it('the erase and the export know every new table with a person; the data-rights page names them; the club\'s export has them', () => {
        const erase = read('mysql/proc/Users/AdminUserErase.sql');
        const exp = read('mysql/proc/Users/UserDataExportGet.sql');
        for (const t of ['ClubStatutes', 'ClubBodyMembers', 'Votes', 'VoteRollChanges', 'VoteObjections']) {
            expect({ t, erase: erase.includes(`UPDATE \`${t}\``), exp: exp.includes(`\`${t}\``) }).toEqual({ t, erase: true, exp: true });
        }
        expect(exp).toContain('`VoteRoll`');
        for (const s of ['voteRollsOfYou', 'voteRollChangesOfYou', 'bodyMembershipsOfYou', 'voteObjectionsByYou', 'votesKeptByYou']) expect(exp).toContain(`'${s}' AS _set`);
        // an open objection of an erased account is withdrawn and its text cleared
        expect(erase).toMatch(/UPDATE `VoteObjections` SET `Status` = 'withdrawn'/);
        const rights = read('docs/DATA-rights.md');
        for (const t of TABLES.map((f) => f.replace(/^\d+_/, ''))) expect({ t, named: rights.includes(`| \`${t}\` |`) }).toEqual({ t, named: true });
        const club = read('mysql/proc/ClubExit/ClubExportData.sql');
        for (const s of ['statutes', 'bodyMembers', 'votes', 'voteRoll', 'voteRollChanges', 'voteObjections']) expect(club).toContain(`'${s}' AS _set`);
    });
});
