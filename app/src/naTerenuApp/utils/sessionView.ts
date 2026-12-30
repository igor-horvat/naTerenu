/**
 * A SESSION AS A MEMBER OR A PARENT SEES IT (task 82; PLAN §4.27): Glasanje's page for a vote whose `Mode` is 'session' -- a
 * session of a club's body (the assembly, the board) in the room, online too where the statute allows. Its facts (when, where,
 * online, proxies), the agenda, MY MEMBERS' PRESENCE (in the room by the card or by hand at the desk, online by Pridruži se na
 * daljinu), THE ROUNDS (each item that decides is voted on for a few minutes: a row opens the round's own page, where Glasaj is
 * task 81's, for me, a child, or the member whose proxy I hold), the proxies my members gave (Povuci punomoć, asking) and hold.
 *
 * WHO MAY DO WHAT IS THE API'S (AssemblyMineGet, AssemblyJoin, AssemblyProxyWithdraw): a screen offers what arrived. Nothing here
 * carries an e-mail, a phone, an OIB or an address.
 */
import type { SessionMine, SessionMineRound, VoteRules } from '@library/services/votesService';
import type { ToneKind } from './tone';
import { sessionPhase, sessionState, voteDay, voteTitle, voteWhen, type Lang, type Worded } from './voteView';

type Tr = (key: string, options?: Record<string, unknown>) => string;
type Mode = { Mode?: string | null } | null | undefined;
type PhaseOf = { Status: string; OpenedAt?: string | null; FinishedAt?: string | null };
export { sessionPhase, sessionState, type SessionPhase, type Worded } from './voteView';

/** A session (its page shows the session); a round of one (its page is a ballot, as a vote's). */
export const isSession = (v: Mode): boolean => v?.Mode === 'session';
export const isRound = (v: Mode): boolean => v?.Mode === 'round';

/** The page's answer: the session's number and title; the club and its state (with the reason of a postponement or a cancel). */
export function sessionAnswer(v: VoteRules & { OpenedAt?: string | null; FinishedAt?: string | null }, s: SessionMine['session'], t: Tr, lang: Lang): { value: string; line: string; tone: ToneKind | null } {
    const st = sessionState({ Status: v.Status, StartsAt: v.StartsAt, OpenedAt: s?.OpenedAt ?? v.OpenedAt, FinishedAt: s?.FinishedAt ?? v.FinishedAt }, t, lang);
    const reason = v.Status === 'cancelled' ? v.CancelReason : v.Status === 'postponed' ? s?.PostponeReason ?? null : null;
    return { value: voteTitle(v), line: `${v.ClubName} · ${st.word}${reason ? `: ${reason}` : ''}`, tone: st.kind };
}

/** The session's facts: the body, when, where, online, proxies, the roll's day, the chair. */
export function sessionFacts(s: NonNullable<SessionMine['session']>, t: Tr, lang: Lang): [string, string][] {
    const facts: [string, string][] = [
        [t('votes.factBody'), t(`votes.body.${s.Body}`)],
        [t('votes.session.factWhen'), voteWhen(s.StartsAt, lang)],
        [t('votes.session.factPlace'), s.Place],
    ];
    if (Number(s.Remote) === 1) facts.push([t('votes.session.factOnline'), t('votes.session.onlineYes')]);
    facts.push([t('votes.session.factProxies'), Number(s.ProxiesAllowed) === 1 ? t('votes.session.proxiesYes', { n: Number(s.ProxyLimit ?? 0) }) : t('votes.session.proxiesNo')]);
    if (s.RollDate) facts.push([t('votes.factRoll'), voteDay(s.RollDate, lang)]);
    if (s.ChairName) facts.push([t('votes.session.factChair'), s.ChairName]);
    if (s.RecorderName) facts.push([t('votes.session.factRecorder'), s.RecorderName]);
    return facts.filter(([, x]) => x !== '');
}

