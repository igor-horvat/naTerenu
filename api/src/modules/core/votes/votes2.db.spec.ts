import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { execFile } from 'child_process';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { type AuditSets, chainHash, sha256, verifyChain } from './voteChain';
import { decisionText, voteResult } from './voteCount';
import { DEFAULT_DECISION_TYPES } from './voteRules';

const API_ROOT = join(__dirname, '../../../..');

/**
 * VOTES 2 ON THE REAL DATABASE (task 81; PLAN §4.26): a throw-away ACTIVE club, its board (a president, a treasurer, a secretary) and
 * six members with accounts of their own -- nine with the right to vote --, a secret vote (an election and a yes / no) and a public
 * one under a statute without electronic voting (a consultation).
 *
 *   npx jest votes2.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 * THE CLOCK: a vote is called with a start at least an hour ahead; the spec moves it ("the time machine") by changing Votes.StartsAt /
 * EndsAt AND the chain's `called` event the same way, then rehashing the chain -- exactly what verifyChain cannot tell from the truth
 * (a consistent rewrite: PLAN §4.26 "The limits"), so every later check runs on a chain that is whole.
 *
 *  1. THE CALL: the statute's notice period (118246), the proposals (118248), the end (118247); the `called` event; a file only before
 *     the opening; nothing cast or read of the chain before the start; a cancelled vote takes no ballot
 *  2. THE OPENING locks the text: the `opened` event, Votes.ContentHash = its fingerprint; no file, no roll correction after it
 *  3. TWO TAPS AT ONCE: five connections cast for one member -> one ballot (118251); five members at once -> five
 *  4. THE BALLOT answers every proposal once, each of its kind (118254); only for a member the caller acts for (118231)
 *  5. A MEMBER REMOVED DURING THE VOTE: refused (118255); the frozen roll keeps the number with the right to vote
 *  6. NO PARTIAL RESULTS: no turnout, no count, no hash, no voters before the end, for the board or a member
 *  7. A REMINDER goes to those who have not voted and says nothing of anybody else's vote
 *  8. THE LAST SECOND: a ballot in the vote's last second counts; the next second it is refused (118250) and the vote is counted
 *  9. THE RESULT: turnout, quorum, the counts as cast, every receipt; the chain clean (verifyChain, bin/CheckVoteChain.js)
 * 10. A TAMPERED ROW: a box row, a cast event, a removed event, an added one, the end moved, a proposal -- each found
 * 11. THE DECISION into the register, naming the close's hash; once; the anchor holds
 * 12. A SEARCH OF THE WHOLE DATABASE for a link between a person and a secret choice: none
 * 13. AN ERASED VOTER: the cast stays counted, the chain whole
 * 14. A PUBLIC VOTE records who voted how; without the statute clause it goes into the register as a consultation
 * 15. A SECRET VOTE OF FEWER THAN FIVE: the warning
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, Math.max(0, ms)));

describeWithMysql('votes 2: binding votes -- the ballot, the secret box, the chain, the count (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    let today = '';
    let stamp = '';
    let memberNo = 300;
    const u: Record<string, number> = {};
    const m: Record<string, number> = {};
    const VOTERS = ['pres', 'treas', 'sec', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6'] as const;

    const rows = async (sql: string, p: unknown[] = []): Promise<Row[]> => (await conn.query<RowDataPacket[]>(sql, p))[0] as Row[];
    const one = async (sql: string, p: unknown[] = []): Promise<unknown> => Object.values((await rows(sql, p))[0] ?? {})[0];
    const ins = async (sql: string, p: unknown[]): Promise<number> => ((await conn.query(sql, p))[0] as { insertId: number }).insertId;
    const parse = (res: unknown): Sets => {
        const out = { exit: -1 } as Sets;
        for (const rs of (Array.isArray(res) ? res : []) as unknown[]) {
            if (!Array.isArray(rs) || rs.length === 0) continue;
            const first = rs[0] as Row;
            if ('exit_code' in first) { out.exit = Number(first['exit_code']); continue; }
            const tag = first['_set'];
            if (typeof tag === 'string' && tag) out[tag] = rs as Row[];
        }
        if (out.exit === -1) out.exit = 0;
        return out;
    };
    const callOn = async (c: Connection, name: string, params: unknown[]): Promise<Sets> => {
        const out = parse((await c.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params))[0]);
        if (out.exit === 118221 || out.exit === 117010) {
            const log = await c.query<RowDataPacket[]>('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 2');
            throw new Error(`${String(out.exit)} from ${name}: ${JSON.stringify(log[0])}`);
        }
        return out;
    };
    const call = (name: string, params: unknown[]): Promise<Sets> => callOn(conn, name, params);
    const utcIn = async (seconds: number): Promise<string> => String(await one(`SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL ${String(seconds)} SECOND, '%Y-%m-%d %H:%i:%s')`));
    const DAY = 86_400;

    const draftArgs = (o: { evote?: 0 | 1; notice?: number; cats?: string[] } = {}): unknown[] => [u.pres, clubID, '2024-03-28', 'Statut udruge Glas Dva, 28. 3. 2024.',
        (o.cats ?? ['active', 'executive']).join(','), '12', 'none', '', 0, '', 0, '', 0, 0, '', 1, '21',
        JSON.stringify([{ Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: o.evote ?? 1, EVoteArticle: (o.evote ?? 1) ? '20' : '',
            NoticeDays: o.notice ?? 0, NoticeArticle: o.notice ? '17' : '' }]),
        JSON.stringify(DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t })))];
    const statute = async (o: { evote?: 0 | 1; notice?: number; cats?: string[] } = {}): Promise<void> => {
        const saved = await call('ClubStatuteDraftSave', draftArgs(o));
        expect(saved.exit).toBe(0);
        expect((await call('ClubStatuteConfirm', [u.treas, Number(saved['statute']?.[0]?.['StatuteID'])])).exit).toBe(0);
    };
    const SECRET_PROPOSALS = [
        { Title: 'Godišnje izvješće za 2026.', Text: 'Izvješće je u prilogu.', Kind: 'yes_no', Seats: 1, Options: [] },
        { Title: 'Predsjednik udruge', Text: '', Kind: 'election', Seats: 1, Options: ['Ana Glas', 'Ivo Glas'] },
    ];
    const callVote = async (title: string, type: string, startIn: number, endIn: number, proposals: unknown[] = SECRET_PROPOSALS): Promise<Sets> =>
        call('ClubVoteCreate', [u.pres, clubID, title, type, await utcIn(startIn), await utcIn(endIn), JSON.stringify(proposals), 1]);

    // ---- the vote's parts
    const auditSets = async (voteID: number, c: Connection = conn): Promise<AuditSets> => {
        const got = parse((await c.query<RowDataPacket[][]>('CALL `VoteAuditSets`(?)', [voteID]))[0]);
        return {
            vote: got['vote']?.[0] ?? null, chain: got['chain'] ?? [], casts: got['casts'] ?? [], ballots: got['ballots'] ?? [], box: got['box'] ?? [],
            roll: got['roll'] ?? [], proposals: got['proposals'] ?? [], options: got['options'] ?? [], files: got['files'] ?? [], decision: got['decision'] ?? [],
        };
    };
    const findings = async (voteID: number, c: Connection = conn, expectHashes: string[] = []): Promise<string[]> =>
        [...new Set(verifyChain(await auditSets(voteID, c), { expect: expectHashes }).map((f) => f.Code))].sort();
    const proposalsOf = async (voteID: number): Promise<{ p1: number; p2: number; ana: number; ivo: number }> => {
        const ps = await rows('SELECT `ProposalID`, `Seq` FROM `VoteProposals` WHERE `VoteID` = ? ORDER BY `Seq`', [voteID]);
        const os = await rows('SELECT o.`OptionID`, o.`Label` FROM `VoteOptions` o INNER JOIN `VoteProposals` p ON p.`ProposalID` = o.`ProposalID` WHERE p.`VoteID` = ? ORDER BY o.`Seq`', [voteID]);
        return { p1: Number(ps[0]?.['ProposalID']), p2: Number(ps[1]?.['ProposalID'] ?? 0), ana: Number(os[0]?.['OptionID'] ?? 0), ivo: Number(os[1]?.['OptionID'] ?? 0) };
    };
    /** THE TIME MACHINE: the vote's start and end moved (seconds from now; null = keep), the `called` event the same, the chain rehashed. */
    const timeMachine = async (voteID: number, startIn: number | null, endIn: number): Promise<void> => {
        await conn.query(`UPDATE \`Votes\` SET \`StartsAt\` = ${startIn === null ? '`StartsAt`' : `UTC_TIMESTAMP() + INTERVAL ${String(startIn)} SECOND`},
            \`EndsAt\` = UTC_TIMESTAMP() + INTERVAL ${String(endIn)} SECOND WHERE \`VoteID\` = ?`, [voteID]);
        await conn.query(`UPDATE \`VoteChain\` c INNER JOIN \`Votes\` v ON v.\`VoteID\` = c.\`VoteID\`
            SET c.\`Payload\` = CAST(JSON_SET(CAST(c.\`Payload\` AS JSON), '$.Rules.StartsAt', DATE_FORMAT(v.\`StartsAt\`, '%Y-%m-%d %H:%i:%s'),
                                              '$.Rules.EndsAt', DATE_FORMAT(v.\`EndsAt\`, '%Y-%m-%d %H:%i:%s')) AS CHAR CHARACTER SET utf8mb4)
            WHERE c.\`VoteID\` = ? AND c.\`Seq\` = 1 AND c.\`Kind\` = 'called'`, [voteID]);
        await rehashChain(voteID);
    };
    /** Every event's PrevHash and Hash recomputed: a consistent rewrite of the chain. */
    const rehashChain = async (voteID: number): Promise<void> => {
        const chain = await rows("SELECT `Seq`, `Kind`, DATE_FORMAT(`At`, '%Y-%m-%d %H:%i:%s') AS `At`, `Payload` FROM `VoteChain` WHERE `VoteID` = ? ORDER BY `Seq`", [voteID]);
        let prev = '0'.repeat(64);
        for (const e of chain) {
            const h = chainHash(prev, voteID, Number(e['Seq']), String(e['Kind']), String(e['At']), String(e['Payload']));
            await conn.query('UPDATE `VoteChain` SET `PrevHash` = ?, `Hash` = ? WHERE `VoteID` = ? AND `Seq` = ?', [prev, h, voteID, e['Seq']]);
            prev = h;
        }
    };
    const msToEnd = async (voteID: number): Promise<number> => Number(await one('SELECT TIMESTAMPDIFF(MICROSECOND, UTC_TIMESTAMP(3), `EndsAt`) FROM `Votes` WHERE `VoteID` = ?', [voteID])) / 1000;
    const ballot = (p: { p1: number; p2: number; ana: number; ivo: number }, yes: string, pick: number | 'abstain'): string => JSON.stringify([
        { ProposalID: p.p1, Answer: yes },
        pick === 'abstain' ? { ProposalID: p.p2, Answer: 'abstain' } : { ProposalID: p.p2, Answer: 'option', Picks: [pick] },
    ]);
    const cast = (who: string, voteID: number, choices: string, memberKey = who, c: Connection = conn): Promise<Sets> =>
        callOn(c, 'VoteCast', [u[who], voteID, m[memberKey], choices]);
    const runScript = (args: string[]): Promise<{ code: number; out: string }> => new Promise((resolve) => {
        const o = server().connectOptions;
        execFile(process.execPath, [join(API_ROOT, 'bin/CheckVoteChain.js'), ...args, '--json'], {
            cwd: API_ROOT, timeout: 60_000,
            env: { ...process.env, CHECK_FROM_SRC: '1', DB_SOCKET: o.socketPath, DB_USER: o.user, DB_PASSWORD: '', DB_NAME: o.database, DB_HOST: '', DB_PORT: '' },
        }, (err, stdout) => resolve({ code: err ? Number((err as { code?: number }).code ?? 2) : 0, out: String(stdout) }));
    });

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, dateStrings: true, multipleStatements: false, charset: 'utf8mb4' });
        today = String(await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d')"));
        stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '8'), `Udruga Glas Dva ${stamp}`, 'Udruga Glas Dva', `glas2-spec-${stamp}`, 'active']);
        for (const k of [...VOTERS, 'stranger']) {
            u[k] = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`) VALUES (?, ?, 'Glas', 5, 1)", [`votes2-${k}-${stamp}@example.com`, k]);
            await ins("INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, 'Glas', '1980-01-01')", [u[k], k]);
        }
        u.admin = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`, `Role`) VALUES (?, 'Admin', 'Glas', 5, 1, 0)", [`votes2-admin-${stamp}@example.com`]);
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'president', CURDATE()), (?, ?, 'treasurer', CURDATE()), (?, ?, 'secretary', CURDATE())",
            [clubID, u.pres, clubID, u.treas, clubID, u.sec]);
        for (const k of VOTERS) {
            const person = await one('SELECT `PersonID` FROM `Persons` WHERE `UserID` = ?', [u[k]]);
            m[k] = await ins("INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `JoinedDate`, `Category`, `PersonID`) VALUES (?, ?, ?, 'Glas', '1980-01-01', '2020-09-01', ?, ?)",
                [clubID, ++memberNo, k, ['pres', 'treas', 'sec'].includes(k) ? 'executive' : 'active', person]);
        }
    }, 600_000);

    afterAll(async () => {
        await conn?.end();
        await mysqlServer?.stop();
    }, 60_000);

    let secret = 0;
    let pub = 0;
    let P = { p1: 0, p2: 0, ana: 0, ivo: 0 };
    it('1. THE CALL: the notice period, the proposals and the end are the proc\'s too; a file only before the opening; nothing cast before the start', async () => {
        await statute({ notice: 8 });
        expect((await callVote('Izborna skupština', 'election', 2 * DAY, 3 * DAY)).exit).toBe(118246);
        expect((await callVote('Izborna skupština', 'election', 9 * DAY, 9 * DAY + 600)).exit).toBe(118247);
        await statute({ notice: 0 });
        expect((await callVote('Izborna skupština', 'election', DAY, 2 * DAY, [{ Title: 'Boja dresa', Text: '', Kind: 'choice', Seats: 1, Options: ['Plava'] }])).exit).toBe(118248);
        expect((await callVote('Izborna skupština', 'election', DAY, 2 * DAY, [{ Title: 'Odbor', Text: '', Kind: 'election', Seats: 3, Options: ['Ana', 'Ivo'] }])).exit).toBe(118248);
        const called = await callVote('Izborna skupština', 'election', DAY, 2 * DAY);
        expect(called.exit).toBe(0);
        secret = Number(called['vote']?.[0]?.['VoteID']);
        P = await proposalsOf(secret);
        expect(await rows('SELECT `Seq`, `Kind` FROM `VoteChain` WHERE `VoteID` = ?', [secret])).toEqual([{ Seq: 1, Kind: 'called' }]);
        const payload = JSON.parse(String(await one('SELECT `Payload` FROM `VoteChain` WHERE `VoteID` = ? AND `Seq` = 1', [secret]))) as { Rules: Row; Content: { Proposals: Row[]; Roll: unknown[] } };
        expect(payload.Rules).toMatchObject({ Secret: 1, Binding: 1, Majority: 'present_half', Quorum: 'half', NoticeDays: 0 });
        expect(payload.Content.Proposals.map((p) => p['Title'])).toEqual(['Godišnje izvješće za 2026.', 'Predsjednik udruge']);
        expect(payload.Content.Roll).toHaveLength(9);
        // a file before the opening: its fingerprint in the chain
        const file = JSON.stringify([{ k: `votes/${String(clubID)}/izvjesce.pdf`, n: 'izvjesce.pdf', m: 'application/pdf', s: 1234, h: sha256('izvješće') }]);
        expect((await call('VoteFileAdd', [u.treas, secret, file, 1])).exit).toBe(118226);
        expect((await call('VoteFileAdd', [u.pres, secret, file, 0]))['check']?.[0]).toMatchObject({ ClubID: clubID, Files: 0 });
        expect((await call('VoteFileAdd', [u.pres, secret, file, 1])).exit).toBe(0);
        expect(await one("SELECT `Kind` FROM `VoteChain` WHERE `VoteID` = ? AND `Seq` = 2", [secret])).toBe('file_added');
        // before the start: no ballot, no chain to read, no reminder
        expect((await cast('v1', secret, ballot(P, 'for', P.ana))).exit).toBe(118249);
        expect((await call('VoteChainGet', [u.pres, secret])).exit).toBe(118259);
        expect((await call('VoteRemind', [u.pres, secret])).exit).toBe(118249);
        expect((await call('VoteGet', [u.pres, secret]))['ballot']?.[0]).toMatchObject({ Ballots: 1, Phase: 'called', Casts: null, LastHash: null, SmallGroup: 0 });
        // a mistake means cancelling and calling again: a cancelled vote takes no ballot; its chain is whole and may be read
        const wrong = await callVote('Izborna skupština (pogrešno)', 'election', DAY, 2 * DAY);
        const wrongID = Number(wrong['vote']?.[0]?.['VoteID']);
        expect((await call('VoteCancel', [u.pres, wrongID, 'Pogrešan datum skupštine.'])).exit).toBe(0);
        expect((await cast('v1', wrongID, ballot(await proposalsOf(wrongID), 'for', 'abstain'))).exit).toBe(118265);
        expect((await call('VoteChainGet', [u.pres, wrongID])).exit).toBe(0);
        expect(await findings(wrongID)).toEqual([]);
    });

    it('2. THE OPENING LOCKS THE TEXT: the `opened` event, the content\'s fingerprint; no file and no roll correction after it', async () => {
        await timeMachine(secret, -1, 120);
        await call('VoteTick', [secret]);
        const opened = await rows("SELECT `Seq`, `Payload` FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'opened'", [secret]);
        expect(opened).toHaveLength(1);
        expect(String(await one('SELECT `ContentHash` FROM `Votes` WHERE `VoteID` = ?', [secret]))).toBe(sha256(String(opened[0]['Payload'])));
        const content = JSON.parse(String(opened[0]['Payload'])) as { Files: Row[] };
        expect(content.Files.map((f) => f['FileName'])).toEqual(['izvjesce.pdf']);
        const file = JSON.stringify([{ k: `votes/${String(clubID)}/drugo.pdf`, n: 'drugo.pdf', m: 'application/pdf', s: 10, h: sha256('drugo') }]);
        expect((await call('VoteFileAdd', [u.pres, secret, file, 0])).exit).toBe(118257);
        expect((await call('VoteRollCorrect', [u.pres, secret, m.v6, 0, 'Ne plaća članarinu.'])).exit).toBe(118232);
        expect((await call('VoteGet', [u.pres, secret]))['ballot']?.[0]).toMatchObject({ Phase: 'open', Casts: null });
        expect(await findings(secret)).toEqual([]);
    });

    it('3. TWO TAPS AT ONCE: five connections cast for one member -> one ballot (118251); five members at once -> five', async () => {
        const conns = await Promise.all(Array.from({ length: 5 }, () => createConnection({ ...server().connectOptions, dateStrings: true, charset: 'utf8mb4' })));
        try {
            const same = await Promise.all(conns.map((c) => cast('v1', secret, ballot(P, 'for', P.ana), 'v1', c)));
            expect(same.map((r) => r.exit).sort()).toEqual([0, 118251, 118251, 118251, 118251]);
            expect(await one('SELECT COUNT(*) FROM `VoteCasts` WHERE `VoteID` = ? AND `MemberID` = ?', [secret, m.v1])).toBe(1);
            expect(await one('SELECT COUNT(*) FROM `VoteSecretBallots` WHERE `VoteID` = ?', [secret])).toBe(2);
            const receipt = same.find((r) => r.exit === 0)?.['cast']?.[0];
            expect(String(receipt?.['Receipt'])).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
            expect((await cast('v1', secret, ballot(P, 'against', P.ivo))).exit).toBe(118251);
            const who = ['v2', 'v3', 'v4', 'v5', 'sec'] as const;
            const choices = [ballot(P, 'for', P.ana), ballot(P, 'for', P.ivo), ballot(P, 'against', P.ana), ballot(P, 'abstain', P.ana), ballot(P, 'for', 'abstain')];
            const many = await Promise.all(who.map((k, i) => cast(k, secret, choices[i], k, conns[i])));
            expect(many.map((r) => r.exit)).toEqual([0, 0, 0, 0, 0]);
            expect(await one('SELECT COUNT(*) FROM `VoteCasts` WHERE `VoteID` = ?', [secret])).toBe(6);
            expect(await one('SELECT COUNT(*) FROM `VoteSecretBallots` WHERE `VoteID` = ?', [secret])).toBe(12);
            expect(await findings(secret)).toEqual([]);
        } finally {
            await Promise.all(conns.map((c) => c.end()));
        }
    }, 120_000);

    it('4. THE BALLOT answers every proposal once, each of its kind (118254); only for a member the caller acts for (118231)', async () => {
        expect((await cast('treas', secret, JSON.stringify([{ ProposalID: P.p1, Answer: 'for' }]))).exit).toBe(118254);
        expect((await cast('treas', secret, JSON.stringify([{ ProposalID: P.p1, Answer: 'for' }, { ProposalID: P.p2, Answer: 'option', Picks: [P.ana, P.ivo] }]))).exit).toBe(118254);
        expect((await cast('treas', secret, JSON.stringify([{ ProposalID: P.p1, Answer: 'option', Picks: [P.ana] }, { ProposalID: P.p2, Answer: 'abstain' }]))).exit).toBe(118254);
        expect((await cast('treas', secret, JSON.stringify([{ ProposalID: P.p1, Answer: 'for' }, { ProposalID: P.p1, Answer: 'for' }]))).exit).toBe(118254);
        expect((await cast('treas', secret, JSON.stringify([{ ProposalID: P.p1, Answer: 'for' }, { ProposalID: P.p2, Answer: 'option', Picks: [999999] }]))).exit).toBe(118254);
        expect((await cast('treas', secret, 'null')).exit).toBe(118254);
        expect((await call('VoteCast', [u.stranger, secret, m.v2, ballot(P, 'for', P.ana)])).exit).toBe(118231);
        expect((await call('VoteCast', [u.treas, secret, m.v2, ballot(P, 'for', P.ana)])).exit).toBe(118231);
        expect(await one('SELECT COUNT(*) FROM `VoteCasts` WHERE `VoteID` = ?', [secret])).toBe(6);
        // nothing of a refused ballot in the procedures' log either
        expect(await one("SELECT COUNT(*) FROM `Log4Procedures` WHERE `Log` LIKE '%VoteCast%'")).toBe(0);
    });

    it('5. A MEMBER REMOVED DURING THE VOTE is refused (118255); the frozen roll keeps the number with the right to vote', async () => {
        await conn.query('UPDATE `ClubMembers` SET `LeftDate` = ? WHERE `MemberID` = ?', [today, m.v6]);
        expect((await cast('v6', secret, ballot(P, 'for', P.ivo))).exit).toBe(118255);
        expect(await one('SELECT COUNT(*) FROM `VoteRoll` WHERE `VoteID` = ? AND `Eligible` = 1', [secret])).toBe(9);
        expect((await call('VoteGet', [u.pres, secret]))['ballot']?.[0]).toMatchObject({ Eligible: 9 });
    });

    it('6. NO PARTIAL RESULTS BEFORE THE END, FOR ANYBODY: no turnout, no count, no hash, no voters', async () => {
        const board = await call('VoteGet', [u.pres, secret]);
        expect(board['ballot']?.[0]).toMatchObject({ Phase: 'open', Casts: null, LastHash: null });
        for (const s of ['result', 'receipts', 'voters', 'named']) expect({ s, there: s in board }).toEqual({ s, there: false });
        const mine = await call('VoteMineGet', [u.v1, secret]);
        expect(mine['ballot']?.[0]).toMatchObject({ Phase: 'open', Casts: null, LastHash: null });
        expect(mine['casts']?.map((r) => r['MemberID'])).toEqual([m.v1]);
        for (const s of ['result', 'receipts', 'myBallots', 'voters']) expect({ s, there: s in mine }).toEqual({ s, there: false });
        const other = await call('VoteMineGet', [u.treas, secret]);
        expect(other['casts'] ?? []).toEqual([]);
        const list = await call('ClubVotesList', [u.pres, clubID]);
        const row = (Object.values(list).find((v) => Array.isArray(v) && v.some((r) => r['VoteID'] === secret)) as Row[] | undefined)?.find((r) => r['VoteID'] === secret) ?? {};
        expect(Object.keys(row).filter((k) => /Cast|Turnout|Voted|Count/i.test(k))).toEqual([]);
        expect((await call('VoteChainGet', [u.pres, secret])).exit).toBe(118259);
    });

    it('7. A REMINDER goes to those who have not voted and says nothing of anybody else\'s vote', async () => {
        expect((await call('VoteRemind', [u.treas, secret])).exit).toBe(118226);
        const got = await call('VoteRemind', [u.pres, secret]);
        expect(got.exit).toBe(0);
        const to = [...new Set((got['alerts'] ?? []).map((r) => Number(r['UserID'])))].sort((a, b) => a - b);
        const voted = (await rows('SELECT `CastByUserID` FROM `VoteCasts` WHERE `VoteID` = ?', [secret])).map((r) => Number(r['CastByUserID']));
        expect(to.filter((x) => voted.includes(x))).toEqual([]);
        expect(to).toContain(u.treas);
        expect(to).not.toContain(u.pres);   // the one who asked
        for (const r of got['alerts'] ?? []) {
            expect(String(r['Message'])).toMatch(/^Podsjetnik: glasanje \d+\/\d{4} · Udruga Glas Dva: Izborna skupština -- glas još nije predan; zatvara se \d{1,2}\. \d{1,2}\. \d{4}\. \d{2}:\d{2}$/);
        }
        expect(Object.keys(got['reminded']?.[0] ?? {})).toEqual(['_set', 'VoteID', 'RemindedAt']);
        expect((await call('VoteRemind', [u.pres, secret])).exit).toBe(118260);
    });

    let presReceipt = '';
    let v1Hash = '';
    it('8. THE LAST SECOND: a ballot in the vote\'s last second counts; the next second it is refused (118250) and the vote is counted', async () => {
        await timeMachine(secret, null, 3);
        await sleep((await msToEnd(secret)) - 450);
        const left = await msToEnd(secret);
        expect(left).toBeGreaterThan(0);
        expect(left).toBeLessThan(1000);
        const last = await cast('pres', secret, ballot(P, 'for', P.ana));
        expect(last.exit).toBe(0);
        presReceipt = String(last['cast']?.[0]?.['Receipt']);
        expect(String(await one('SELECT `CastAt` < `EndsAt` FROM `VoteCasts` k INNER JOIN `Votes` v ON v.`VoteID` = k.`VoteID` WHERE k.`VoteID` = ? AND k.`MemberID` = ?', [secret, m.pres]))).toBe('1');
        await sleep((await msToEnd(secret)) + 150);
        expect((await cast('treas', secret, ballot(P, 'against', P.ivo))).exit).toBe(118250);
        expect(await one('SELECT `FinishedAt` IS NOT NULL FROM `Votes` WHERE `VoteID` = ?', [secret])).toBe(1);
        expect(await one("SELECT COUNT(*) FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'closed'", [secret])).toBe(1);
        expect((await call('VoteRemind', [u.pres, secret])).exit).toBe(118250);
        v1Hash = String((await call('VoteMineGet', [u.v1, secret]))['casts']?.[0]?.['ChainHash']);
    }, 60_000);

    it('9. THE RESULT: turnout, quorum and the counts as cast, every receipt; the chain clean -- verifyChain and bin/CheckVoteChain.js', async () => {
        const board = await call('VoteGet', [u.pres, secret]);
        expect(board['ballot']?.[0]).toMatchObject({ Phase: 'finished', Casts: 7, Eligible: 9 });
        expect(board['result']?.[0]).toMatchObject({ Casts: 7, Eligible: 9 });
        expect(board['receipts']?.map((r) => r['Receipt'])).toContain(presReceipt);
        expect(board['voters']?.map((r) => r['MemberID']).sort()).toEqual([m.v1, m.v2, m.v3, m.v4, m.v5, m.sec, m.pres].sort());
        expect('named' in board).toBe(false);   // a secret vote names nobody's choice, not even to the board
        const v = board['vote']?.[0] ?? {};
        const res = voteResult({ vote: { Majority: String(v['Majority']), Quorum: String(v['Quorum']), Binding: v['Binding'], Secret: v['Secret'] },
            payload: String(board['result']?.[0]?.['Payload']), proposals: board['proposals'] ?? [], options: board['options'] ?? [] });
        // as cast in steps 3 and 8: v1 for / Ana, v2 for / Ana, v3 for / Ivo, v4 against / Ana, v5 abstain / Ana, sec for / abstain, pres for / Ana
        expect(res).toMatchObject({ Casts: 7, Eligible: 9, TurnoutPermille: 778, QuorumMet: true, SmallGroup: false });
        expect(res?.Proposals[0]).toMatchObject({ For: 5, Against: 1, Abstain: 1, Adopted: true });
        expect(res?.Proposals[1]).toMatchObject({ Elected: [P.ana], Abstain: 1 });
        expect(res?.Proposals[1].Options.map((o) => o.Votes)).toEqual([5, 1]);
        const mine = await call('VoteMineGet', [u.v1, secret]);
        expect(mine['receipts']?.length).toBe(7);
        expect('myBallots' in mine).toBe(false);
        expect(await findings(secret, conn, [v1Hash])).toEqual([]);
        expect((await call('VoteChainGet', [u.pres, secret])).exit).toBe(0);
        const script = await runScript([String(secret), '--expect', v1Hash]);
        expect(script.code).toBe(0);
        expect(JSON.parse(script.out)).toMatchObject({ Votes: 1, Bad: 0 });
        expect(script.out).not.toMatch(/BallotKey|"Answer"/);
    }, 120_000);

    it('10. A TAMPERED ROW: a box row, a cast event, a removed or added event, the end moved, a proposal -- each found', async () => {
        const tampered = async (sql: string, p: unknown[]): Promise<string[]> => {
            await conn.query('START TRANSACTION');
            try {
                await conn.query(sql, p);
                return await findings(secret);
            } finally {
                await conn.query('ROLLBACK');
            }
        };
        const castSeq = Number(await one("SELECT MIN(`Seq`) FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'cast'", [secret]));
        const last = (await rows('SELECT `Seq`, `Hash` FROM `VoteChain` WHERE `VoteID` = ? ORDER BY `Seq` DESC LIMIT 1', [secret]))[0];
        expect(await tampered("UPDATE `VoteSecretBallots` SET `Answer` = IF(`Answer` = 'for', 'against', 'for') WHERE `VoteID` = ? AND `ProposalID` = ? LIMIT 1", [secret, P.p1])).toEqual(['closed']);
        expect(await tampered("INSERT INTO `VoteSecretBallots` (`BallotKey`, `VoteID`, `ProposalID`, `Answer`) VALUES (LOWER(HEX(RANDOM_BYTES(16))), ?, ?, 'for')", [secret, P.p1])).toEqual(['box', 'closed']);
        expect(await tampered('DELETE FROM `VoteSecretBallots` WHERE `VoteID` = ? LIMIT 1', [secret])).toEqual(['box', 'closed']);
        expect(await tampered("UPDATE `VoteChain` SET `Payload` = REPLACE(`Payload`, '\"self\"', '\"guardian\"') WHERE `VoteID` = ? AND `Seq` = ?", [secret, castSeq])).toEqual(['cast', 'hash']);
        expect(await tampered('DELETE FROM `VoteChain` WHERE `VoteID` = ? AND `Seq` = ?', [secret, castSeq])).toEqual(['cast', 'prev', 'seq']);
        const added = chainHash(String(last['Hash']), secret, Number(last['Seq']) + 1, 'cast', '2099-01-01 00:00:00', '{"MemberID": 1, "Receipt": "X", "CastAs": "self"}');
        expect(await tampered("INSERT INTO `VoteChain` (`VoteID`, `Seq`, `Kind`, `At`, `Payload`, `PrevHash`, `Hash`) VALUES (?, ?, 'cast', '2099-01-01 00:00:00', ?, ?, ?)",
            [secret, Number(last['Seq']) + 1, '{"MemberID": 1, "Receipt": "X", "CastAs": "self"}', last['Hash'], added])).toEqual(['cast', 'kind', 'time']);
        expect(await tampered('UPDATE `Votes` SET `EndsAt` = `EndsAt` + INTERVAL 1 HOUR WHERE `VoteID` = ?', [secret])).toEqual(['rules']);
        expect(await tampered("UPDATE `VoteProposals` SET `Title` = 'Godišnje izvješće za 2025.' WHERE `ProposalID` = ?", [P.p1])).toEqual(['content']);
        expect(await tampered("UPDATE `VoteRoll` SET `Eligible` = 0, `Reason` = 'category' WHERE `VoteID` = ? AND `MemberID` = ?", [secret, m.v6])).toEqual(['closed', 'content']);
        expect(await tampered("UPDATE `VoteCasts` SET `Receipt` = 'AAAA-BBBB-CCCC' WHERE `VoteID` = ? AND `MemberID` = ?", [secret, m.v1])).toEqual(['cast', 'closed']);
        expect(await findings(secret)).toEqual([]);
        // the script on the server finds a committed change, and nothing once it is put back
        const row = (await rows('SELECT `BallotKey`, `Answer` FROM `VoteSecretBallots` WHERE `VoteID` = ? AND `ProposalID` = ? ORDER BY `BallotKey` LIMIT 1', [secret, P.p1]))[0];
        await conn.query('UPDATE `VoteSecretBallots` SET `Answer` = ? WHERE `BallotKey` = ?', [row['Answer'] === 'for' ? 'against' : 'for', row['BallotKey']]);
        const bad = await runScript([String(secret)]);
        expect(bad.code).toBe(1);
        expect((JSON.parse(bad.out) as { Report: { Findings: Row[] }[] }).Report[0].Findings.map((f) => f['Code'])).toContain('closed');
        await conn.query('UPDATE `VoteSecretBallots` SET `Answer` = ? WHERE `BallotKey` = ?', [row['Answer'], row['BallotKey']]);
        expect((await runScript([String(secret)])).code).toBe(0);
    }, 120_000);

    it('11. THE DECISION goes into the register naming the close\'s hash; once; the anchor holds against a rewritten chain', async () => {
        const board = await call('VoteGet', [u.pres, secret]);
        const v = board['vote']?.[0] ?? {};
        const res = voteResult({ vote: { Majority: String(v['Majority']), Quorum: String(v['Quorum']), Binding: v['Binding'], Secret: v['Secret'] },
            payload: String(board['result']?.[0]?.['Payload']), proposals: board['proposals'] ?? [], options: board['options'] ?? [] });
        if (!res) throw new Error('no result');
        const closedHash = String(await one("SELECT `Hash` FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'closed'", [secret]));
        expect(String(board['ballot']?.[0]?.['LastHash'])).toBe(closedHash);
        const text = decisionText(v, res, closedHash, '27. 12. 2026. u 12:00');
        expect((await call('VoteDecisionEnter', [u.treas, secret, text])).exit).toBe(118226);
        const got = await call('VoteDecisionEnter', [u.pres, secret, text]);
        expect(got.exit).toBe(0);
        expect(got['decision']?.[0]).toMatchObject({ Consultation: 0 });
        expect((await call('VoteDecisionEnter', [u.sec, secret, text])).exit).toBe(118262);
        const d = (await rows('SELECT `VoteID`, `Consultation`, `Text` FROM `Decisions` WHERE `VoteID` = ?', [secret]))[0];
        expect(String(d['Text'])).toContain(closedHash);
        expect(await one("SELECT `Kind` FROM `VoteChain` WHERE `VoteID` = ? ORDER BY `Seq` DESC LIMIT 1", [secret])).toBe('decision');
        expect(await findings(secret)).toEqual([]);
        // somebody rewrites the whole chain consistently (a rule of the call changed, every hash after it recomputed): only the
        // register's entry gives it away -- it was written with the old close's hash and is never edited
        await conn.query('START TRANSACTION');
        try {
            await conn.query("UPDATE `VoteChain` SET `Payload` = CAST(JSON_SET(CAST(`Payload` AS JSON), '$.Rules.NoticeDays', 1) AS CHAR CHARACTER SET utf8mb4) WHERE `VoteID` = ? AND `Seq` = 1", [secret]);
            await rehashChain(secret);
            expect(await findings(secret)).toEqual(['anchor']);
        } finally {
            await conn.query('ROLLBACK');
        }
        expect(await findings(secret)).toEqual([]);
    });

    it('12. A SEARCH OF THE WHOLE DATABASE for a link between a person and a secret choice: none', async () => {
        const keys = (await rows('SELECT `BallotKey` FROM `VoteSecretBallots` WHERE `VoteID` = ?', [secret])).map((r) => String(r['BallotKey']));
        expect(keys).toHaveLength(14);
        expect(new Set(keys).size).toBe(14);
        // no other column anywhere is named like the box's key, and no foreign key points at the box
        expect(await rows("SELECT `TABLE_NAME` FROM information_schema.COLUMNS WHERE `TABLE_SCHEMA` = DATABASE() AND `COLUMN_NAME` = 'BallotKey'")).toEqual([{ TABLE_NAME: 'VoteSecretBallots' }]);
        expect(await rows("SELECT `TABLE_NAME` FROM information_schema.KEY_COLUMN_USAGE WHERE `TABLE_SCHEMA` = DATABASE() AND `REFERENCED_TABLE_NAME` = 'VoteSecretBallots'")).toEqual([]);
        // no key appears in any text of any other table (the chain, the casts, the log, the alerts, the audit, the mail log ...)
        const cols = await rows(`SELECT c.\`TABLE_NAME\`, c.\`COLUMN_NAME\` FROM information_schema.COLUMNS c INNER JOIN information_schema.TABLES t
            ON t.\`TABLE_SCHEMA\` = c.\`TABLE_SCHEMA\` AND t.\`TABLE_NAME\` = c.\`TABLE_NAME\` AND t.\`TABLE_TYPE\` = 'BASE TABLE'
            WHERE c.\`TABLE_SCHEMA\` = DATABASE() AND c.\`DATA_TYPE\` IN ('char', 'varchar', 'tinytext', 'text', 'mediumtext', 'longtext', 'json')
              AND NOT (c.\`TABLE_NAME\` = 'VoteSecretBallots')`);
        expect(cols.length).toBeGreaterThan(300);
        const re = keys.join('|');
        const hits: string[] = [];
        for (const c of cols) {
            const n = Number(await one(`SELECT COUNT(*) FROM \`${String(c['TABLE_NAME'])}\` WHERE CAST(\`${String(c['COLUMN_NAME'])}\` AS CHAR CHARACTER SET utf8mb4) REGEXP ?`, [re]));
            if (n > 0) hits.push(`${String(c['TABLE_NAME'])}.${String(c['COLUMN_NAME'])}`);
        }
        expect(hits).toEqual([]);
        // nothing names a choice next to a member: no named ballot of the secret vote, no cast event with choices
        expect(await one('SELECT COUNT(*) FROM `VoteBallots` WHERE `VoteID` = ?', [secret])).toBe(0);
        for (const e of await rows("SELECT `Payload` FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'cast'", [secret])) {
            expect(Object.keys(JSON.parse(String(e['Payload'])) as Row).sort()).toEqual(['CastAs', 'MemberID', 'Receipt']);
        }
        // the box has no order of its own: its rows come by the random key, not by when they were cast
        expect(await rows("SELECT `COLUMN_NAME` FROM information_schema.COLUMNS WHERE `TABLE_SCHEMA` = DATABASE() AND `TABLE_NAME` = 'VoteSecretBallots' ORDER BY `ORDINAL_POSITION`"))
            .toEqual(['BallotKey', 'VoteID', 'ProposalID', 'Answer', 'Picks'].map((n) => ({ COLUMN_NAME: n })));
        // a voter's own copy: the cast and its receipt, never what was chosen in a secret vote
        const secretNo = Number(await one('SELECT `No` FROM `Votes` WHERE `VoteID` = ?', [secret]));
        const exp = await call('UserDataExportGet', [u.v1, 0]);
        expect(exp['votesCastForYours']?.map((r) => r['Receipt'])).toHaveLength(1);
        expect((exp['voteBallotsOfYours'] ?? []).filter((r) => r['Club'] === 'Udruga Glas Dva' && Number(r['No']) === secretNo)).toEqual([]);
        expect(JSON.stringify(exp)).not.toMatch(new RegExp(re));
        // the procedures' log after the whole vote: no ballot, no key
        expect(JSON.stringify(await rows('SELECT `Log` FROM `Log4Procedures`'))).not.toMatch(/VoteCast|BallotKey/);
    }, 300_000);

    it('13. AN ERASED VOTER: the cast stays counted, the chain whole, the name gone', async () => {
        const email = String(await one('SELECT `Email` FROM `Users` WHERE `UserID` = ?', [u.v2]));
        await conn.query("INSERT INTO `DataDeletionRequests` (`UserID`, `Reason`, `Source`, `ExportedAt`) VALUES (?, 'votes2.db.spec', 'console', NOW())", [u.v2]);
        const erased = await call('AdminUserErase', [u.admin, u.v2, email, 0, 1]);
        expect(erased.exit).toBe(0);
        expect(await rows('SELECT `CastByUserID`, `CastByName` <> ? AS `Renamed` FROM `VoteCasts` WHERE `VoteID` = ? AND `MemberID` = ?', ['v2 Glas', secret, m.v2]))
            .toEqual([{ CastByUserID: null, Renamed: 1 }]);
        expect(await one('SELECT COUNT(*) FROM `VoteCasts` WHERE `VoteID` = ?', [secret])).toBe(7);
        expect(await findings(secret)).toEqual([]);
    });

    it('14. A PUBLIC VOTE records who voted how; without the statute clause it is a consultation in the register', async () => {
        await statute({ evote: 0 });
        const called = await callVote('Godišnja skupština', 'annual_report', DAY, 2 * DAY, [{ Title: 'Godišnje izvješće za 2026.', Text: '', Kind: 'yes_no', Seats: 1, Options: [] }]);
        expect(called.exit).toBe(0);
        pub = Number(called['vote']?.[0]?.['VoteID']);
        expect(called['vote']?.[0]?.['Binding']).toBe(0);
        const p = await proposalsOf(pub);
        await timeMachine(pub, -1, 30);
        const one1 = JSON.stringify([{ ProposalID: p.p1, Answer: 'for' }]);
        expect((await cast('v1', pub, one1)).exit).toBe(0);
        expect((await cast('v3', pub, JSON.stringify([{ ProposalID: p.p1, Answer: 'against' }]))).exit).toBe(0);
        expect((await cast('sec', pub, one1)).exit).toBe(0);
        // the cast event of a public vote carries the choices; the member reads their own
        const ev = JSON.parse(String(await one("SELECT `Payload` FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'cast' ORDER BY `Seq` LIMIT 1", [pub]))) as Row;
        expect(ev['Choices']).toEqual([{ ProposalID: p.p1, Answer: 'for', Picks: null }]);
        expect((await call('VoteMineGet', [u.v1, pub]))['myBallots']?.map((r) => r['Answer'])).toEqual(['for']);
        expect('named' in (await call('VoteGet', [u.pres, pub]))).toBe(false);   // not before the end
        await timeMachine(pub, null, 1);
        await sleep((await msToEnd(pub)) + 150);
        await call('VoteTick', [pub]);
        const board = await call('VoteGet', [u.pres, pub]);
        expect(board['named']?.map((r) => [r['MemberID'], r['Answer']]).sort()).toEqual([[m.v1, 'for'], [m.v3, 'against'], [m.sec, 'for']].sort());
        expect(await findings(pub)).toEqual([]);
        const v = board['vote']?.[0] ?? {};
        const res = voteResult({ vote: { Majority: String(v['Majority']), Quorum: String(v['Quorum']), Binding: v['Binding'], Secret: v['Secret'] },
            payload: String(board['result']?.[0]?.['Payload']), proposals: board['proposals'] ?? [], options: [] });
        if (!res) throw new Error('no result');
        expect(res).toMatchObject({ Binding: false, Casts: 3 });
        expect(res.QuorumMet).toBe(3 * 2 > res.Eligible);
        const text = decisionText(v, res, String(board['ballot']?.[0]?.['LastHash']), '27. 12. 2026. u 12:30');
        expect(text.split('\n')[0]).toMatch(/^Savjetovanje, nije odluka kluba/);
        const got = await call('VoteDecisionEnter', [u.pres, pub, text]);
        expect(got.exit).toBe(0);
        expect(got['decision']?.[0]).toMatchObject({ Consultation: 1 });
        expect(String(await one('SELECT `Title` FROM `Decisions` WHERE `VoteID` = ?', [pub]))).toMatch(/^Savjetovanje: /);
        expect(await findings(pub)).toEqual([]);
        const all = await runScript(['--all']);
        expect(JSON.parse(all.out)).toMatchObject({ Bad: 0 });
    }, 120_000);

    it('15. A SECRET VOTE OF FEWER THAN FIVE WITH THE RIGHT TO VOTE: the warning on the call', async () => {
        await statute({ cats: ['executive'] });
        const preview = await call('ClubVoteCreate', [u.pres, clubID, '', 'election', null, null, null, 0]);
        expect(preview['preview']?.[0]).toMatchObject({ Secret: 1, Eligible: 3, SmallGroup: 1 });
        const plain = await call('ClubVoteCreate', [u.pres, clubID, '', 'annual_report', null, null, null, 0]);
        expect(plain['preview']?.[0]).toMatchObject({ Secret: 0, SmallGroup: 0 });
    });
});
