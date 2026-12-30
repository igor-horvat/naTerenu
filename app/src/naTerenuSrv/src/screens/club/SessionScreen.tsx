import React, { useCallback, useEffect, useMemo, useState } from 'react';
import i18n from 'i18next';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    VOTE_LIMITS, useVotesService, type SessionDetail, type SessionItemView, type SessionOfficerInput, type SessionPaperTotalsInput, type SessionRoundView,
    type VoteAnswer, type VoteChoiceInput, type VoteProposalRow,
} from '@library/services/votesService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useVotesFileService } from '@/services/votesFileService';
import { isReadOnly } from '@/utils/readOnly';
import { formatDay } from './membersUi';
import {
    ANSWER_KEY, BODY_KEY, FILING_KEY, KIND_KEY, METHOD_KEY, OUTCOME_KEY, QUORUM_KEY, ROUND_REASON_KEY, SESSION_STATUS_KEY, TIE_KEY, TYPE_KEY, VIA_KEY, VotesNav,
    WAIT_KEY, articleWords, voteLabel, when,
} from './votesUi';

/**
 * A SESSION'S DESK (/club/votes/sessions/:voteID; PLAN §4.27; task 82): the facts and the statute's rules copied at the call; the
 * officers (the chair, the recorder, two verifiers) and Otvori sjednicu (the agenda's fingerprint locked); WHO IS PRESENT -- the member's
 * card code typed or scanned into the field, or by hand from the roll (in the room, in the room on paper, online where the statute allows,
 * left) -- with THE QUORUM COUNTED LIVE; proxies with their signed paper (only where the statute allows; withdrawn until the item
 * opens); each item's ROUNDS: Otvori glasanje for a few minutes (those present vote on their phones), the paper at the desk (a public
 * ballot typed by two people, a secret round's totals only, Papir je gotov), the result in the API's words, the statute's rule on a tie
 * (a repeated round, not adopted, the chair), Glasaj ponovno for a choice or an election with no result; the wait for a lower quorum,
 * Odgodi, Završi; THE MINUTES (the app's draft, edited, saved, PDF, the signed scan, then locked) and THE COUNTY OFFICE'S LIST with
 * deadlines (the app sends nothing). While the session is open the page reads itself again every 5 s. The API decides everything.
 */
const POLL_MS = 5000;
type Officer = 'Chair' | 'Recorder' | 'Verifier1' | 'Verifier2';
const OFFICERS: readonly Officer[] = ['Chair', 'Recorder', 'Verifier1', 'Verifier2'];
const OFFICER_KEY: Record<Officer, string> = {
    Chair: 'votes.session.officer.chair', Recorder: 'votes.session.officer.recorder', Verifier1: 'votes.session.officer.verifier1', Verifier2: 'votes.session.officer.verifier2',
};
const isUrl = (s: string): boolean => /^https:\/\/\S{4,}$/.test(s.trim());

/** What a paper ballot answers for one proposal: yes / no / abstain, or the options picked (at most the seats). */
interface PaperPick { answer: VoteAnswer | ''; picks: number[] }
const choicesOf = (p: VoteProposalRow, pick: PaperPick): VoteChoiceInput[] =>
    (pick.answer === 'option' ? [{ ProposalID: p.ProposalID, Answer: 'option', Picks: pick.picks }] : pick.answer ? [{ ProposalID: p.ProposalID, Answer: pick.answer }] : []);
const pickReady = (p: VoteProposalRow, pick: PaperPick): boolean => {
    if (pick.answer === '') return false;
    if (pick.answer !== 'option') return true;
    return pick.picks.length >= 1 && pick.picks.length <= (p.Kind === 'election' ? Math.max(1, p.Seats) : 1);
};

