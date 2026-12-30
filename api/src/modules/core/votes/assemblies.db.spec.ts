import { afterAll, beforeAll, expect, it } from '@jest/globals';
import { createConnection, type Connection, type RowDataPacket } from 'mysql2/promise';
import { join } from 'path';

import { type ThrowawayMysql, describeWithMysql, startThrowawayMysql } from '../../../common/testing/throwawayMysql.helperspec';
import { chainHash, sha256, verifyChain } from './voteChain';
import { voteResult } from './voteCount';
import { DEFAULT_DECISION_TYPES } from './voteRules';
import { auditSetsOf, filingsFor, paperTotalsToCounts, tieOutcome } from './voteSession';

const API_ROOT = join(__dirname, '../../../..');

/**
 * VOTES 3 ON THE REAL DATABASE (task 82; PLAN §4.27): a throw-away ACTIVE club, its board and six members (nine with the right to
 * vote), a statute with proxies (one per holder), members online, a tie repeated, a wait of 30 minutes to a third.
 *
 *   npx jest assemblies.db     # in every `pnpm test`: a throwaway MySQL of its own with the demo
 *
 * THE CLOCK: a session is called with its start ahead; the spec moves it (Votes.StartsAt and the chain's `called` Rules, the chain
 * rehashed), as votes2.db.spec does.
 *
 *  1. THE CALL: the agenda (118293), the notice, the remote rule; the `called` event with the rules and the agenda
 *  2. THE OFFICERS AND THE OPENING: a member as the chair works the desk; nobody else (118266); not before the start (118269)
 *  3. PRESENCE AND PROXIES: by hand, online by the member, on paper; a proxy with its paper (118286 without), the limit (118284),
 *     no chain of proxies (118285); the live quorum
 *  4. A PUBLIC ROUND: phones, the proxy's holder (never the principal: 118277), paper typed twice by two people (118279, 118280),
 *     PAPER DONE -> counted early; ONE VOTE PER MEMBER whatever the way (118251)
 *  5. A SECRET ROUND: only the totals (118278 for a ballot), typed twice, adding up (118281); a tie -> the repeated round of the two
 *  6. A PROXY WITHDRAWN by its member before the next round: the next round has one voter less
 *  7. NO QUORUM: 118274; the statute's wait (118288 twice), the reduced quorum after it; postponed; a repeat session named
 *  8. THE END, THE MINUTES (118289, 118290), THE LOCK with the filings; the session's and every round's chain clean
 *  9. THE MEMBER'S SIDE: my presence, my proxies given and held, the rounds I may vote in
 */
type Row = Record<string, unknown>;
type Sets = Record<string, Row[]> & { exit: number };