/** The agenda: "1. Izvješće o radu"; "izvješće, bez glasanja" or "glasa se" (· tajno). */
export function agendaLines(items: SessionMine['items'], t: Tr): { key: number; title: string; line: string; text: string }[] {
    return [...items].sort((a, b) => a.Seq - b.Seq).map((i) => ({
        key: i.ItemID,
        title: `${i.Seq}. ${i.Title}`,
        line: Number(i.Decides) === 1 ? (Number(i.Secret) === 1 ? `${t('votes.session.itemVoted')} · ${t('votes.session.itemSecret')}` : t('votes.session.itemVoted')) : t('votes.session.itemReport'),
        text: i.Text ?? '',
    }));
}

type MineRow = SessionMine['mine'][number];
const clock = (iso: string | null | undefined, lang: Lang): string => voteWhen(iso, lang);
/** One of my members' presence in words: in the room (on paper), online, left, not present. */
export function presenceWord(m: MineRow, t: Tr, lang: Lang): Worded {
    if (!m.InAt) return { word: t('votes.session.notPresent'), kind: null };
    if (m.OutAt) return { word: t('votes.session.left', { when: clock(m.OutAt, lang) }), kind: null };
    if (m.Via === 'online') return { word: t('votes.session.presentOnline', { when: clock(m.InAt, lang) }), kind: 'good' };
    return { word: t(Number(m.Paper) === 1 ? 'votes.session.presentPaper' : 'votes.session.presentRoom', { when: clock(m.InAt, lang) }), kind: 'good' };
}
/** My members' presence as Facts: "Ja" / the child's name, the word in its tone. */
export function presenceFacts(mine: SessionMine['mine'], t: Tr, lang: Lang): (readonly [string, string, ToneKind | null, string])[] {
    return mine.map((m) => {
        const w = presenceWord(m, t, lang);
        const name = m.Level === 'own' ? t('votes.me') : `${m.Name} ${m.Surname}`.trim();
        const word = Number(m.Eligible) === 1 ? w.word : `${w.word}. ${t('votes.session.noVote')}`;
        return [name, word, w.kind, `vote-session-presence-${m.MemberID}`] as const;
    });
}

/** The session takes presence and ballots now: opened, not ended, not postponed or cancelled. */
export const sessionLive = (s: PhaseOf | null | undefined): boolean => !!s && sessionPhase(s) === 'opened';

/**
 * Pridruži se na daljinu / Napusti sjednicu: only where the statute let this session take part online (`Remote`) and while it is
 * open, for my members with the right to vote -- join when not present now, leave when present online (one present in the room
 * is the desk's: it records the leaving). The API decides again (AssemblyJoin).
 */
export function joinActions(s: (PhaseOf & { Remote?: number }) | null | undefined, mine: SessionMine['mine']): { memberID: number; join: boolean }[] {
    if (!s || Number(s.Remote ?? 0) !== 1 || !sessionLive(s)) return [];
    const out: { memberID: number; join: boolean }[] = [];
    for (const m of mine) {
        if (Number(m.Eligible) !== 1) continue;
        const present = !!m.InAt && !m.OutAt;
        if (!present) out.push({ memberID: m.MemberID, join: true });
        else if (m.Via === 'online') out.push({ memberID: m.MemberID, join: false });
    }
    return out;
}

/**
 * The rounds as rows, the open ones first: "Glasanje o točki 2" · "Izbor zamjenika predsjednika · do 18:05"; its value what is
 * mine in it -- "Glasajte: 2" while I may still give ballots, "Glasano", "Niste na glasanju" (not present at its opening), "Završeno".
 * A row opens the round's own page (its ballot and, once counted, its result).
 */