export const SessionScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { voteID: raw } = useParams();
    const voteID = Number(raw ?? 0);
    const svc = useVotesService();
    const files = useVotesFileService();
    const readOnly = isReadOnly();
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<SessionDetail | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
    const [officers, setOfficers] = useState<Record<Officer, { id: number; name: string }>>({
        Chair: { id: 0, name: '' }, Recorder: { id: 0, name: '' }, Verifier1: { id: 0, name: '' }, Verifier2: { id: 0, name: '' },
    });
    const [code, setCode] = useState('');
    const [codePaper, setCodePaper] = useState(false);
    const [q, setQ] = useState('');
    const [principal, setPrincipal] = useState(0);
    const [holder, setHolder] = useState(0);
    const [proxyFile, setProxyFile] = useState<File | null>(null);
    const [minutesFor, setMinutesFor] = useState<Record<number, number>>({});
    const [paper, setPaper] = useState<Record<number, PaperPick>>({});
    const [totals, setTotals] = useState<Record<string, number>>({});
    const [postponeReason, setPostponeReason] = useState('');
    const [text, setText] = useState<string | null>(null);
    const [scan, setScan] = useState<File | null>(null);
    const [doneOn, setDoneOn] = useState<Record<number, string>>({});

    const load = useCallback(async (quiet = false) => {
        if (!voteID) return;
        if (!quiet) setLoading(true);
        const r = await svc.session(voteID, lang);
        if (!quiet) setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else if (!quiet) { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [voteID, lang]);
    useEffect(() => { void load(); }, [load]);
    const s = data?.session;
    const live = !!s && !!s.OpenedAt && !s.FinishedAt && s.Status === 'called';
    // while the session is open the quorum, the rounds and the paper change from other desks and the phones: read again every 5 s
    useEffect(() => {
        if (!live) return undefined;
        const h = window.setInterval(() => { void load(true); }, POLL_MS);
        return () => window.clearInterval(h);
    }, [live, load]);
    // the officers' form starts from what the session has
    useEffect(() => {
        if (!s) return;
        setOfficers({
            Chair: { id: Number(s.ChairMemberID ?? 0), name: s.ChairMemberID ? '' : s.ChairName ?? '' },
            Recorder: { id: Number(s.RecorderMemberID ?? 0), name: s.RecorderMemberID ? '' : s.RecorderName ?? '' },
            Verifier1: { id: Number(s.Verifier1MemberID ?? 0), name: s.Verifier1MemberID ? '' : s.Verifier1Name ?? '' },
            Verifier2: { id: Number(s.Verifier2MemberID ?? 0), name: s.Verifier2MemberID ? '' : s.Verifier2Name ?? '' },
        });
        // only when another session is read, not on every poll
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [s?.VoteID]);

    const names = useMemo(() => new Map((data?.roll ?? []).map((m) => [m.MemberID, `${m.Name} ${m.Surname}`])), [data]);
    const nameOf = (id: number | null | undefined): string => names.get(Number(id ?? 0)) ?? `#${String(id ?? 0)}`;

    if (!voteID) return <div className="page"><Notice kind="error">{t('votes.notFound')}</Notice></div>;
    if (loading && !data) return <div className="page"><Spinner /></div>;
    if (!data || !s) return <div className="page"><VotesNav />{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;

    const desk = !readOnly && Number(data.access?.Desk ?? 0) === 1;
    const enter = !readOnly && Number(data.access?.Enter ?? 0) === 1;
    const status = s.Status !== 'called' ? s.Status : s.FinishedAt ? 'ended' : s.OpenedAt ? 'opened' : 'called';
    const ended = !!s.FinishedAt;
    const lv = data.live;
    const openRound = data.openRound;
    const roundOf = (id: number): { item: SessionItemView; round: SessionRoundView } | null => {
        for (const it of data.items) { const r = it.Rounds.find((x) => x.VoteID === id); if (r) return { item: it, round: r }; }
        return null;
    };
    const open = openRound ? roundOf(openRound) : null;
    const attendance = new Map(data.attendance.map((a) => [a.MemberID, a]));
    const eligible = data.roll.filter((m) => Number(m.Eligible) === 1);
    const shownRoll = q.trim() ? data.roll.filter((m) => `${m.Name} ${m.Surname} ${String(m.MemberNo)}`.toLowerCase().includes(q.trim().toLowerCase())) : data.roll;
    const said = (r: { success: boolean; error?: string }, ok: string) => setNote(r.success ? { kind: 'success', text: ok } : { kind: 'error', text: r.error ?? t('common.error') });
    const refresh = () => { void load(true); };
    const statusTone = status === 'opened' ? 'primary' : status === 'ended' ? 'success' : status === 'cancelled' || status === 'postponed' ? 'danger' : 'neutral';

    // ---- the officers
    const officerBody = (o: Officer): SessionOfficerInput | undefined => {
        const x = officers[o];
        if (x.id > 0) return { MemberID: x.id };
        const n = x.name.trim();
        return n ? { Name: n } : undefined;
    };
    const officersWhy = (): string | null => (officerBody('Chair') && officerBody('Recorder') ? null : t('votes.session.officer.needed'));
    const officerField = (o: Officer) => (
        <Field key={o} label={t(OFFICER_KEY[o])} htmlFor={`session-officer-${o}`}>
            <select id={`session-officer-${o}`} className="input input--select" value={String(officers[o].id)} data-testid={`session-officer-${o}`}
                onChange={(e) => setOfficers((x) => ({ ...x, [o]: { id: Number(e.target.value), name: '' } }))}>
                <option value="0">{t('votes.session.officer.typed')}</option>
                {data.roll.map((m) => <option key={m.MemberID} value={String(m.MemberID)}>{`${m.Name} ${m.Surname}`}</option>)}
            </select>
            {officers[o].id === 0 ? (
                <input className="input" maxLength={120} value={officers[o].name} placeholder={t('votes.session.officer.namePh')} aria-label={`${t(OFFICER_KEY[o])} · ${t('votes.session.officer.typed')}`}
                    data-testid={`session-officer-${o}-name`} onChange={(e) => setOfficers((x) => ({ ...x, [o]: { id: 0, name: e.target.value } }))} />
            ) : null}
        </Field>
    );

    // ---- the open round's paper
    const proposalOf = (r: SessionRoundView): VoteProposalRow | null => r.Proposals[0] ?? null;
    const paperPick = (memberID: number): PaperPick => paper[memberID] ?? { answer: '', picks: [] };
    const setPaperPick = (memberID: number, patch: Partial<PaperPick>) => setPaper((x) => ({ ...x, [memberID]: { ...paperPick(memberID), ...patch } }));
    const totalKey = (k: string) => `${String(openRound)}:${k}`;
    const totalOf = (k: string): number => totals[totalKey(k)] ?? 0;
    const totalInput = (k: string, label: string) => (
        <Field key={k} label={label} htmlFor={`session-total-${k}`}>
            <input id={`session-total-${k}`} className="input" type="number" min={0} max={VOTE_LIMITS.paperMax} value={String(totalOf(k))} data-testid={`session-total-${k}`}
                onChange={(e) => setTotals((x) => ({ ...x, [totalKey(k)]: Math.max(0, Math.min(VOTE_LIMITS.paperMax, Math.trunc(Number(e.target.value) || 0))) }))} />
        </Field>
    );
    const totalsBody = (p: VoteProposalRow): SessionPaperTotalsInput => ({
        Kind: p.Kind, ProposalID: p.ProposalID, Ballots: totalOf('ballots'), Invalid: totalOf('invalid'), Abstain: totalOf('abstain'),
        ...(p.Kind === 'yes_no' ? { For: totalOf('for'), Against: totalOf('against') } : { Picks: p.Options.map((o) => ({ OptionID: o.OptionID, Votes: totalOf(`o${String(o.OptionID)}`) })) }),
    });

    const ballotForm = (memberID: number, p: VoteProposalRow) => {
        const pick = paperPick(memberID);
        const seats = p.Kind === 'election' ? Math.max(1, p.Seats) : 1;
        return (
            <div className="formstack">
                <div className="chips">
                    {p.Kind === 'yes_no' ? (['for', 'against'] as const).map((a) => (
                        <button key={a} type="button" className={`chip${pick.answer === a ? ' chip--on' : ''}`} data-testid={`session-paper-${String(memberID)}-${a}`}
                            onClick={() => setPaperPick(memberID, { answer: a, picks: [] })}>{t(ANSWER_KEY[a])}</button>
                    )) : p.Options.map((o) => {
                        const on = pick.answer === 'option' && pick.picks.includes(o.OptionID);
                        return (
                            <button key={o.OptionID} type="button" className={`chip${on ? ' chip--on' : ''}`} data-testid={`session-paper-${String(memberID)}-o${String(o.OptionID)}`}
                                onClick={() => {
                                    const was = pick.answer === 'option' ? pick.picks : [];
                                    const next = on ? was.filter((x) => x !== o.OptionID) : seats === 1 ? [o.OptionID] : [...was, o.OptionID].slice(0, seats);
                                    setPaperPick(memberID, { answer: next.length ? 'option' : '', picks: next });
                                }}>{o.Label}</button>
                        );
                    })}
                    <button type="button" className={`chip${pick.answer === 'abstain' ? ' chip--on' : ''}`} data-testid={`session-paper-${String(memberID)}-abstain`}
                        onClick={() => setPaperPick(memberID, { answer: 'abstain', picks: [] })}>{t('votes.answer.abstain')}</button>
                </div>
                <ActionButton label={t('votes.session.paper.enter')} look="btn" testid={`session-paper-${String(memberID)}-go`}
                    disabled={!pickReady(p, pick)} disabledReason={t('votes.session.paper.pickFirst')}
                    run={async () => svc.cast(openRound, memberID, choicesOf(p, pick))}
                    onDone={() => { setPaper((x) => ({ ...x, [memberID]: { answer: '', picks: [] } })); refresh(); }} />
            </div>
        );
    };

    // ---- one item with its rounds and what the desk may do next
    const itemPanel = (it: SessionItemView) => {
        const last = it.Rounds[it.Rounds.length - 1];
        const mins = minutesFor[it.ItemID] ?? data.roundMinutes.default;
        const canOpen = desk && live && !openRound && Number(it.Decides) === 1;
        const minutesInput = (
            <input className="input" type="number" min={data.roundMinutes.min} max={data.roundMinutes.max} value={String(mins)} style={{ maxWidth: 90 }}
                aria-label={t('votes.session.round.minutes')} data-testid={`session-item-${String(it.ItemID)}-minutes`}
                onChange={(e) => setMinutesFor((x) => ({ ...x, [it.ItemID]: Math.max(data.roundMinutes.min, Math.min(data.roundMinutes.max, Math.trunc(Number(e.target.value) || 0))) }))} />
        );
        return (
            <div key={it.ItemID} className="formstack" data-testid={`session-agenda-${String(it.ItemID)}`} style={{ borderTop: '1px solid var(--border, #ddd)', paddingTop: 12 }}>
                <div><strong>{`${String(it.Seq)}. ${it.Title}`}</strong>{' '}
                    {Number(it.Decides) === 1 ? <Badge tone="primary">{t(TYPE_KEY[it.TypeCode as keyof typeof TYPE_KEY] ?? 'votes.type.other')}</Badge> : <Badge tone="neutral">{t('votes.session.report')}</Badge>}
                    {Number(it.Decides) === 1 ? <> <Badge tone="neutral">{t(KIND_KEY[it.Kind])}</Badge></> : null}
                    {Number(it.Secret) === 1 ? <> <Badge tone="indigo">{t('votes.session.secret')}</Badge></> : null}
                    {Number(it.Represents) === 1 ? <> <Badge tone="warning">{t('votes.session.represents')}</Badge></> : null}
                </div>
                {it.Text ? <div style={{ whiteSpace: 'pre-wrap' }}>{it.Text}</div> : null}
                {it.Options.length ? <div className="table__muted">{t('votes.session.options', { list: it.Options.join(', ') })}</div> : null}
                {it.Rounds.map((r) => (
                    <div key={r.VoteID} className="panel__hint" data-testid={`session-round-${String(r.VoteID)}`}>
                        <div><strong>{t('votes.session.round.no', { n: r.RoundNo })}</strong> · {t(ROUND_REASON_KEY[r.Reason])} · {when(r.StartsAt)} – {when(r.FinishedAt ?? r.EndsAt)}
                            {Number(r.Finished) === 1 ? <> <Badge tone="success">{t('votes.session.round.counted')}</Badge></> : <> <Badge tone="primary">{t('votes.session.round.open')}</Badge></>}</div>
                        {r.Present != null ? <div className="table__muted">{t('votes.session.round.present', {
                            n: Number(r.Present), room: Number(r.Room ?? 0), online: Number(r.Online ?? 0), proxies: Number(r.Proxies ?? 0), paper: Number(r.PaperVoters ?? 0),
                        })}{r.Quorum ? ` · ${t(QUORUM_KEY[r.Quorum])}${Number(r.Reduced) === 1 ? ` (${t('votes.session.reduced')})` : ''}` : ''}</div> : null}
                        {r.PaperDoneAt ? <div className="table__muted">{t('votes.session.paper.doneBy', { name: r.PaperDoneByName ?? '—', at: when(r.PaperDoneAt) })}</div> : null}
                        {r.Result ? (
                            <div data-testid={`session-round-${String(r.VoteID)}-result`}>
                                {r.Result.Head.map((h, k) => <div key={`h${String(k)}`}><strong>{h}</strong></div>)}
                                {r.Result.Lines.flat().map((l, k) => <div key={`l${String(k)}`}>{l}</div>)}
                            </div>
                        ) : null}
                    </div>
                ))}
                {last && Number(last.Finished) === 1 && it.Tie ? (
                    <Notice kind={it.Tie.Outcome === 'none' ? 'info' : 'warning'}>
                        <span data-testid={`session-item-${String(it.ItemID)}-tie`}>{t(OUTCOME_KEY[it.Tie.Outcome], { rule: t(TIE_KEY[s.TieRule]), article: articleWords(s.TieArticle, lang) || t('votes.proposal') })}</span>
                        {Number(it.ByChair) === 1 ? <div>{t('votes.session.byChair')}</div> : null}
                    </Notice>
                ) : null}
                {last && Number(last.Finished) === 1 ? (
                    <div><Badge tone={Number(it.Adopted) === 1 ? 'success' : 'danger'}>{Number(it.Adopted) === 1 ? t('votes.session.adopted') : t('votes.session.notAdopted')}</Badge></div>
                ) : null}
                {canOpen && !last ? (
                    <div className="actionrow">
                        {minutesInput}
                        <ActionButton label={t('votes.session.round.openFirst')} look="btn" testid={`session-item-${String(it.ItemID)}-open`}
                            confirm={{ title: t('votes.session.round.openTitle', { title: it.Title }), body: t('votes.session.round.openBody', { n: mins, present: Number(lv?.Present ?? 0) }) }}
                            confirmBlocked={lv && Number(lv.QuorumMet) !== 1 ? t('votes.session.noQuorum') : null}
                            run={async () => svc.roundOpen(s.VoteID, it.ItemID, mins, 'first')} onDone={refresh} />
                    </div>
                ) : null}
                {canOpen && last && Number(last.Finished) === 1 && it.Tie?.Outcome === 'repeat' && it.Rounds.length < it.MaxRounds ? (
                    <div className="actionrow">
                        {minutesInput}
                        <ActionButton label={t('votes.session.round.openTie')} look="btn" testid={`session-item-${String(it.ItemID)}-tie-open`}
                            confirm={{ title: t('votes.session.round.openTitle', { title: it.Title }), body: t('votes.session.round.tieBody', { list: it.Tie.Options.join(', ') || t(KIND_KEY[it.Kind]) }) }}
                            run={async () => svc.roundOpen(s.VoteID, it.ItemID, mins, 'tie', it.Tie?.Options, it.Tie?.Seats)} onDone={refresh} />
                    </div>
                ) : null}
                {canOpen && Number(it.Again) === 1 ? (
                    <div className="actionrow">
                        {minutesInput}
                        <ActionButton label={t('votes.session.round.openAgain')} look="ghost" testid={`session-item-${String(it.ItemID)}-again`}
                            confirm={{ title: t('votes.session.round.openTitle', { title: it.Title }), body: t('votes.session.round.againBody', { n: it.Rounds.length + 1, max: it.MaxRounds }) }}
                            run={async () => svc.roundOpen(s.VoteID, it.ItemID, mins, 'again', it.Options, it.Seats)} onDone={refresh} />
                    </div>
                ) : null}
            </div>
        );
    };

    const openP = open ? proposalOf(open.round) : null;
    const paperVoters = data.paperVoters.filter((x) => x.RoundID === openRound);
    const pendingTotals = data.paperTotals.filter((x) => x.RoundID === openRound);
    const minutesText = text ?? data.minutes?.Text ?? data.draft;
    const locked = !!data.minutes?.LockedAt;

    return (
        <div className="page" data-testid="session-screen">
            <VotesNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind={note.kind}><span data-testid="session-note">{note.text}</span></Notice> : null}

            <Panel title={`${t('votes.session.label', { label: voteLabel(s.No, s.Year) })} · ${s.Title}`} hint={t('votes.session.hint')}>
                <div className="kv" data-testid="session-facts">
                    <KV label={t('votes.col.status')}><Badge tone={statusTone}>{t(SESSION_STATUS_KEY[status])}</Badge></KV>
                    <KV label={t('votes.f.body')}>{t(BODY_KEY[s.Body])}{Number(s.Regular) === 1 ? ` · ${t('votes.session.regular')}` : ''}</KV>
                    <KV label={t('votes.session.new.starts')}>{when(s.StartsAt)}</KV>
                    <KV label={t('votes.session.new.place')}>{s.Place}</KV>
                    {Number(s.Remote) === 1 ? <KV label={t('votes.session.new.url')}>{isUrl(s.OnlineUrl) ? <a href={s.OnlineUrl} target="_blank" rel="noreferrer noopener">{s.OnlineUrl}</a> : s.OnlineUrl}</KV> : null}
                    <KV label={t('votes.f.rollDate')}>{formatDay(s.RollDate)}</KV>
                    <KV label={t('votes.f.roll')}>{t('votes.rollCount', { eligible: Number(s.RollEligible), size: Number(s.RollSize) })}</KV>
                    <KV label={t('votes.f.quorum')}>{t(QUORUM_KEY[s.Quorum])} {articleWords(s.QuorumArticle, lang)}</KV>
                    <KV label={t('votes.statute.proxies')}>{Number(s.ProxiesAllowed) === 1 ? `${t('votes.statute.proxyLimit', { n: Number(s.ProxyLimit) })} ${articleWords(s.ProxiesArticle, lang)}` : t('votes.session.rules.proxiesNo')}</KV>
                    <KV label={t('votes.session.rules.tie')}>{t(TIE_KEY[s.TieRule])} {articleWords(s.TieArticle, lang) || t('votes.proposal')}</KV>
                    <KV label={t('votes.session.rules.wait')}>{Number(s.WaitMinutes) > 0
                        ? `${t('votes.session.rules.waitText', { n: Number(s.WaitMinutes), quorum: t(WAIT_KEY[s.WaitQuorum]) })} ${articleWords(s.WaitArticle, lang)}` : t('votes.session.rules.noWait')}</KV>
                    <KV label={t('votes.session.statute')}>{s.StatuteReference || '—'}</KV>
                    <KV label={t('votes.session.called')}>{`${s.CalledByName} · ${when(s.CalledAt)}`}</KV>
                    {s.OpenedAt ? <KV label={t('votes.session.openedAt')}>{when(s.OpenedAt)}</KV> : null}
                    {s.ContentHash ? <KV label={t('votes.session.hash')}><code>{s.ContentHash.slice(0, 16)}…</code></KV> : null}
                    {s.FinishedAt ? <KV label={t('votes.session.endedAt')}>{when(s.FinishedAt)}</KV> : null}
                    {s.PostponeReason ? <KV label={t('votes.session.postponeReason')}>{s.PostponeReason}</KV> : null}
                    {s.CancelReason ? <KV label={t('votes.session.cancelReason')}>{s.CancelReason}</KV> : null}
                </div>
                {status === 'postponed' && enter ? (
                    <div className="actionrow">
                        <Link className="btn" data-testid="session-repeat" to={`/club/votes/sessions/new?repeat=${String(s.VoteID)}&body=${s.Body}&title=${encodeURIComponent(s.Title)}`}>{t('votes.session.repeat')}</Link>
                    </div>
                ) : null}
            </Panel>

            {lv && !ended && status !== 'cancelled' && status !== 'postponed' ? (
                <Panel title={t('votes.session.live.title')} hint={t('votes.session.live.hint')}>
                    <div className="kv" data-testid="session-live">
                        <KV label={t('votes.session.live.present')}><strong data-testid="session-live-present">{String(lv.Present)}</strong>{` / ${String(lv.Eligible)}`}</KV>
                        <KV label={t('votes.session.live.how')}>{t('votes.session.live.howText', { room: Number(lv.Room), online: Number(lv.Online), proxies: Number(lv.Proxies), paper: Number(lv.PaperVoters) })}</KV>
                        <KV label={t('votes.f.quorum')}>{t(QUORUM_KEY[lv.Quorum])}{Number(lv.Reduced) === 1 ? ` (${t('votes.session.reduced')})` : ''}{' '}
                            {Number(lv.QuorumMet) === 1 ? <Badge tone="success">{t('votes.session.quorumMet')}</Badge> : <Badge tone="warning">{t('votes.session.noQuorum')}</Badge>}</KV>
                        {s.WaitStartedAt ? <KV label={t('votes.session.rules.wait')}>{t('votes.session.waitUntil', { at: when(s.WaitEndsAt) })}{Number(s.WaitOver) === 1 ? ` · ${t('votes.session.waitOver')}` : ''}</KV> : null}
                    </div>
                    {desk ? (
                        <div className="actionrow">
                            {live && Number(s.WaitMinutes) > 0 && !s.WaitStartedAt && Number(lv.QuorumMet) !== 1 ? (
                                <ActionButton label={t('votes.session.wait')} look="ghost" testid="session-wait"
                                    confirm={{ title: t('votes.session.waitTitle'), body: t('votes.session.waitBody', { n: Number(s.WaitMinutes), quorum: t(WAIT_KEY[s.WaitQuorum]) }) }}
                                    run={async () => svc.sessionWait(s.VoteID)} onDone={refresh} />
                            ) : null}
                            {live ? (
                                <ActionButton label={t('votes.session.end')} look="btn" testid="session-end"
                                    confirm={{ title: t('votes.session.endTitle'), body: t('votes.session.endBody') }}
                                    confirmBlocked={openRound ? t('votes.session.roundStillOpen') : null}
                                    run={async () => svc.sessionEnd(s.VoteID)} onDone={refresh} />
                            ) : null}
                            <ActionButton label={t('votes.session.postpone')} look="ghost" tone="danger" testid="session-postpone"
                                confirm={{
                                    title: t('votes.session.postponeTitle'),
                                    body: <div className="formstack"><div>{t('votes.session.postponeBody')}</div>
                                        <textarea className="input" rows={3} maxLength={VOTE_LIMITS.noteMax} value={postponeReason} aria-label={t('votes.session.postponeReason')}
                                            data-testid="session-postpone-reason" onChange={(e) => setPostponeReason(e.target.value)} /></div>,
                                }}
                                confirmBlocked={postponeReason.trim().length < VOTE_LIMITS.noteMin ? t('votes.noteShort', { n: VOTE_LIMITS.noteMin }) : null}
                                run={async () => svc.sessionPostpone(s.VoteID, postponeReason.trim())} onDone={() => { setPostponeReason(''); refresh(); }} />
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {desk && !ended && status !== 'cancelled' && status !== 'postponed' ? (
                <Panel title={t('votes.session.officer.title')} hint={t('votes.session.officer.hint')}>
                    <div className="formgrid" data-testid="session-officers">{OFFICERS.map(officerField)}</div>
                    <div className="actionrow">
                        <ActionButton label={t('votes.session.officer.save')} look="ghost" testid="session-officers-save" confirmBlocked={officersWhy()}
                            confirm={{ title: t('votes.session.officer.saveTitle'), body: t('votes.session.officer.saveBody') }}
                            run={async () => {
                                const chair = officerBody('Chair'); const recorder = officerBody('Recorder');
                                const r = await svc.sessionOfficers(s.VoteID, {
                                    Chair: chair ?? {}, Recorder: recorder ?? {},
                                    ...(officerBody('Verifier1') ? { Verifier1: officerBody('Verifier1') } : {}), ...(officerBody('Verifier2') ? { Verifier2: officerBody('Verifier2') } : {}),
                                });
                                said(r, t('votes.session.officer.saved'));
                                return r;
                            }} onDone={refresh} />
                        {status === 'called' ? (
                            <ActionButton label={t('votes.session.open')} look="btn" testid="session-open"
                                confirm={{ title: t('votes.session.openTitle'), body: t('votes.session.openBody') }}
                                confirmBlocked={!s.ChairName || !s.RecorderName ? t('votes.session.officer.needed') : null}
                                run={async () => svc.sessionOpen(s.VoteID)} onDone={refresh} />
                        ) : null}
                    </div>
                </Panel>
            ) : null}

            {desk && !ended && status !== 'cancelled' && status !== 'postponed' ? (
                <Panel title={t('votes.session.attend.title')} hint={t('votes.session.attend.hint')} count={data.attendance.filter((a) => !a.OutAt).length}>
                    <div className="formstack">
                        <div className="formgrid">
                            <Field label={t('votes.session.attend.code')} htmlFor="session-card-code">
                                <input id="session-card-code" className="input" autoComplete="off" maxLength={200} value={code} data-testid="session-card-code" onChange={(e) => setCode(e.target.value)} />
                            </Field>
                        </div>
                        <label className="checkline">
                            <input type="checkbox" checked={codePaper} data-testid="session-card-paper" onChange={(e) => setCodePaper(e.target.checked)} /> {t('votes.session.attend.paper')}
                        </label>
                        <div className="actionrow">
                            <ActionButton label={t('votes.session.attend.card')} look="btn" testid="session-card-go" disabled={code.trim().length < 4} disabledReason={t('votes.session.attend.codeFirst')}
                                run={async () => {
                                    const r = await svc.sessionCard(s.VoteID, code.trim(), codePaper);
                                    said(r, r.success && r.data ? t('votes.session.attend.cardOk', { name: nameOf(r.data.member.MemberID) }) : '');
                                    return r;
                                }}
                                onDone={() => { setCode(''); refresh(); }} />
                        </div>
                        <Field label={t('votes.session.attend.search')} htmlFor="session-roll-q">
                            <input id="session-roll-q" className="input" value={q} data-testid="session-roll-q" onChange={(e) => setQ(e.target.value)} />
                        </Field>
                        <table className="table" data-testid="session-roll">
                            <thead><tr><th>{t('votes.col.member')}</th><th>{t('votes.col.right')}</th><th>{t('votes.session.attend.state')}</th><th /></tr></thead>
                            <tbody>
                                {shownRoll.map((m) => {
                                    const a = attendance.get(m.MemberID);
                                    const inNow = !!a && !a.OutAt;
                                    const yes = Number(m.Eligible) === 1;
                                    return (
                                        <tr key={m.MemberID} data-testid={`session-roll-${String(m.MemberID)}`}>
                                            <td>{`${m.Name} ${m.Surname}`}<div className="table__muted">{String(m.MemberNo)}</div></td>
                                            <td>{yes ? <Badge tone="success">{t('votes.yes')}</Badge> : <Badge tone="neutral">{t('votes.no')}</Badge>}</td>
                                            <td>{a ? (
                                                <>
                                                    {inNow ? <Badge tone="primary">{t(VIA_KEY[a.Via])}{Number(a.Paper) === 1 ? ` · ${t('votes.session.attend.onPaper')}` : ''}</Badge> : <Badge tone="neutral">{t('votes.session.attend.left')}</Badge>}
                                                    <div className="table__muted">{`${t(METHOD_KEY[a.Method])} · ${when(a.InAt)}${a.OutAt ? ` – ${when(a.OutAt)}` : ''}`}</div>
                                                </>
                                            ) : '—'}</td>
                                            <td>{yes ? (
                                                <div className="actionrow">
                                                    {!inNow ? <ActionButton label={t('votes.session.attend.room')} look="ghost" testid={`session-attend-${String(m.MemberID)}-room`}
                                                        run={async () => svc.sessionAttend(s.VoteID, m.MemberID, 'room', false, true)} onDone={refresh} /> : null}
                                                    {!inNow ? <ActionButton label={t('votes.session.attend.roomPaper')} look="ghost" testid={`session-attend-${String(m.MemberID)}-paper`}
                                                        run={async () => svc.sessionAttend(s.VoteID, m.MemberID, 'room', true, true)} onDone={refresh} /> : null}
                                                    {!inNow && Number(s.Remote) === 1 ? <ActionButton label={t('votes.session.attend.online')} look="ghost" testid={`session-attend-${String(m.MemberID)}-online`}
                                                        run={async () => svc.sessionAttend(s.VoteID, m.MemberID, 'online', false, true)} onDone={refresh} /> : null}
                                                    {inNow && a ? <ActionButton label={t('votes.session.attend.out')} look="ghost" testid={`session-attend-${String(m.MemberID)}-out`}
                                                        run={async () => svc.sessionAttend(s.VoteID, m.MemberID, a.Via, Number(a.Paper) === 1, false)} onDone={refresh} /> : null}
                                                </div>
                                            ) : null}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </Panel>
            ) : null}

            {Number(s.ProxiesAllowed) === 1 ? (
                <Panel title={t('votes.session.proxy.title')} hint={t('votes.session.proxy.hint', { n: Number(s.ProxyLimit), article: articleWords(s.ProxiesArticle, lang) })} count={data.proxies.filter((p) => p.Status === 'active').length}>
                    {data.proxies.length === 0 ? <EmptyState>{t('votes.session.proxy.none')}</EmptyState> : (
                        <table className="table" data-testid="session-proxies">
                            <thead><tr><th>{t('votes.session.proxy.principal')}</th><th>{t('votes.session.proxy.holder')}</th><th>{t('votes.col.status')}</th><th /></tr></thead>
                            <tbody>
                                {data.proxies.map((p) => (
                                    <tr key={p.ProxyID} data-testid={`session-proxy-${String(p.ProxyID)}`}>
                                        <td>{nameOf(p.PrincipalMemberID)}</td>
                                        <td>{nameOf(p.HolderMemberID)}</td>
                                        <td>{p.Status === 'active' ? <Badge tone="success">{t('votes.session.proxy.active')}</Badge> : <Badge tone="neutral">{t('votes.session.proxy.withdrawn')}</Badge>}
                                            <div className="table__muted">{p.Status === 'active' ? `${p.AddedByName} · ${when(p.AddedAt)}` : `${p.WithdrawnByName ?? '—'} · ${when(p.WithdrawnAt)}`}</div></td>
                                        <td><div className="actionrow">
                                            <button type="button" className="btn btn--ghost" data-testid={`session-proxy-${String(p.ProxyID)}-file`}
                                                onClick={() => { void files.openProxyFile(p.ProxyID).then((ok) => { if (!ok) setNote({ kind: 'error', text: t('common.error') }); }); }}>{t('votes.session.proxy.paper')}</button>
                                            {desk && p.Status === 'active' && !ended ? (
                                                <ActionButton label={t('votes.session.proxy.withdraw')} look="ghost" tone="danger" testid={`session-proxy-${String(p.ProxyID)}-withdraw`}
                                                    confirm={{ title: t('votes.session.proxy.withdrawTitle'), body: t('votes.session.proxy.withdrawBody', { name: nameOf(p.PrincipalMemberID) }) }}
                                                    run={async () => svc.proxyWithdraw(p.ProxyID)} onDone={refresh} />
                                            ) : null}
                                        </div></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {desk && !ended && status !== 'cancelled' && status !== 'postponed' ? (
                        <div className="formstack" data-testid="session-proxy-add">
                            <h3>{t('votes.session.proxy.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('votes.session.proxy.principal')} htmlFor="session-proxy-principal">
                                    <select id="session-proxy-principal" className="input input--select" value={String(principal)} data-testid="session-proxy-principal" onChange={(e) => setPrincipal(Number(e.target.value))}>
                                        <option value="0">—</option>
                                        {eligible.map((m) => <option key={m.MemberID} value={String(m.MemberID)}>{`${m.Name} ${m.Surname}`}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('votes.session.proxy.holder')} htmlFor="session-proxy-holder">
                                    <select id="session-proxy-holder" className="input input--select" value={String(holder)} data-testid="session-proxy-holder" onChange={(e) => setHolder(Number(e.target.value))}>
                                        <option value="0">—</option>
                                        {eligible.filter((m) => m.MemberID !== principal).map((m) => <option key={m.MemberID} value={String(m.MemberID)}>{`${m.Name} ${m.Surname}`}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('votes.session.proxy.file')} htmlFor="session-proxy-file">
                                    <input id="session-proxy-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" data-testid="session-proxy-file"
                                        onChange={(e) => setProxyFile(e.target.files?.[0] ?? null)} />
                                </Field>
                            </div>
                            <div className="actionrow">
                                <ActionButton label={t('votes.session.proxy.addGo')} look="btn" testid="session-proxy-add-go"
                                    disabled={!principal || !holder || principal === holder || !proxyFile} disabledReason={t('votes.session.proxy.addFirst')}
                                    run={async () => (proxyFile ? files.proxyAdd(s.VoteID, principal, holder, proxyFile) : { success: false, error: t('votes.session.proxy.addFirst') })}
                                    onDone={() => { setPrincipal(0); setHolder(0); setProxyFile(null); refresh(); }} />
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {open && openP ? (
                <Panel title={t('votes.session.round.openNow', { title: open.item.Title, n: open.round.RoundNo })} hint={t('votes.session.round.openHint', { at: when(open.round.EndsAt) })}>
                    <div className="formstack" data-testid="session-open-round">
                        <div><strong>{openP.Title}</strong> · {t(KIND_KEY[openP.Kind])}{openP.Kind === 'election' ? ` · ${t('votes.session.seats', { n: openP.Seats })}` : ''}</div>
                        {Number(open.round.Secret) === 1 ? (
                            <div className="formstack" data-testid="session-paper-totals">
                                <div className="panel__hint">{t('votes.session.paper.secretHint', { n: Number(open.round.PaperVoters ?? 0) })}</div>
                                {pendingTotals.map((x) => (
                                    <div key={x.EntryID} className="table__muted" data-testid={`session-totals-${String(x.EntryID)}`}>
                                        {x.Status === 'confirmed' ? t('votes.session.paper.totalsConfirmed', { a: x.EnteredByName, b: x.ConfirmedByName ?? '—' }) : t('votes.session.paper.totalsPending', { name: x.EnteredByName })}
                                        {x.Status === 'pending' && Number(x.Mine) === 1 && desk ? (
                                            <> <ActionButton label={t('votes.session.paper.withdraw')} look="ghost" testid={`session-totals-${String(x.EntryID)}-withdraw`}
                                                run={async () => svc.paperWithdraw(x.EntryID)} onDone={refresh} /></>
                                        ) : null}
                                    </div>
                                ))}
                                {desk && !open.round.PaperDoneAt ? (
                                    <>
                                        <div className="formgrid">
                                            {totalInput('ballots', t('votes.session.paper.ballots'))}
                                            {totalInput('invalid', t('votes.session.paper.invalid'))}
                                            {openP.Kind === 'yes_no' ? totalInput('for', t('votes.answer.for')) : null}
                                            {openP.Kind === 'yes_no' ? totalInput('against', t('votes.answer.against')) : null}
                                            {openP.Kind !== 'yes_no' ? openP.Options.map((o) => totalInput(`o${String(o.OptionID)}`, o.Label)) : null}
                                            {totalInput('abstain', t('votes.answer.abstain'))}
                                        </div>
                                        <div className="actionrow">
                                            <ActionButton label={t('votes.session.paper.totalsGo')} look="btn" testid="session-totals-go"
                                                confirm={{ title: t('votes.session.paper.totalsTitle'), body: t('votes.session.paper.totalsBody') }}
                                                run={async () => svc.paperTotals(openRound, totalsBody(openP))}
                                                onDone={() => { setTotals({}); refresh(); }} />
                                        </div>
                                    </>
                                ) : null}
                            </div>
                        ) : (
                            <div className="formstack" data-testid="session-paper-ballots">
                                <div className="panel__hint">{t('votes.session.paper.publicHint')}</div>
                                {paperVoters.length === 0 ? <EmptyState>{t('votes.session.paper.nobody')}</EmptyState> : (
                                    <table className="table">
                                        <thead><tr><th>{t('votes.col.member')}</th><th>{t('votes.col.status')}</th><th /></tr></thead>
                                        <tbody>
                                            {paperVoters.map((x) => (
                                                <tr key={x.MemberID} data-testid={`session-paper-${String(x.MemberID)}`}>
                                                    <td>{nameOf(x.MemberID)}{x.Via === 'proxy' ? <div className="table__muted">{t('votes.session.paper.byProxy', { name: nameOf(x.HolderMemberID) })}</div> : null}</td>
                                                    <td>{x.Entry === 'cast' ? <Badge tone="success">{t('votes.session.paper.cast')}</Badge>
                                                        : x.Entry === 'pending' ? <Badge tone="warning">{t('votes.session.paper.pending', { name: x.EnteredByName ?? '—' })}</Badge>
                                                            : <Badge tone="neutral">{t('votes.session.paper.none')}</Badge>}</td>
                                                    <td>{desk && x.Entry !== 'cast' && !open.round.PaperDoneAt ? (
                                                        x.Entry === 'pending' && Number(x.Mine) === 1 && x.EntryID ? (
                                                            <ActionButton label={t('votes.session.paper.withdraw')} look="ghost" testid={`session-paper-${String(x.MemberID)}-withdraw`}
                                                                run={async () => svc.paperWithdraw(Number(x.EntryID))} onDone={refresh} />
                                                        ) : ballotForm(x.MemberID, openP)
                                                    ) : null}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </div>
                        )}
                        {desk && !open.round.PaperDoneAt ? (
                            <div className="actionrow">
                                <ActionButton label={t('votes.session.paper.done')} look="btn" testid="session-paper-done"
                                    confirm={{ title: t('votes.session.paper.doneTitle'), body: t('votes.session.paper.doneBody') }}
                                    run={async () => svc.paperDone(openRound)} onDone={refresh} />
                            </div>
                        ) : null}
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('votes.session.agenda')} count={data.items.length} hint={t('votes.session.agendaHint')}>
                <div className="formstack" data-testid="session-agenda">{data.items.map(itemPanel)}</div>
            </Panel>

            {ended || status === 'postponed' ? (
                <Panel title={t('votes.session.minutes.title')} hint={t('votes.session.minutes.hint')}>
                    <div className="formstack" data-testid="session-minutes">
                        {data.minutes?.SavedAt ? <div className="table__muted">{t('votes.session.minutes.saved', { name: data.minutes.SavedByName, at: when(data.minutes.SavedAt) })}</div>
                            : <div className="table__muted">{t('votes.session.minutes.draftShown')}</div>}
                        <textarea className="input" rows={18} maxLength={VOTE_LIMITS.minutesMax} value={minutesText} disabled={!desk || locked} aria-label={t('votes.session.minutes.title')}
                            data-testid="session-minutes-text" onChange={(e) => setText(e.target.value)} />
                        <div className="actionrow">
                            {desk && !locked ? (
                                <ActionButton label={t('votes.session.minutes.save')} look="btn" testid="session-minutes-save"
                                    disabled={minutesText.trim().length < VOTE_LIMITS.minutesMin} disabledReason={t('votes.session.minutes.short', { n: VOTE_LIMITS.minutesMin })}
                                    run={async () => svc.minutesSave(s.VoteID, minutesText)} onDone={() => { setText(null); refresh(); }} />
                            ) : null}
                            {desk && !locked && data.minutes?.Text ? (
                                <button type="button" className="btn btn--ghost" data-testid="session-minutes-draft" onClick={() => setText(data.draft)}>{t('votes.session.minutes.redraft')}</button>
                            ) : null}
                            <button type="button" className="btn btn--ghost" data-testid="session-minutes-pdf"
                                onClick={() => { void files.minutesPdf(s.VoteID, `Zapisnik-${voteLabel(s.No, s.Year).replace('/', '-')}.pdf`).then((r) => { if (!r.success) setNote({ kind: 'error', text: r.error ?? t('common.error') }); }); }}>
                                {t('votes.session.minutes.pdf')}</button>
                        </div>
                        <h3>{t('votes.session.minutes.scan')}</h3>
                        {data.minutes?.ScanAt ? (
                            <div className="table__muted" data-testid="session-minutes-scan-shown">{t('votes.session.minutes.scanBy', { name: data.minutes.ScanByName ?? '—', at: when(data.minutes.ScanAt), file: data.minutes.ScanFileName ?? '' })}{' '}
                                <button type="button" className="btn btn--ghost" data-testid="session-minutes-scan-open"
                                    onClick={() => { void files.openMinutesScan(s.VoteID).then((ok) => { if (!ok) setNote({ kind: 'error', text: t('common.error') }); }); }}>{t('votes.session.minutes.scanOpen')}</button></div>
                        ) : <div className="panel__hint">{t('votes.session.minutes.scanHint')}</div>}
                        {desk && !locked ? (
                            <div className="actionrow">
                                <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" data-testid="session-minutes-scan-pick" aria-label={t('votes.session.minutes.scan')}
                                    onChange={(e) => setScan(e.target.files?.[0] ?? null)} />
                                <ActionButton label={t('votes.session.minutes.scanAdd')} look="ghost" testid="session-minutes-scan-add" disabled={!scan} disabledReason={t('votes.session.minutes.scanPick')}
                                    run={async () => (scan ? files.minutesScanAdd(s.VoteID, scan) : { success: false, error: t('votes.session.minutes.scanPick') })}
                                    onDone={() => { setScan(null); refresh(); }} />
                            </div>
                        ) : null}
                        {locked ? (
                            <Notice kind="success"><span data-testid="session-minutes-locked">{t('votes.session.minutes.locked', { name: data.minutes?.LockedByName ?? '—', at: when(data.minutes?.LockedAt) })}</span>
                                {data.minutes?.LockedHash ? <div className="table__muted"><code>{data.minutes.LockedHash.slice(0, 16)}…</code></div> : null}</Notice>
                        ) : desk && ended ? (
                            <div className="actionrow">
                                <ActionButton label={t('votes.session.minutes.lock')} look="btn" testid="session-minutes-lock"
                                    confirm={{ title: t('votes.session.minutes.lockTitle'), body: t('votes.session.minutes.lockBody') }}
                                    confirmBlocked={!data.minutes?.SavedAt ? t('votes.session.minutes.saveFirst') : !data.minutes.ScanAt ? t('votes.session.minutes.scanFirst') : text !== null ? t('votes.session.minutes.unsaved') : null}
                                    run={async () => svc.minutesLock(s.VoteID, lang)} onDone={refresh} />
                            </div>
                        ) : null}
                    </div>
                </Panel>
            ) : null}

            {ended ? (
                <Panel title={t('votes.session.filing.title')} hint={t('votes.session.filing.hint')}>
                    <div className="formstack" data-testid="session-filings">
                        {(locked ? data.filings : data.suggestedFilings).length === 0 ? <EmptyState>{t('votes.session.filing.none')}</EmptyState> : null}
                        {!locked && data.suggestedFilings.length ? <div className="panel__hint">{t('votes.session.filing.afterLock')}</div> : null}
                        {(locked ? data.filings : data.suggestedFilings).map((f, k) => (
                            <div key={f.FilingID ?? `s${String(k)}`} className="panel__hint" data-testid={`session-filing-${String(f.FilingID ?? `s${String(k)}`)}`}>
                                <div><strong>{t(FILING_KEY[f.Kind])}</strong>{' '}
                                    {f.DoneOn ? <Badge tone="success">{t('votes.session.filing.done', { day: formatDay(f.DoneOn) })}</Badge>
                                        : f.DueOn ? <Badge tone="warning">{t('votes.session.filing.due', { day: formatDay(f.DueOn) })}</Badge> : <Badge tone="neutral">{t('votes.session.filing.noDeadline')}</Badge>}</div>
                                <div>{f.Text}</div>
                                <div className="table__muted">{f.Article}</div>
                                {locked && f.FilingID && !f.DoneOn && enter ? (
                                    <div className="actionrow">
                                        <input className="input" type="date" value={doneOn[f.FilingID] ?? ''} style={{ maxWidth: 180 }} aria-label={t('votes.session.filing.doneOn')}
                                            data-testid={`session-filing-${String(f.FilingID)}-day`} onChange={(e) => setDoneOn((x) => ({ ...x, [Number(f.FilingID)]: e.target.value }))} />
                                        <ActionButton label={t('votes.session.filing.mark')} look="ghost" testid={`session-filing-${String(f.FilingID)}-done`}
                                            run={async () => svc.filingDone(Number(f.FilingID), doneOn[Number(f.FilingID)] || null)} onDone={refresh} />
                                    </div>
                                ) : null}
                                {f.DoneOn && f.DoneByName ? <div className="table__muted">{f.DoneByName}{f.Note ? `: ${f.Note}` : ''}</div> : null}
                            </div>
                        ))}
                        <div className="panel__hint">{t('votes.session.filing.sendsNothing')}</div>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