describeWithMysql('votes 3: sessions, rounds in the room, paper, proxies, the minutes (the real database)', () => {
    let mysqlServer: ThrowawayMysql | undefined;
    const server = (): ThrowawayMysql => { if (!mysqlServer) throw new Error('the throwaway MySQL did not start'); return mysqlServer; };
    let conn: Connection;
    let clubID = 0;
    let stamp = '';
    let memberNo = 500;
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
    const call = async (name: string, params: unknown[]): Promise<Sets> => {
        const out = parse((await conn.query<RowDataPacket[][]>(`CALL \`${name}\`(${params.map(() => '?').join(', ')})`, params))[0]);
        if (out.exit === 118221 || out.exit === 117010) {
            const log = await conn.query<RowDataPacket[]>('SELECT `Log` FROM `Log4Procedures` ORDER BY 1 DESC LIMIT 2');
            throw new Error(`${String(out.exit)} from ${name}: ${JSON.stringify(log[0])}`);
        }
        return out;
    };
    const utcIn = async (seconds: number): Promise<string> => String(await one(`SELECT DATE_FORMAT(UTC_TIMESTAMP() + INTERVAL ${String(seconds)} SECOND, '%Y-%m-%d %H:%i:%s')`));
    const DAY = 86_400;

    const statute = async (): Promise<void> => {
        const saved = await call('ClubStatuteDraftSave', [u.pres, clubID, '2024-03-28', 'Statut udruge Sjednica, 28. 3. 2024.', 'active,executive', '12', 'none', '',
            0, '', 0, '', 1, 1, '24', 1, '21',
            JSON.stringify([{ Body: 'assembly', Article: '18', Quorum: 'half', QuorumArticle: '19', EVote: 1, EVoteArticle: '20', NoticeDays: 0, NoticeArticle: '',
                Remote: 1, RemoteArticle: '22', TieRule: 'repeat', TieArticle: '23', WaitMinutes: 30, WaitQuorum: 'third', WaitArticle: '19' }]),
            JSON.stringify(DEFAULT_DECISION_TYPES.map(({ source: _s, ...t }) => ({ ...t })))]);
        expect(saved.exit).toBe(0);
        expect((await call('ClubStatuteConfirm', [u.treas, Number(saved['statute']?.[0]?.['StatuteID'])])).exit).toBe(0);
    };
    const AGENDA = [
        { Title: 'Izvješće predsjednika', Text: 'Predsjednik podnosi izvješće o radu.', Decides: 0 },
        { Title: 'Godišnje izvješće za 2026.', Text: 'Izvješće je u prilogu poziva.', Decides: 1, TypeCode: 'annual_report', Kind: 'yes_no', Seats: 1, Options: [] },
        { Title: 'Izbor predsjednika udruge', Text: '', Decides: 1, TypeCode: 'election', Kind: 'election', Seats: 1, Options: ['Ana Sjednica', 'Ivo Sjednica'], Represents: 1 },
        { Title: 'Izmjena statuta, čl. 12', Text: 'Novi tekst čl. 12.', Decides: 1, TypeCode: 'statute_change', Kind: 'yes_no', Seats: 1, Options: [] },
    ];
    const create = async (title: string, items: unknown[] = AGENDA, repeatOf = 0, apply = 1): Promise<Sets> =>
        call('AssemblyCreate', [u.pres, clubID, 'assembly', title, 1, 'Klupske prostorije, Ulica 1', await utcIn(DAY), 1, 'https://meet.example.com/sjednica',
            JSON.stringify(items), repeatOf, apply]);
    /** THE TIME MACHINE: the session's start moved to seconds from now, the `called` event the same, the chain rehashed. */
    const startIn = async (voteID: number, seconds: number): Promise<void> => {
        await conn.query(`UPDATE \`Votes\` SET \`StartsAt\` = UTC_TIMESTAMP() + INTERVAL ${String(seconds)} SECOND WHERE \`VoteID\` = ?`, [voteID]);
        await conn.query(`UPDATE \`VoteChain\` c INNER JOIN \`Votes\` v ON v.\`VoteID\` = c.\`VoteID\`
            SET c.\`Payload\` = CAST(JSON_SET(CAST(c.\`Payload\` AS JSON), '$.Rules.StartsAt', DATE_FORMAT(v.\`StartsAt\`, '%Y-%m-%d %H:%i:%s')) AS CHAR CHARACTER SET utf8mb4)
            WHERE c.\`VoteID\` = ? AND c.\`Seq\` = 1 AND c.\`Kind\` = 'called'`, [voteID]);
        const chain = await rows("SELECT `Seq`, `Kind`, DATE_FORMAT(`At`, '%Y-%m-%d %H:%i:%s') AS `At`, `Payload` FROM `VoteChain` WHERE `VoteID` = ? ORDER BY `Seq`", [voteID]);
        let prev = '0'.repeat(64);
        for (const e of chain) {
            const h = chainHash(prev, voteID, Number(e['Seq']), String(e['Kind']), String(e['At']), String(e['Payload']));
            await conn.query('UPDATE `VoteChain` SET `PrevHash` = ?, `Hash` = ? WHERE `VoteID` = ? AND `Seq` = ?', [prev, h, voteID, e['Seq']]);
            prev = h;
        }
    };
    const audit = async (voteID: number): Promise<ReturnType<typeof auditSetsOf>> =>
        auditSetsOf(parse((await conn.query<RowDataPacket[][]>('CALL `VoteAuditSets`(?)', [voteID]))[0]) as unknown as Record<string, Row[]>);
    const findings = async (voteID: number): Promise<string[]> => [...new Set(verifyChain(await audit(voteID)).map((f) => `${f.Code}${f.Seq ? `@${String(f.Seq)}` : ''}`))].sort();
    const proposalOf = async (roundID: number): Promise<{ p: number; opts: number[] }> => ({
        p: Number(await one('SELECT `ProposalID` FROM `VoteProposals` WHERE `VoteID` = ?', [roundID])),
        opts: (await rows('SELECT o.`OptionID` FROM `VoteOptions` o INNER JOIN `VoteProposals` p ON p.`ProposalID` = o.`ProposalID` WHERE p.`VoteID` = ? ORDER BY o.`Seq`', [roundID]))
            .map((r) => Number(r['OptionID'])),
    });
    const yes = (p: number, a: 'for' | 'against' | 'abstain'): string => JSON.stringify([{ ProposalID: p, Answer: a }]);
    const pick = (p: number, o: number | null): string => JSON.stringify([o === null ? { ProposalID: p, Answer: 'abstain' } : { ProposalID: p, Answer: 'option', Picks: [o] }]);
    const cast = (who: string, roundID: number, memberKey: string, choices: string): Promise<Sets> => call('VoteCast', [u[who], roundID, m[memberKey], choices]);
    const closed = async (voteID: number): Promise<Row> =>
        JSON.parse(String(await one("SELECT `Payload` FROM `VoteChain` WHERE `VoteID` = ? AND `Kind` = 'closed'", [voteID]))) as Row;
    const itemOf = async (sessionID: number, seq: number): Promise<number> =>
        Number(await one('SELECT `ItemID` FROM `AssemblyItems` WHERE `VoteID` = ? AND `Seq` = ?', [sessionID, seq]));

    beforeAll(async () => {
        mysqlServer = await startThrowawayMysql(API_ROOT, { demo: true });
        conn = await createConnection({ ...server().connectOptions, dateStrings: true, multipleStatements: false, charset: 'utf8mb4' });
        stamp = String(Date.now());
        clubID = await ins('INSERT INTO `Clubs` (`Oib`, `LegalName`, `ShortName`, `Slug`, `Status`) VALUES (?, ?, ?, ?, ?)',
            [stamp.slice(-11).padStart(11, '7'), `Udruga Sjednica ${stamp}`, 'Udruga Sjednica', `sjednica-spec-${stamp}`, 'active']);
        for (const k of [...VOTERS, 'stranger']) {
            u[k] = await ins("INSERT INTO `Users` (`Email`, `Name`, `Surname`, `LangID`, `Activity`) VALUES (?, ?, 'Sjednica', 5, 1)", [`votes3-${k}-${stamp}@example.com`, k]);
            await ins("INSERT INTO `Persons` (`UserID`, `Name`, `Surname`, `BirthDate`) VALUES (?, ?, 'Sjednica', '1980-01-01')", [u[k], k]);
        }
        await conn.query("INSERT INTO `ClubRoles` (`ClubID`, `UserID`, `Role`, `FromDate`) VALUES (?, ?, 'president', CURDATE()), (?, ?, 'treasurer', CURDATE()), (?, ?, 'secretary', CURDATE())",
            [clubID, u.pres, clubID, u.treas, clubID, u.sec]);
        for (const k of VOTERS) {
            const person = await one('SELECT `PersonID` FROM `Persons` WHERE `UserID` = ?', [u[k]]);
            m[k] = await ins("INSERT INTO `ClubMembers` (`ClubID`, `MemberNo`, `Name`, `Surname`, `BirthDate`, `JoinedDate`, `Category`, `PersonID`) VALUES (?, ?, ?, 'Sjednica', '1980-01-01', '2020-09-01', ?, ?)",
                [clubID, ++memberNo, k, ['pres', 'treas', 'sec'].includes(k) ? 'executive' : 'active', person]);
        }
        await statute();
    }, 600_000);

    afterAll(async () => {
        await conn?.end();
        await mysqlServer?.stop();
    }, 60_000);

    let S = 0;
    it('0. THE DEMO (demoAssemblies.sql): NK Primjer\'s session 2/<year> called through AssemblyCreate, its agenda of three, the roll frozen', async () => {
        const nk = Number(await one("SELECT `ClubID` FROM `Clubs` WHERE `Slug` = 'nk-primjer'"));
        const s = await rows("SELECT v.`VoteID`, v.`No`, v.`RollSize`, a.`Regular`, a.`Remote` FROM `Votes` v INNER JOIN `Assemblies` a ON a.`VoteID` = v.`VoteID` WHERE v.`ClubID` = ? AND v.`Mode` = 'session'", [nk]);
        expect(s).toHaveLength(1);
        expect(s[0]).toMatchObject({ No: 2, Regular: 0, Remote: 0 });
        expect(Number(s[0]['RollSize'])).toBeGreaterThan(0);
        expect((await rows('SELECT `Seq`, `Decides`, `Kind`, `Represents`, `Secret` FROM `AssemblyItems` WHERE `VoteID` = ? ORDER BY `Seq`', [s[0]['VoteID']])).map((r) => [r['Decides'], r['Kind'], r['Represents'], r['Secret']]))
            .toEqual([[0, 'yes_no', 0, 0], [1, 'election', 1, 1], [1, 'yes_no', 0, 0]]);
        expect(await one("SELECT GROUP_CONCAT(`Kind` ORDER BY `Seq`) FROM `VoteChain` WHERE `VoteID` = ?", [s[0]['VoteID']])).toBe('called');
    });

    it('1. THE CALL: the agenda is checked (118293), the rules and the agenda go into the `called` event', async () => {
        expect((await create('Skupština', [])).exit).toBe(118293);
        expect((await create('Skupština', [{ Title: 'Izbor', Decides: 1, TypeCode: 'election', Kind: 'election', Seats: 3, Options: ['A', 'B'] }])).exit).toBe(118293);
        expect((await create('Skupština', [{ Title: 'Boja', Decides: 1, TypeCode: 'other', Kind: 'choice', Seats: 1, Options: ['Plava'] }])).exit).toBe(118293);
        const preview = await create('Redovna sjednica Skupštine', AGENDA, 0, 0);
        expect(preview.exit).toBe(0);
        expect(preview['preview']?.[0]).toMatchObject({ Quorum: 'half', Remote: 1, ProxiesAllowed: 1, ProxyLimit: 1, TieRule: 'repeat', WaitMinutes: 30, WaitQuorum: 'third', Eligible: 9 });
        const made = await create('Redovna sjednica Skupštine');
        expect(made.exit).toBe(0);
        S = Number(made['vote']?.[0]?.['VoteID']);
        expect(await one('SELECT `Mode` FROM `Votes` WHERE `VoteID` = ?', [S])).toBe('session');
        const called = JSON.parse(String(await one("SELECT `Payload` FROM `VoteChain` WHERE `VoteID` = ? AND `Seq` = 1", [S]))) as { Rules: Row; Content: { Agenda: Row[]; Roll: unknown[] } };
        expect(called.Rules).toMatchObject({ Mode: 'session', ProxiesAllowed: 1, TieRule: 'repeat' });
        expect(called.Content.Agenda.map((i) => i['Title'])).toEqual(AGENDA.map((i) => i.Title));
        expect(called.Content.Roll).toHaveLength(9);
        // the items copied the statute's rules for their kind
        expect(await rows('SELECT `Seq`, `Majority`, `Secret` FROM `AssemblyItems` WHERE `VoteID` = ? ORDER BY `Seq`', [S])).toEqual([
            { Seq: 1, Majority: 'present_half', Secret: 0 }, { Seq: 2, Majority: 'present_half', Secret: 0 },
            { Seq: 3, Majority: 'present_half', Secret: 1 }, { Seq: 4, Majority: 'all_two_thirds', Secret: 0 }]);
        // a session is no vote of its own: not in the members' list of votes as a round, no ballot
        expect((await call('VoteCast', [u.v1, S, m.v1, '[]'])).exit).toBe(118263);
        expect(await findings(S)).toEqual([]);
    });

    it('2. THE OFFICERS AND THE OPENING: a member as the chair works the desk; nobody else; not before the start', async () => {
        expect((await call('AssemblyOpen', [u.v1, S])).exit).toBe(118267);
        const officers = { Chair: { MemberID: m.v1 }, Recorder: { MemberID: m.v2 }, Verifier1: { MemberID: m.v3 }, Verifier2: { Name: 'Gost Ovjerovitelj' } };
        expect((await call('AssemblyOfficersSet', [u.pres, S, JSON.stringify({ ...officers, Verifier1: { MemberID: m.v2 } })])).exit).toBe(118292);
        // four different people: the chair is no verifier either, a member and a typed name compared by the name
        expect((await call('AssemblyOfficersSet', [u.pres, S, JSON.stringify({ ...officers, Verifier2: { MemberID: m.v1 } })])).exit).toBe(118292);
        expect((await call('AssemblyOfficersSet', [u.pres, S, JSON.stringify({ ...officers, Recorder: { MemberID: m.v1 } })])).exit).toBe(118292);
        expect((await call('AssemblyOfficersSet', [u.pres, S, JSON.stringify({ ...officers, Verifier1: { Name: 'gost ovjerovitelj' } })])).exit).toBe(118292);
        // joining online before the chair opens it: not open yet (118268), also while the start is far
        expect((await call('AssemblyAttend', [u.v4, S, m.v4, 'self', 'online', 0, 1])).exit).toBe(118268);
        expect((await call('AssemblyOfficersSet', [u.v1, S, JSON.stringify(officers)])).exit).toBe(118267);
        expect((await call('AssemblyOfficersSet', [u.pres, S, JSON.stringify(officers)])).exit).toBe(0);
        expect((await call('AssemblyOpen', [u.v1, S])).exit).toBe(118269);
        expect((await call('AssemblyOpen', [u.v4, S])).exit).toBe(118267);
        await startIn(S, -60);
        expect((await call('AssemblyOpen', [u.v1, S])).exit).toBe(0);
        expect((await call('AssemblyOpen', [u.v1, S])).exit).toBe(118269);
        expect(await findings(S)).toEqual([]);
    });

    it('3. PRESENCE AND PROXIES: by hand, online by the member, on paper; a proxy with its paper; the limit; the live quorum', async () => {
        for (const k of ['pres', 'treas', 'sec', 'v1', 'v2', 'v3']) expect((await call('AssemblyAttend', [u.v2, S, m[k], 'hand', 'room', 0, 1])).exit).toBe(0);
        expect((await call('AssemblyAttend', [u.v2, S, m.v5, 'card', 'room', 1, 1])).exit).toBe(0);
        expect((await call('AssemblyAttend', [u.v4, S, m.v5, 'self', 'online', 0, 1])).exit).toBe(118267);
        expect((await call('AssemblyAttend', [u.v4, S, m.v4, 'self', 'online', 0, 1])).exit).toBe(0);
        expect((await call('AssemblyAttend', [u.stranger, S, m.v4, 'hand', 'room', 0, 1])).exit).toBe(118267);
        // the proxy: v6 (absent) to v3 (present), its signed paper required
        const paper = sha256('punomoć v6 -> v3');
        const proxy = (p: string, h: string, key = `assemblies/${String(clubID)}/p.pdf`, hash = paper, apply = 1): Promise<Sets> =>
            call('AssemblyProxyAdd', [u.sec, S, m[p], m[h], key, 'punomoc.pdf', 'application/pdf', 1000, hash, apply]);
        expect((await proxy('v6', 'v3', '', '')).exit).toBe(118286);
        expect((await proxy('v6', 'v3', '', '', 0))['check']?.[0]).toMatchObject({ ClubID: clubID });
        expect((await proxy('v6', 'v6')).exit).toBe(118285);
        expect((await call('AssemblyProxyAdd', [u.v4, S, m.v6, m.v3, 'k', 'p.pdf', 'application/pdf', 1, paper, 1])).exit).toBe(118267);
        expect((await proxy('v6', 'v3')).exit).toBe(0);
        expect((await proxy('v6', 'v2')).exit).toBe(118285);               // one proxy per principal
        expect((await proxy('v3', 'v2')).exit).toBe(118285);               // a holder gives none
        expect((await proxy('v4', 'v3')).exit).toBe(118284);               // the statute's limit: one
        const got = await call('AssemblyGet', [u.v1, S]);
        expect(got.exit).toBe(0);
        expect(got['live']?.[0]).toMatchObject({ Present: 9, Room: 7, Online: 1, Proxies: 1, PaperVoters: 1, Eligible: 9, QuorumMet: 1 });
        expect(await findings(S)).toEqual([]);
    });

    let R1 = 0;
    it('4. A PUBLIC ROUND: phones, the proxy\'s holder, paper typed twice by two people, counted early; one vote per member', async () => {
        const item2 = await itemOf(S, 2);
        expect((await call('AssemblyRoundOpen', [u.v4, S, item2, 5, 'first', null, 0])).exit).toBe(118267);
        expect((await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 1), 5, 'first', null, 0])).exit).toBe(118275);
        const opened = await call('AssemblyRoundOpen', [u.v1, S, item2, 5, 'first', null, 0]);
        expect(opened.exit).toBe(0);
        R1 = Number(opened['round']?.[0]?.['VoteID']);
        expect(opened['round']?.[0]).toMatchObject({ Present: 9, PaperVoters: 1, Proxies: 1 });
        expect((opened['alerts'] ?? []).length).toBeGreaterThanOrEqual(7);
        expect((await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 3), 5, 'first', null, 0])).exit).toBe(118273);
        // the holder's app: the round open, two ballots to give (own, v6's by proxy), none given yet
        const holder = await call('AssemblyMineGet', [u.v3, S]);
        expect((holder['rounds'] ?? []).find((r) => Number(r['VoteID']) === R1)).toMatchObject({ Open: 1, Mine: 2, Done: 0 });
        const { p } = await proposalOf(R1);
        for (const k of ['pres', 'treas', 'sec', 'v1', 'v2', 'v3', 'v4']) expect((await cast(k, R1, k, yes(p, k === 'v4' ? 'against' : 'for'))).exit).toBe(0);
        expect((await cast('v6', R1, 'v6', yes(p, 'for'))).exit).toBe(118277);        // represented: only through the holder
        expect((await cast('v5', R1, 'v5', yes(p, 'for'))).exit).toBe(118278);        // on paper
        expect((await cast('v3', R1, 'v6', yes(p, 'against'))).exit).toBe(0);          // the holder for v6
        expect((await cast('v3', R1, 'v6', yes(p, 'for'))).exit).toBe(118251);         // once
        expect(await one('SELECT `CastAs` FROM `VoteCasts` WHERE `VoteID` = ? AND `MemberID` = ?', [R1, m.v6])).toBe('proxy');
        // v5's paper: the chair types it, the chair again is refused, the recorder types another, the secretary the same
        const first = await cast('v1', R1, 'v5', yes(p, 'for'));
        expect(first.exit).toBe(0);
        expect(first['paper']?.[0]).toMatchObject({ State: 'pending' });
        expect((await cast('v1', R1, 'v5', yes(p, 'for'))).exit).toBe(118279);
        expect((await cast('v2', R1, 'v5', yes(p, 'abstain'))).exit).toBe(118280);
        expect(await one('SELECT `FinishedAt` FROM `Votes` WHERE `VoteID` = ?', [R1])).toBeNull();
        expect((await call('AssemblyPaperDone', [u.v1, R1])).exit).toBe(118294);
        expect((await cast('sec', R1, 'v5', yes(p, 'for'))).exit).toBe(0);
        expect(await one('SELECT `CastAs` FROM `VoteCasts` WHERE `VoteID` = ? AND `MemberID` = ?', [R1, m.v5])).toBe('paper');
        expect((await cast('v2', R1, 'v5', yes(p, 'for'))).exit).toBe(118251);
        const done = await call('AssemblyPaperDone', [u.v2, R1]);
        expect(done.exit).toBe(0);
        expect(done['round']?.[0]).toMatchObject({ Finished: 1 });
        const c = await closed(R1);
        expect(c).toMatchObject({ Casts: 9, Present: 9, PaperVoters: 1, Early: 1, Voters: { Room: 7, Online: 1, Proxies: 1 } });
        const v = (await audit(R1)).vote ?? {};
        const res = voteResult({ vote: { Majority: String(v['Majority']), Quorum: String(v['Quorum']), Binding: 1, Secret: 0 }, payload: JSON.stringify(c), proposals: [{ ProposalID: p, Kind: 'yes_no', Seats: 1 }], options: [] });
        expect(res?.QuorumMet).toBe(true);
        expect(res?.Present).toBe(9);
        expect(res?.Proposals[0]).toMatchObject({ For: 7, Against: 2, Adopted: true });
        expect(await findings(R1)).toEqual([]);
    });

    let R2 = 0;
    let R3 = 0;
    it('5. A SECRET ROUND: only the totals, typed twice, adding up; a tie -> the repeated round of the two', async () => {
        const opened = await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 3), 3, 'first', null, 0]);
        expect(opened.exit).toBe(0);
        R2 = Number(opened['round']?.[0]?.['VoteID']);
        const { p, opts: [ana, ivo] } = await proposalOf(R2);
        expect((await cast('v1', R2, 'v5', pick(p, ana))).exit).toBe(118278);         // a secret round's paper is totals only
        for (const [k, o] of [['pres', ana], ['treas', ana], ['sec', ana], ['v1', ana], ['v2', ivo], ['v3', ivo], ['v4', ivo]] as const) {
            expect((await cast(k, R2, k, pick(p, o))).exit).toBe(0);
        }
        expect((await cast('v3', R2, 'v6', pick(p, ivo))).exit).toBe(0);
        const totals = (who: string, counts: unknown, ballots = 1, invalid = 0): Promise<Sets> =>
            call('AssemblyPaperTotals', [u[who], R2, JSON.stringify(counts), ballots, invalid]);
        expect((await totals('v1', paperTotalsToCounts({ kind: 'election', proposalID: p, options: [ana, ivo] }, { valid: 1, abstain: 0, picks: { [ana]: 2 } }))).exit).toBe(118281);
        expect((await totals('v1', [[p, 'abstain', 0, 1]], 2)).exit).toBe(118281);           // more ballots than paper voters
        const abstained = paperTotalsToCounts({ kind: 'election', proposalID: p, options: [ana, ivo] }, { valid: 1, abstain: 1, picks: {} });
        expect((await totals('v1', abstained)).exit).toBe(0);
        expect((await totals('v1', abstained)).exit).toBe(118279);
        expect((await totals('sec', abstained)).exit).toBe(0);
        expect(await one("SELECT `Status` FROM `AssemblyPaperEntries` WHERE `VoteID` = ? AND `Kind` = 'totals'", [R2])).toBe('confirmed');
        expect((await call('AssemblyPaperDone', [u.v1, R2])).exit).toBe(0);
        const c = await closed(R2);
        expect(c).toMatchObject({ Casts: 8, Present: 9, PaperBallots: 1, Early: 1 });
        const tie = tieOutcome({ tieRule: 'repeat', secret: 1, kind: 'election', seats: 1, roundNo: 1 },
            voteResult({ vote: { Majority: 'present_half', Quorum: 'half', Binding: 1, Secret: 1 }, payload: JSON.stringify(c), proposals: [{ ProposalID: p, Kind: 'election', Seats: 1 }],
                options: [{ OptionID: ana, ProposalID: p, Seq: 1, Label: 'Ana Sjednica' }, { OptionID: ivo, ProposalID: p, Seq: 2, Label: 'Ivo Sjednica' }] })?.Proposals[0]);
        expect(tie).toMatchObject({ outcome: 'repeat', options: ['Ana Sjednica', 'Ivo Sjednica'], seats: 1 });
        expect(await findings(R2)).toEqual([]);
        // the repeated round: the two tied candidates
        expect((await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 3), 3, 'tie', JSON.stringify(['Ana Sjednica', 'Nitko']), 1])).exit).toBe(118276);
        const again = await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 3), 3, 'tie', JSON.stringify(tie.options), tie.seats]);
        expect(again.exit).toBe(0);
        R3 = Number(again['round']?.[0]?.['VoteID']);
        expect(again['round']?.[0]).toMatchObject({ RoundNo: 2 });
        const r3 = await proposalOf(R3);
        for (const k of ['pres', 'treas', 'sec', 'v1', 'v2']) expect((await cast(k, R3, k, pick(r3.p, r3.opts[0]))).exit).toBe(0);
        for (const k of ['v3', 'v4']) expect((await cast(k, R3, k, pick(r3.p, r3.opts[1]))).exit).toBe(0);
        expect((await cast('v3', R3, 'v6', pick(r3.p, r3.opts[1]))).exit).toBe(0);
        const t3 = paperTotalsToCounts({ kind: 'election', proposalID: r3.p, options: r3.opts }, { valid: 1, abstain: 0, picks: { [r3.opts[0]]: 1 } });
        expect((await call('AssemblyPaperTotals', [u.v2, R3, JSON.stringify(t3), 1, 0])).exit).toBe(0);
        expect((await call('AssemblyPaperTotals', [u.pres, R3, JSON.stringify(t3), 1, 0])).exit).toBe(0);
        expect((await call('AssemblyPaperDone', [u.pres, R3])).exit).toBe(0);
        expect(await findings(R3)).toEqual([]);
    });

    let R4 = 0;
    it('6. A PROXY WITHDRAWN BY ITS MEMBER before the next round: the next round has one voter less', async () => {
        const proxyID = Number(await one('SELECT `ProxyID` FROM `AssemblyProxies` WHERE `VoteID` = ? AND `Status` = \'active\'', [S]));
        expect((await call('AssemblyProxyWithdraw', [u.v4, proxyID])).exit).toBe(118287);
        const mine = await call('AssemblyMineGet', [u.v6, S]);
        expect(mine['proxiesGiven']?.[0]).toMatchObject({ ProxyID: proxyID, Status: 'active' });
        const w = await call('AssemblyProxyWithdraw', [u.v6, proxyID]);
        expect(w.exit).toBe(0);
        expect(w['proxy']?.[0]).toMatchObject({ WithdrawnHow: 'member' });
        expect((await call('AssemblyProxyWithdraw', [u.v6, proxyID])).exit).toBe(118286);
        const opened = await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 4), 2, 'first', null, 0]);
        expect(opened.exit).toBe(0);
        R4 = Number(opened['round']?.[0]?.['VoteID']);
        expect(opened['round']?.[0]).toMatchObject({ Present: 8, Proxies: 0 });
        const { p } = await proposalOf(R4);
        expect((await cast('v3', R4, 'v6', yes(p, 'for'))).exit).toBe(118231);          // no proxy held any more
        for (const k of ['pres', 'treas', 'sec', 'v1', 'v2', 'v3', 'v4']) expect((await cast(k, R4, k, yes(p, 'for'))).exit).toBe(0);
        expect((await cast('v1', R4, 'v5', yes(p, 'for'))).exit).toBe(0);
        expect((await cast('treas', R4, 'v5', yes(p, 'for'))).exit).toBe(118231);       // the treasurer is not the desk
        expect((await cast('v2', R4, 'v5', yes(p, 'for'))).exit).toBe(0);
        expect((await call('AssemblyPaperDone', [u.v1, R4])).exit).toBe(0);
        const c = await closed(R4);
        const res = voteResult({ vote: { Majority: 'all_two_thirds', Quorum: 'half', Binding: 1, Secret: 0 }, payload: JSON.stringify(c), proposals: [{ ProposalID: p, Kind: 'yes_no', Seats: 1 }], options: [] });
        expect(res?.Proposals[0]).toMatchObject({ For: 8, Adopted: true });         // 8 of the 9 on the roll: two thirds of all
        expect(await findings(R4)).toEqual([]);
    });

    it('7. NO QUORUM: refused; the statute\'s wait, the reduced quorum after it; postponed; a repeat session names it', async () => {
        const made = await create('Izvanredna sjednica Skupštine', [AGENDA[1]]);
        const S2 = Number(made['vote']?.[0]?.['VoteID']);
        await startIn(S2, -60);
        expect((await call('AssemblyWait', [u.pres, S2])).exit).toBe(118268);
        expect((await call('AssemblyOpen', [u.pres, S2])).exit).toBe(0);
        for (const k of ['pres', 'treas', 'sec']) expect((await call('AssemblyAttend', [u.pres, S2, m[k], 'hand', 'room', 0, 1])).exit).toBe(0);
        const item = await itemOf(S2, 1);
        expect((await call('AssemblyRoundOpen', [u.pres, S2, item, 5, 'first', null, 0])).exit).toBe(118274);
        expect((await call('AssemblyWait', [u.pres, S2])).exit).toBe(0);
        expect((await call('AssemblyWait', [u.pres, S2])).exit).toBe(118288);
        expect((await call('AssemblyRoundOpen', [u.pres, S2, item, 5, 'first', null, 0])).exit).toBe(118274);
        await conn.query('UPDATE `Assemblies` SET `WaitStartedAt` = UTC_TIMESTAMP() - INTERVAL 31 MINUTE WHERE `VoteID` = ?', [S2]);
        expect((await call('AssemblyGet', [u.pres, S2]))['live']?.[0]).toMatchObject({ Present: 3, Quorum: 'third', Reduced: 1, QuorumMet: 1 });
        // the wait counted only for the record here: postpone instead (3 of 9 is a third, so a round could open)
        expect((await call('AssemblyPostpone', [u.pres, S2, 'x'])).exit).toBe(118289);
        expect((await call('AssemblyPostpone', [u.pres, S2, 'Nema kvoruma ni nakon čekanja.'])).exit).toBe(0);
        expect(await one('SELECT `Status` FROM `Votes` WHERE `VoteID` = ?', [S2])).toBe('postponed');
        expect((await call('AssemblyRoundOpen', [u.pres, S2, item, 5, 'first', null, 0])).exit).toBe(118270);
        expect((await create('Ponovljena sjednica', [AGENDA[1]], S)).exit).toBe(118297);
        const rep = await create('Ponovljena sjednica Skupštine', [AGENDA[1]], S2);
        expect(rep.exit).toBe(0);
        expect(await one('SELECT `RepeatOfVoteID` FROM `Assemblies` WHERE `VoteID` = ?', [Number(rep['vote']?.[0]?.['VoteID'])])).toBe(S2);
        expect(await findings(S2)).toEqual([]);
    });

    it('8. THE END, THE MINUTES, THE LOCK with the filings; every chain clean', async () => {
        expect((await call('AssemblyMinutesSave', [u.v2, S, 'Zapisnik sa sjednice.'])).exit).toBe(118289);
        expect((await call('AssemblyEnd', [u.v4, S])).exit).toBe(118267);
        expect((await call('AssemblyEnd', [u.v1, S])).exit).toBe(0);
        expect((await call('AssemblyEnd', [u.v1, S])).exit).toBe(118270);
        expect((await call('AssemblyRoundOpen', [u.v1, S, await itemOf(S, 2), 5, 'first', null, 0])).exit).toBe(118270);
        const text = 'ZAPISNIK sa sjednice Skupštine udruge Sjednica.\nPrisutno 8 od 9 članova s pravom glasa.';
        expect((await call('AssemblyMinutesSave', [u.v2, S, text])).exit).toBe(0);
        expect((await call('AssemblyMinutesLock', [u.pres, S, '[]'])).exit).toBe(118290);
        const scan = sha256('potpisani zapisnik');
        expect((await call('AssemblyMinutesScan', [u.v2, S, '', 'z.pdf', 'application/pdf', 10, scan, 1])).exit).toBe(118290);
        expect((await call('AssemblyMinutesScan', [u.v2, S, `assemblies/${String(clubID)}/z.pdf`, 'zapisnik.pdf', 'application/pdf', 1000, scan, 1])).exit).toBe(0);
        const g = await call('AssemblyGet', [u.pres, S]);
        const filings = filingsFor({ regular: 1, sessionDay: String(await one("SELECT DATE_FORMAT(CONVERT_TZ(`StartsAt`, 'UTC', 'Europe/Zagreb'), '%Y-%m-%d') FROM `Votes` WHERE `VoteID` = ?", [S])),
            items: g['items'] ?? [], adopted: [{ ItemID: await itemOf(S, 3), Adopted: true }, { ItemID: await itemOf(S, 4), Adopted: true }] });
        expect(filings.map((f: { Kind: string }) => f.Kind).sort()).toEqual(['minutes', 'representatives', 'statute']);
        expect((await call('AssemblyMinutesLock', [u.v2, S, JSON.stringify(filings)])).exit).toBe(118266);
        expect((await call('AssemblyMinutesLock', [u.pres, S, JSON.stringify([{ Kind: 'statute', ItemID: 999999, Article: '', DueOn: null }])])).exit).toBe(118293);
        const locked = await call('AssemblyMinutesLock', [u.pres, S, JSON.stringify(filings)]);
        expect(locked.exit).toBe(0);
        expect(locked['minutes']?.[0]).toMatchObject({ TextSha256: sha256(text), ScanSha256: scan });
        expect(locked['filings']).toHaveLength(3);
        expect((await call('AssemblyMinutesSave', [u.v2, S, text + ' Ispravak.'])).exit).toBe(118289);
        const filing = Number(locked['filings']?.[0]?.['FilingID']);
        expect((await call('AssemblyFilingDone', [u.v2, filing, null, ''])).exit).toBe(118291);
        expect((await call('AssemblyFilingDone', [u.pres, filing, '2099-01-01', ''])).exit).toBe(118289);
        expect((await call('AssemblyFilingDone', [u.pres, filing, String(await one("SELECT DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'), '%Y-%m-%d')")), 'Predano osobno.'])).exit).toBe(0);
        expect(await findings(S)).toEqual([]);
        for (const r of [R1, R2, R3, R4]) expect(await findings(r)).toEqual([]);
        // a tampered round: the ended event names its closed hash, so a changed round is found from the session too
        await conn.query("UPDATE `VoteChain` SET `Hash` = REPEAT('0', 64) WHERE `VoteID` = ? AND `Kind` = 'closed'", [R1]);
        expect((await findings(S)).join(' ')).toMatch(/session_round_hash/);
        expect((await findings(R1)).length).toBeGreaterThan(0);
    });

    it('9. THE MEMBER\'S SIDE: my presence, my proxies, the rounds I could vote in; the scan once the minutes are locked', async () => {
        const v3 = await call('AssemblyMineGet', [u.v3, S]);
        expect(v3.exit).toBe(0);
        expect(v3['mine']?.[0]).toMatchObject({ MemberID: m.v3, Via: 'room' });
        expect(v3['proxiesHeld']?.[0]).toMatchObject({ PrincipalMemberID: m.v6, Status: 'withdrawn' });
        expect((v3['rounds'] ?? []).length).toBe(4);
        expect((await call('AssemblyMineGet', [u.stranger, S])).exit).toBe(118267);
        expect((await call('AssemblyMinutesFileGet', [u.v6, S]))['file']?.[0]).toMatchObject({ FileName: 'zapisnik.pdf' });
        expect((await call('AssemblyMinutesFileGet', [u.stranger, S])).exit).toBe(118267);
        // the rounds are not votes of the list: the members' Glasanja shows the session once
        const list = await call('VotesMine', [u.v3]);
        expect((list['votes'] ?? []).filter((v) => Number(v['VoteID']) === S)).toHaveLength(1);
        expect((list['votes'] ?? []).some((v) => [R1, R2, R3, R4].includes(Number(v['VoteID'])))).toBe(false);
    });
});