export function roundRows(rounds: readonly SessionMineRound[], t: Tr, lang: Lang): { roundID: number; title: string; line: string; value: string; tone: ToneKind | null; open: boolean }[] {
    const sorted = [...rounds].sort((a, b) => (Number(b.Open) - Number(a.Open)) || (a.ItemSeq - b.ItemSeq) || (a.RoundNo - b.RoundNo));
    return sorted.map((r) => {
        const open = Number(r.Open) === 1;
        const mine = Number(r.Mine ?? 0);
        const done = Number(r.Done ?? 0);
        const value = !open ? t('votes.session.roundEnded')
            : mine === 0 ? t('votes.session.roundNotYours')
                : done >= mine ? t('votes.session.roundDone') : t('votes.session.roundVote', { n: mine - done });
        const tone: ToneKind | null = open && mine > done ? 'warn' : open && mine > 0 ? 'good' : null;
        const title = Number(r.RoundNo) > 1 ? t('votes.session.roundTitleAgain', { seq: r.ItemSeq, n: r.RoundNo }) : t('votes.session.roundTitle', { seq: r.ItemSeq });
        const when = open ? t('votes.session.roundUntil', { when: voteWhen(r.EndsAt, lang) }) : voteWhen(r.FinishedAt ?? r.EndsAt, lang);
        return { roundID: r.VoteID, title, line: [r.Title, when].filter(Boolean).join(' · '), value, tone, open };
    });
}

/** "Glasanje o točki je otvoreno" on the page while a round waits for one of my ballots. */
export const roundWaiting = (rounds: readonly SessionMineRound[]): boolean =>
    rounds.some((r) => Number(r.Open) === 1 && Number(r.Mine ?? 0) > Number(r.Done ?? 0));

type GivenRow = SessionMine['proxiesGiven'][number];
type HeldRow = SessionMine['proxiesHeld'][number];
/**
 * A proxy one of my members gave: "Luka: punomoć Ivani Primjer" with its state; withdrawn by whom and when. Povuci punomoć while it
 * is active and the session not ended (the API refuses once the item opened with the proxy counted: 118286 / 118270).
 */
export function givenRow(p: GivenRow, names: ReadonlyMap<number, string>, s: PhaseOf | null | undefined, t: Tr, lang: Lang): { title: string; line: string; value: string; tone: ToneKind | null; canWithdraw: boolean } {
    const who = names.get(p.PrincipalMemberID) ?? '';
    const active = p.Status === 'active';
    const phase = s ? sessionPhase(s) : 'called';
    return {
        title: t('votes.session.givenTitle', { who, holder: p.HolderName }),
        line: active ? t('votes.session.givenSince', { when: voteWhen(p.AddedAt, lang) }) : t('votes.session.givenWithdrawn', { when: voteWhen(p.WithdrawnAt, lang) }),
        value: active ? t('votes.session.proxyActive') : t('votes.session.proxyWithdrawn'),
        tone: active ? 'good' : null,
        canWithdraw: active && (phase === 'called' || phase === 'opened'),
    };
}
/** A proxy one of my own holds: "Punomoć: Ivana Primjer" -- I cast her vote in each round she is represented at its opening. */
export function heldLine(p: HeldRow, t: Tr): readonly [string, string, ToneKind | null, string] {
    const active = p.Status === 'active';
    return [t('votes.session.heldTitle', { name: p.PrincipalName }), active ? t('votes.session.heldActive') : t('votes.session.proxyWithdrawn'), active ? 'good' : null, `vote-session-held-${p.ProxyID}`] as const;
}

/** The names of my members on the session's roll ("Ja" for my own). */
export const sessionNames = (mine: SessionMine['mine'], t: Tr): Map<number, string> =>
    new Map(mine.map((m) => [m.MemberID, m.Level === 'own' ? t('votes.me') : `${m.Name} ${m.Surname}`.trim()]));

/** Što je ovo? on a session's page. */
export const SESSION_WHAT_IS: readonly string[] = ['app:votes.session.whatIs1', 'app:votes.session.whatIs2', 'app:votes.session.whatIs3'];
