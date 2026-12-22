import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ClubStatus, MyClub } from '@library/services/clubsService';
import { CLAIM_RELATIONS, type ClaimRelation, type InviteRelation, type MemberLevel, type MyMembership, type ReceivedMemberInvite } from '@library/services/membersService';
import type { MySignupRequest, SignupStatus } from '@library/services/signupService';
import { rolesOf } from '../clubMode';
import { CLUB_STATUS_KEY, MEMBERSHIP_LEVEL_KEY, ROLE_KEY } from '../labels';
import {
    clubInviteTile, clubTile, clubsOffReasons, clubsWhatIs, inviteAcceptReason, inviteDecision, inviteOutcome, inviteRelation, isSelfInvite, joinSlug,
    membershipRow, membershipsByClub, signupActions, signupAnswered, signupAsked, signupDay, signupNeedsAnswer, signupRequestRow, signupTone, clubSportsLine,
} from '../clubsView';

/**
 * Task 60 (docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the invitations", Appendix A.24 items
 * 234–237, A.3 item 36, A.22 item 223): Moji klubovi, a club's invitation and my sign-up requests as utils/clubsView.ts works them
 * out, held against THE OLD CODE (screens/ClubsScreen, components/ClubInvites, components/MySignupRequests and Početna's tile before
 * task 60, their rules copied below): a club tile is off exactly when the card was, the memberships' words, the invitation's
 * preselection, refusals and **THE CALL IT SENDS = THE OLD ONE** (random answers), the requests' answer / open / withdraw for
 * exactly the requests the card offered them on, the join rule word for word. And the sources: tiles and rows, the asking pages,
 * one page per invitation with its own testIDs, the testIDs the scripts drive.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);

let seed = 60;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const maybe = <T>(x: T): T | null => (rnd() < 0.5 ? x : null);

// ── the old code's rules, copied (before task 60) ───────────────────────────────────────────────────────────────────────
/** screens/ClubsScreen: the card's `disabled`, its ✓ / › and its status line. */
const oldClubCard = (c: MyClub, activeClubID: number | null, busy: number | null, isOffline: boolean) => {
    const active = c.ClubID === activeClubID;
    const closed = c.Status === 'closed';
    return {
        disabled: busy !== null || isOffline || closed,
        check: closed ? '' : active ? '✓' : '›',
        roles: `${rolesOf(c).map((r) => tr(ROLE_KEY[r] ?? 'app:role.unknown')).join(' · ')}${c.City ? `  ·  ${c.City}` : ''}`,
        status: c.Status !== 'active' ? tr(CLUB_STATUS_KEY[c.Status] ?? 'app:clubStatus.active') : null,
        spinner: busy === c.ClubID,
    };
};
/** components/ClubInvites: the relation, the two refusals, the call and the notice. */
const isClaimRelation = (r: string): r is ClaimRelation => (CLAIM_RELATIONS as readonly string[]).includes(r);
const oldDecide = (inv: ReceivedMemberInvite, accept: boolean, picked: ClaimRelation | undefined, same: boolean | undefined) => {
    const self = Number(inv.IsSelf) === 1;
    const relation = self ? undefined : (picked ?? (isClaimRelation(inv.Relation) ? inv.Relation : undefined));
    if (accept && !self && !relation) return { error: 'app:clubInvite.errRelation' };
    if (accept && !self && inv.MatchPersonID && same === undefined) return { error: 'app:clubInvite.errSame' };
    const personID = accept && !self && inv.MatchPersonID && same ? inv.MatchPersonID : undefined;
    return {
        call: [inv.InviteID, accept, accept ? relation : undefined, personID],
        notice: !accept ? tr('clubInvite.declined')
            : self ? tr('clubInvite.acceptedSelf', { club: inv.ClubName }) : tr('clubInvite.accepted', { member: inv.MemberName, club: inv.ClubName }),
    };
};
/** components/MySignupRequests: what the card offered on a request. */
const oldRequestCard = (r: MySignupRequest, onOpenMembership: boolean) => {
    const asked = r.Status === 'open' && !!r.Question;
    const answered = asked && !!r.AnswerAt && (!r.QuestionAt || r.AnswerAt >= r.QuestionAt);
    return {
        asked, answered,
        answerBox: asked && !answered,
        open: r.Status === 'approved' && !!r.MemberID && onOpenMembership,
        withdraw: r.Status === 'open',
        waiting: r.Status === 'open' && !asked,
        day: r.Status === 'open' ? r.CreatedAt : r.DecidedAt ?? r.CreatedAt,
        badge: r.Status === 'approved' ? 'ok' : r.Status === 'refused' ? 'bad' : null,
    };
};
/** screens/ClubsScreen: "Pridruži se drugom klubu". */
const oldJoinSlug = (v: string): string | null => {
    const m = /\/k\/([a-z0-9-]+)/i.exec(v.trim());
    const slug = (m ? m[1] : v.trim()).toLowerCase();
    return /^(?=.{3,60}$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
};

const STATUSES: ClubStatus[] = ['requested', 'setup', 'active', 'paused', 'closed'];
const ROLES = ['president', 'treasurer', 'secretary', 'coach', 'team_manager'];
const randomClub = (id: number): MyClub => ({
    ClubID: id, ShortName: `NK ${id}`, LegalName: `Klub ${id}`, Slug: `nk-${id}`, City: maybe(pick(['Zagreb', 'Split', ''])), Status: pick(STATUSES), HasLogo: 0,
    Roles: ROLES.filter(() => rnd() < 0.4).join(',') || 'coach', IsActive: 0,
});
const INVITE_RELATIONS: InviteRelation[] = ['mother', 'father', 'legal_guardian', 'other', 'self'];
const randomInvite = (id: number): ReceivedMemberInvite => ({
    InviteID: id, ClubName: pick(['NK Primjer', 'RK Mladost']), MemberName: pick(['Luka H.', 'Ema K.']), Relation: pick(INVITE_RELATIONS),
    IsSelf: pick([0, 1]), ExpiresAt: '2027-01-01', MatchPersonID: rnd() < 0.4 ? 1 + Math.floor(rnd() * 9) : null,
});
const SIGNUP_STATUSES: SignupStatus[] = ['open', 'approved', 'refused', 'withdrawn'];
const DAYS = ['2026-12-01T10:00:00', '2026-12-05T10:00:00', '2026-12-09T10:00:00'];
const randomRequest = (id: number): MySignupRequest => ({
    RequestID: id, ClubID: 1, ClubName: 'NK Primjer', Slug: 'nk-primjer', Who: 'child', Name: 'Luka', Surname: pick(['Horvat', '']),
    BirthDate: null, GroupName: pick(['U11', '']), Status: pick(SIGNUP_STATUSES), Question: pick(['', 'Je li trenirao?']),
    QuestionAt: maybe(pick(DAYS)), Answer: pick(['', 'Da.']), AnswerAt: maybe(pick(DAYS)), DecideReason: pick(['', 'Popunjeno.']),
    CreatedAt: pick(DAYS), DecidedAt: maybe(pick(DAYS)), MemberID: maybe(7),
});

describe('the clubs with a role (A 235): a tile that acts, off exactly when the card was, its state in words', () => {
    it('3 000 random clubs: off, busy, "✓ Odabran", the status and the roles as the old card', () => {
        for (let i = 0; i < 3000; i++) {
            const c = randomClub(1 + Math.floor(rnd() * 5));
            const activeClubID = maybe(1 + Math.floor(rnd() * 5));
            const busy = maybe(1 + Math.floor(rnd() * 5));
            const offline = rnd() < 0.3;
            const old = oldClubCard(c, activeClubID, busy, offline);
            const v = clubTile(c, { activeClubID, offline, busyID: busy }, tr);
            assert.equal(v.disabled, old.disabled);
            assert.equal(v.busy, old.spinner);
            assert.equal(v.value, c.ShortName);
            assert.equal(v.context.replace(/\s+/g, ' '), old.roles.replace(/\s+/g, ' '), 'the roles and the town, the old words');
            assert.equal(v.label.includes(tr('clubs.chosen')), old.check === '✓' || (c.Status === 'closed' && c.ClubID === activeClubID), 'the ✓ is a word now');
            if (old.status) assert.ok(v.label.includes(old.status), `the status in words: ${v.label}`);
            if (!old.status && c.ClubID !== activeClubID) assert.equal(v.label, tr('clubs.tileLabel'));
        }
    });

    it('the reason the tiles are off is said above them: offline, a closed club (they were silently off)', () => {
        const open = randomClub(1); open.Status = 'active';
        const closed = { ...open, ClubID: 2, Status: 'closed' as ClubStatus };
        assert.deepEqual(clubsOffReasons([open], false), []);
        assert.deepEqual(clubsOffReasons([open], true), ['app:klub.offline']);
        assert.deepEqual(clubsOffReasons([open, closed], false), ['app:clubs.closedOff']);
        assert.deepEqual(clubsOffReasons([open, closed], true), ['app:klub.offline', 'app:clubs.closedOff']);
        assert.deepEqual(clubsOffReasons([], true), [], 'no tile, nothing to explain');
        for (const k of ['klub.offline', 'clubs.closedOff', 'clubs.chosen', 'clubs.tileLabel']) {
            for (const set of [HR, EN]) assert.equal(typeof lookup(set, k), 'string', k);
        }
    });
});

describe('the clubs\' sports (task 69): on each tile and over each club\'s memberships, in the reader\'s language', () => {
    const sports = [
        { ClubID: 30, SportID: 7, Code: 'tenis', Kind: 'racket' as const, NameHr: 'Tenis', NameEn: 'Tennis', Name: 'Tenis' },
        { ClubID: 30, SportID: 17, Code: 'ostalo', Kind: 'other' as const, NameHr: 'Ostalo', NameEn: 'Other', Name: 'Šah' },
        { ClubID: 10, SportID: 1, Code: 'nogomet', Kind: 'team' as const, NameHr: 'Nogomet', NameEn: 'Football', Name: 'Nogomet' },
    ];
    it('"Tenis · Šah" / "Tennis · Šah"; another club\'s not; none = no words', () => {
        assert.equal(clubSportsLine(sports, 30, 'hr'), 'Tenis · Šah');
        assert.equal(clubSportsLine(sports, 30, 'en'), 'Tennis · Šah');
        assert.equal(clubSportsLine(sports, 10, 'en'), 'Football');
        assert.equal(clubSportsLine(sports, 99, 'hr'), '');
        assert.equal(clubSportsLine(undefined, 30, 'hr'), '');
    });
    it('the tile\'s context ends with them; without them it is the old one', () => {
        const c = { ClubID: 30, ShortName: 'TK Primjer', LegalName: 'Teniski klub Primjer', Slug: 'tk-primjer', City: 'Zagreb', Status: 'active' as const, HasLogo: 0, Roles: 'president', IsActive: 1 };
        const t = (k: string) => k;
        assert.equal(clubTile(c, { activeClubID: 30, offline: false, busyID: null, sports: 'Tenis' }, t).context, 'app:role.president · Zagreb · Tenis');
        assert.equal(clubTile(c, { activeClubID: 30, offline: false, busyID: null }, t).context, 'app:role.president · Zagreb');
    });
});

describe('the memberships (A 236): rows by club, in the API\'s order, the old words', () => {
    it('grouped as the old cards were, each row "Luka (U11)" · its level · "bivši član"', () => {
        const LEVELS: MemberLevel[] = ['own', 'full', 'helper'];
        for (let n = 0; n < 200; n++) {
            const list: MyMembership[] = Array.from({ length: Math.floor(rnd() * 7) }, (_, i) => ({
                MemberID: 100 + i, ClubID: 1 + Math.floor(rnd() * 3), ClubName: '', ClubStatus: 'active', PersonID: i, Name: pick(['Luka', 'Ema', 'Ana']),
                Surname: 'H', Level: pick(LEVELS), MemberNo: null, Category: null, HasLeft: pick([0, 1]), CanSeeList: 0, Groups: pick(['', 'U11', 'U9, U11']),
            })).map((m) => ({ ...m, ClubName: `Klub ${m.ClubID}` }));
            const byClub = membershipsByClub(list);
            // The old loop, word for word.
            const old: { ClubID: number; members: number[] }[] = [];
            for (const m of list) {
                const c = old.find((x) => x.ClubID === m.ClubID);
                if (c) c.members.push(m.MemberID); else old.push({ ClubID: m.ClubID, members: [m.MemberID] });
            }
            assert.deepEqual(byClub.map((c) => ({ ClubID: c.ClubID, members: c.members.map((m) => m.MemberID) })), old);
            for (const m of list) {
                const r = membershipRow(m, tr);
                assert.equal(r.title, `${m.Name} (${m.Groups || tr('memberships.noGroup')})`);
                assert.equal(r.line, tr(MEMBERSHIP_LEVEL_KEY[m.Level] ?? 'app:memberships.own'));
                assert.equal(r.value, m.HasLeft === 1 ? tr('member.former') : null);
            }
        }
    });
});

describe('a club\'s invitation (A 36): its tile, its page, THE OLD CALL', () => {
    it('4 000 random answers: the preselection, the refusals, the call and the sentence are the old card\'s', () => {
        for (let i = 0; i < 4000; i++) {
            const inv = randomInvite(i + 1);
            const picked = rnd() < 0.5 ? pick(CLAIM_RELATIONS) : undefined;
            const same = pick([true, false, undefined]);
            const accept = rnd() < 0.7;
            const old = oldDecide(inv, accept, picked, same);
            const relation = inviteRelation(inv, picked);
            const reason = accept ? inviteAcceptReason(inv, relation, same) : null;
            if ('error' in old) { assert.equal(reason, old.error); continue; }
            assert.equal(reason, null);
            const d = inviteDecision(inv, accept, relation, same);
            assert.deepEqual([inv.InviteID, accept, d.relation, d.personID], old.call);
            assert.equal(inviteOutcome(inv, accept, tr), old.notice);
        }
    });

    it('the club\'s word is preselected when it is one of the three, as before; never for my own card', () => {
        const inv = randomInvite(1);
        for (const r of INVITE_RELATIONS) {
            inv.Relation = r;
            assert.equal(inviteRelation(inv, undefined), isClaimRelation(r) ? r : undefined);
            assert.equal(inviteRelation(inv, 'father'), 'father', 'my pick wins');
        }
        inv.IsSelf = 1;
        assert.equal(isSelfInvite(inv), true);
        assert.equal(inviteAcceptReason(inv, undefined, undefined), null, 'my own card: nothing to choose');
    });

    it('its tile says what Početna\'s said: "Poziv kluba" · the club · "NK Primjer vas je povezao s članom Luka H."', () => {
        const inv = randomInvite(3);
        inv.IsSelf = 0;
        assert.deepEqual(clubInviteTile(inv, tr), {
            label: tr('home.tile.clubInvite'), value: inv.ClubName, context: tr('clubInvite.title', { club: inv.ClubName, member: inv.MemberName }),
        });
        inv.IsSelf = 1;
        assert.equal(clubInviteTile(inv, tr).context, tr('clubInvite.titleSelf', { club: inv.ClubName, member: inv.MemberName }));
    });
});

describe('my sign-up requests (A 223): rows → each one\'s page, the same offers as the card', () => {
    it('3 000 random requests: the answer box, Otvorite članstvo and Povucite zahtjev for exactly the requests the card offered them on', () => {
        for (let i = 0; i < 3000; i++) {
            const r = randomRequest(i + 1);
            const withOpen = rnd() < 0.8;
            const old = oldRequestCard(r, withOpen);
            assert.equal(signupAsked(r), old.asked);
            assert.equal(signupAnswered(r), old.answered);
            assert.equal(signupNeedsAnswer(r), old.answerBox);
            assert.deepEqual(signupActions(r, withOpen), { answer: old.answerBox, openMembership: old.open, withdraw: old.withdraw });
            assert.equal(signupDay(r), old.day);
            assert.equal(signupTone(r.Status), old.badge === 'ok' ? 'good' : old.badge === 'bad' ? 'bad' : null, 'the badge\'s colour, beside its word');
            const row = signupRequestRow(r, tr, (v) => (v ? `day:${v.slice(0, 10)}` : ''));
            assert.equal(row.value, tr(`signup.status.${r.Status}`));
            assert.equal(row.valueLine, old.day ? `day:${old.day.slice(0, 10)}` : '');
            assert.equal(row.strong, old.answerBox, 'a question waiting for me stands out, in words too');
            assert.equal(row.line.includes(tr('signup.mine.toAnswer')), old.answerBox);
        }
    });
});

describe('Pridruži se drugom klubu (A 237): the old rule, word for word', () => {
    it('the address, a bare short name, junk', () => {
        const samples = ['nk-primjer', 'https://naterenu.app/k/nk-primjer', 'https://naterenu.app/k/NK-Primjer/upis', '  nk-x  ', 'ab', 'a--b', 'nk primjer',
            '/k/', 'https://x.hr/k/rk-mladost-split?x=1', '', 'x'.repeat(61), 'x'.repeat(60)];
        for (const s of samples) assert.equal(joinSlug(s), oldJoinSlug(s), s);
        const chars = 'abcAB-019/k: .';
        for (let i = 0; i < 3000; i++) {
            const s = Array.from({ length: Math.floor(rnd() * 20) }, () => pick(chars.split(''))).join('');
            assert.equal(joinSlug(s), oldJoinSlug(s), s);
        }
    });
});

describe('Što je ovo? (A 234–236): the lead, the foot and the memberships\' hint, as they stood', () => {
    it('with and without a role, with and without a membership', () => {
        assert.deepEqual(clubsWhatIs(0, 0), ['app:clubs.none']);
        assert.deepEqual(clubsWhatIs(2, 0), ['app:clubs.lead', 'app:clubs.foot']);
        assert.deepEqual(clubsWhatIs(0, 3), ['app:clubs.none', 'app:clubs.membersFoot']);
        assert.deepEqual(clubsWhatIs(1, 1), ['app:clubs.lead', 'app:clubs.foot', 'app:clubs.membersFoot']);
    });
});

describe('the sources: Moji klubovi, the invitation\'s page, a request\'s page, the testIDs', () => {
    const clubs = code('screens/ClubsScreen/index.tsx');
    const invites = code('components/ClubInvites/index.tsx');
    const requests = code('components/MySignupRequests/index.tsx');

    it('Moji klubovi: tiles and rows on a Page, nothing of its own to tap, its levels nested; a failed read says so', () => {
        assert.doesNotMatch(clubs, /TouchableOpacity|appAlert|fontSize|height:/);
        assert.match(clubs, /<Tile key=\{c\.ClubID\}[^>]*disabled=\{v\.disabled\}[^>]*onPress=\{\(\) => \{ void pick\(c\.ClubID\); \}\} testID=\{`club-\$\{c\.ClubID\}`\} \/>/);
        assert.match(clubs, /testID=\{`membership-row-\$\{m\.MemberID\}`\}/);
        assert.match(clubs, /testID=\{`member-club-\$\{club\.ClubID\}`\}/);
        for (const id of ['clubs-screen', 'memberships', 'clubs-claimCode', 'clubs-joinClub', 'clubs-clubRequest', 'clubs-join-input', 'clubs-join-open', 'clubs-join-error',
            'clubs-load-error', 'signup-requests', 'signup-requests-load-error', 'clubs-what-is']) {
            assert.ok(clubs.includes(`"${id}"`), id);
        }
        assert.match(clubs, /<MoreGroup>/);
        assert.match(clubs, /<SwipeBackWrapper parent=\{listLevel\} onBack=\{back\}>/);
        // The switch is the old one: PUT /clubs/active through useClubs' switchClub, then "Klub" mode.
        assert.match(clubs, /const r = await switchClub\(clubID, onOpenMode\);/);
        // The same three reads when it opens (the clubs, the memberships, my people with the invitations).
        assert.match(clubs, /await Promise\.all\(\[loadMine\(\), loadMemberships\(\), loadPersons\(\)\]\);/);
    });

    it('the invitation\'s page: one per invitation, its testIDs unique, Odbijte asking on the page with the old words', () => {
        assert.doesNotMatch(invites, /TouchableOpacity|appAlert|fontSize|height:/);
        for (const id of ['-page', '-accept', '-decline', '-rel-${r}', '-same-yes', '-same-no', '-error', '-done', '-close', '-decline-ask', '-decline-no', '-decline-ok']) {
            assert.ok(invites.includes(`\`\${id}${id}\``) || invites.includes(`\${id}${id}\``), id);
        }
        assert.match(invites, /const id = `club-invite-\$\{inviteID\}`;/);
        assert.match(invites, /testID=\{`club-invite-\$\{inv\.InviteID\}`\}/);
        assert.match(invites, /<Ask[^>]*question=\{t\('clubInvite\.declineTitle'\)\} body=\{t\('clubInvite\.declineBody', \{ club: inv\.ClubName \}\)\}/);
        // The old call, once.
        assert.equal((invites.match(/api\.inviteDecide\(/g) ?? []).length, 1);
        assert.match(invites, /api\.inviteDecide\(inv\.InviteID, accept, d\.relation, d\.personID\)/);
        // Početna, Moji klubovi and Moja djeca open this page.
        assert.match(code('screens/HomeScreen/index.tsx'), /return <ClubInvitePage inviteID=\{p\.inviteID\} onBack=\{closePage\} \/>;/);
        assert.match(code('screens/ChildrenScreen/index.tsx'), /case 'clubInvite': return <ClubInvitePage inviteID=\{l\.inviteID\} onBack=\{back\} \/>;/);
        assert.match(clubs, /return <ClubInvitePage inviteID=\{l\.inviteID\} onBack=\{back\} \/>;/);
    });

    it('a request\'s page: the card\'s calls, Povucite zahtjev asking on the page with the old words, the testIDs e2eTask11ui reads', () => {
        const page = requests.slice(requests.indexOf('export function SignupRequestPage'));
        assert.doesNotMatch(page, /TouchableOpacity|appAlert|fontSize/);
        assert.match(page, /svc\.answer\(r\.RequestID, text\)/);
        assert.match(page, /svc\.withdraw\(r\.RequestID\)/);
        assert.match(page, /<Ask[^>]*question=\{t\('signup\.mine\.withdrawTitle'\)\} body=\{t\('signup\.mine\.withdrawBody', \{ name: fullName\(r\), club: r\.ClubName \}\)\}/);
        for (const id of ['signup-request-status-', 'signup-request-reason-', 'signup-request-question-', 'signup-request-answer-', 'signup-request-answer-send-',
            'signup-request-open-', 'signup-request-withdraw-']) assert.ok(page.includes(`\`${id}\${id}`), id);
        assert.match(clubs, /testID=\{`signup-request-\$\{r\.RequestID\}`\}/);
    });

    it('every new word in HR and EN', () => {
        for (const k of ['clubs.loadFailed', 'clubs.joinQuestion', 'signup.mine.loadFailed', 'signup.mine.toAnswer']) {
            for (const set of [HR, EN]) assert.ok(typeof lookup(set, k) === 'string' && (lookup(set, k) as string).trim() !== '', k);
        }
    });
});
