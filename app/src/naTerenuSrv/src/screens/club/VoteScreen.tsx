import React, { useCallback, useEffect, useState } from 'react';
import i18n from 'i18next';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    VOTE_LIMITS, useVotesService, type VoteChainCheck, type VoteDetail, type VoteNamedRow, type VoteObjectionRow, type VoteProposalRow, type VoteRollRow,
} from '@library/services/votesService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useVotesFileService } from '@/services/votesFileService';
import { isReadOnly } from '@/utils/readOnly';
import { formatDay } from './membersUi';
import {
    ANSWER_KEY, BODY_KEY, CATEGORY_KEY, FEE_KEY, KIND_KEY, MAJORITY_KEY, OBJECTION_KEY, PHASE_KEY, PHASE_TONE, QUORUM_KEY, TYPE_KEY, VoteNoticeBox,
    VotesNav, articleWords, reasonKey, voteLabel, when,
} from './votesUi';

/**
 * ONE VOTE (/club/votes/:voteID; PLAN §4.25 steps 5-6; task 80): THE NOTICE FIRST (binding, or ONLY A CONSULTATION), the rules copied
 * at the call with their articles, THE ROLL FROZEN at the call with its day (a later payment or a new member does not change it), the
 * roll as PDF. While the vote has not started, the president and the
 * secretary may CORRECT A ROW WITH A REASON (a member missed at the call is put on it, marked as added by a correction) (into the log, the member told) and ACCEPT OR REFUSE AN OBJECTION (accepting one corrects
 * the row); the log of every correction below; Otkaži glasanje with a reason while it is called. The API decides who may do what.
 * TASK 81 (PLAN §4.26): GLASANJE -- the phase, the proposals, the files (added only before the opening, which locks their fingerprints
 * with the texts: ContentHash), Podsjeti one reminder to those who have not voted (at most every 6 hours; it says nothing of others'
 * votes), and ONLY ONCE COUNTED the turnout and the result in the API's words, who voted (never what, on a secret vote), a public
 * vote's answers, Provjeri lanac (every event against the one before) and Upiši u knjigu odluka. Cancelling also works while open.
 */
const sizeWords = (n: number): string => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(0.1, n / 1024).toFixed(1)} kB`);
const answerWords = (t: (k: string) => string, p: VoteProposalRow | undefined, r: Pick<VoteNamedRow, 'Answer' | 'Picks'>): string => {
    if (r.Answer !== 'option') return t(ANSWER_KEY[r.Answer]);
    const labels = new Map((p?.Options ?? []).map((o) => [o.OptionID, o.Label]));
    return (r.Picks ?? []).map((x) => labels.get(x) ?? `#${String(x)}`).join(', ');
};
const categoryWords = (t: (k: string) => string, c: string): string => {
    const k = (CATEGORY_KEY as Record<string, string>)[c];
    return k ? t(k) : c;
};

export const VoteScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { voteID: raw } = useParams();
    const voteID = Number(raw ?? 0);
    const svc = useVotesService();
    const files = useVotesFileService();
    const readOnly = isReadOnly();
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<VoteDetail | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notes, setNotes] = useState<Record<string, string>>({});
    const [cancelReason, setCancelReason] = useState('');
    const [pdfError, setPdfError] = useState<string | null>(null);
    const [picked, setPicked] = useState<File[]>([]);
    const [fileNote, setFileNote] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
    const [chain, setChain] = useState<VoteChainCheck['check'] | null>(null);
    const [chainError, setChainError] = useState<string | null>(null);
    const [checking, setChecking] = useState(false);

    const load = useCallback(async () => {
        if (!voteID) return;
        setLoading(true);
        const r = await svc.get(voteID, lang);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [voteID, lang]);
    useEffect(() => { void load(); }, [load]);

    const note = (key: string): string => notes[key] ?? '';
    const setNote = (key: string, v: string) => setNotes((n) => ({ ...n, [key]: v }));
    const noteBlocked = (key: string): string | null =>
        note(key).trim().length < VOTE_LIMITS.noteMin ? t('votes.noteShort', { n: VOTE_LIMITS.noteMin }) : null;
    const noteField = (key: string, label: string) => (
        <textarea className="input" rows={3} maxLength={VOTE_LIMITS.noteMax} value={note(key)} aria-label={label}
            data-testid={`vote-note-${key}`} onChange={(e) => setNote(key, e.target.value)} />
    );

    if (!voteID) return <div className="page"><Notice kind="error">{t('votes.notFound')}</Notice></div>;
    if (loading && !data) return <div className="page"><Spinner /></div>;
    if (!data) return <div className="page"><VotesNav />{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;

    const v = data.vote;
    const writable = !readOnly && Number(data.access.CanEnter) === 1;
    const open = Number(v.Open) === 1;
    const b = data.ballot ?? null;
    const phase = b?.Phase ?? (v.Status === 'cancelled' ? 'cancelled' : 'roll');
    const hasBallots = Number(b?.Ballots ?? 0) === 1;
    const called = v.Status === 'called' && phase !== 'finished';
    const proposals = [...(data.proposals ?? [])].sort((x, y) => x.Seq - y.Seq);
    const byID = new Map(proposals.map((p) => [p.ProposalID, p]));
    const checkChain = async () => {
        setChecking(true);
        const r = await svc.chain(v.VoteID, lang);
        setChecking(false);
        if (r.success && r.data) { setChain(r.data.check); setChainError(null); } else { setChain(null); setChainError(r.error ?? t('common.error')); }
    };
    const upload = async () => {
        if (!picked.length) return;
        const r = await files.addFiles(v.VoteID, picked);
        if (r.success) { setPicked([]); setFileNote({ kind: 'success', text: t('votes.ballot.filesAdded', { n: picked.length }) }); void load(); } else setFileNote({ kind: 'error', text: r.error ?? t('common.error') });
    };
    const rollOn = data.roll;
    const eligibleNow = rollOn.filter((m) => Number(m.Eligible) === 1).length;

    const rollRow = (m: VoteRollRow) => {
        const yes = Number(m.Eligible) === 1;
        const key = `row-${String(m.MemberID)}`;
        const changed = m.FrozenEligible != null && Number(m.FrozenEligible) !== Number(m.Eligible);
        return (
            <tr key={m.MemberID} data-testid={`vote-roll-${String(m.MemberID)}`}>
                <td>{`${m.Name} ${m.Surname}`}<div className="table__muted">{String(m.MemberNo)}</div></td>
                <td>{categoryWords(t, m.Category)}{m.Age != null ? <div className="table__muted">{t('votes.age', { n: Number(m.Age) })}</div> : null}</td>
                <td>{yes ? <Badge tone="success">{t('votes.yes')}</Badge> : <Badge tone="neutral">{t('votes.no')}</Badge>}
                    {!yes ? <div className="table__muted">{t(reasonKey(m.Reason))}</div> : null}
                    {yes && m.Casts === 'guardian' ? <div className="table__muted">{t('votes.castsGuardian')}</div> : null}
                    {changed ? <div className="table__muted">{t('votes.correctedAt', { at: when(m.CorrectedAt) })}</div> : null}
                    {Number(m.AddedLater ?? 0) === 1 ? <div className="table__muted">{t('votes.addedLater')}</div> : null}</td>
                <td>{writable && open ? (
                    <ActionButton label={yes ? t('votes.correct.remove') : t('votes.correct.add')} look="ghost" testid={`vote-correct-${String(m.MemberID)}`}
                        confirm={{
                            title: t(yes ? 'votes.correct.removeTitle' : 'votes.correct.addTitle', { name: `${m.Name} ${m.Surname}` }),
                            body: <div className="formstack"><div>{t('votes.correct.body')}</div>{noteField(key, t('votes.correct.note'))}</div>,
                        }}
                        confirmBlocked={noteBlocked(key)}
                        run={async () => svc.correct(v.VoteID, m.MemberID, !yes, note(key).trim())}
                        onDone={() => { setNote(key, ''); void load(); }} />
                ) : null}</td>
            </tr>
        );
    };

    const objectionRow = (o: VoteObjectionRow) => {
        const key = `obj-${String(o.ObjectionID)}`;
        const tone = o.Status === 'open' ? 'warning' : o.Status === 'accepted' ? 'success' : 'neutral';
        return (
            <div key={o.ObjectionID} className="panel__hint" data-testid={`vote-objection-${String(o.ObjectionID)}`} style={{ marginBottom: 12 }}>
                <div><strong>{`${o.Name ?? ''} ${o.Surname ?? ''}`.trim()}</strong> <Badge tone={tone}>{t(OBJECTION_KEY[o.Status] ?? OBJECTION_KEY.open)}</Badge></div>
                <div className="table__muted">{t('votes.objectionBy', { name: o.ByName ?? '—', at: when(o.CreatedAt) })}</div>
                <div style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{o.Text}</div>
                {o.Status !== 'open' && o.Status !== 'withdrawn' ? (
                    <div className="table__muted">{t('votes.objectionDecided', { name: o.DecidedByName ?? '—', at: when(o.DecidedAt) })}{o.Note ? `: ${o.Note}` : ''}</div>
                ) : null}
                {o.Status === 'open' && writable && open ? (
                    <div className="actionrow">
                        <ActionButton label={t('votes.decide.accept')} look="btn" testid={`vote-objection-accept-${String(o.ObjectionID)}`}
                            confirm={{ title: t('votes.decide.acceptTitle'), body: <div className="formstack"><div>{t('votes.decide.acceptBody')}</div>{noteField(`${key}-a`, t('votes.decide.note'))}</div> }}
                            confirmBlocked={noteBlocked(`${key}-a`)}
                            run={async () => svc.decide(o.ObjectionID, true, note(`${key}-a`).trim())}
                            onDone={() => { setNote(`${key}-a`, ''); void load(); }} />
                        <ActionButton label={t('votes.decide.refuse')} look="ghost" tone="danger" testid={`vote-objection-refuse-${String(o.ObjectionID)}`}
                            confirm={{ title: t('votes.decide.refuseTitle'), body: <div className="formstack"><div>{t('votes.decide.refuseBody')}</div>{noteField(`${key}-r`, t('votes.decide.note'))}</div> }}
                            confirmBlocked={noteBlocked(`${key}-r`)}
                            run={async () => svc.decide(o.ObjectionID, false, note(`${key}-r`).trim())}
                            onDone={() => { setNote(`${key}-r`, ''); void load(); }} />
                    </div>
                ) : null}
            </div>
        );
    };

    return (
        <div className="page" data-testid="vote-screen">
            <VotesNav />
            <VoteNoticeBox binding={v.Binding} text={v.Notice} />
            {error ? <Notice kind="error">{error}</Notice> : null}
            <p><Link to="/club/votes">{t('votes.back')}</Link></p>

            <Panel title={`${voteLabel(v.No, v.Year)} · ${v.Title}`} hint={t('votes.detailHint')}>
                <div className="kv" data-testid="vote-rules">
                    <KV label={t('votes.f.status')}>{v.Status === 'cancelled'
                        ? <Badge tone="danger">{t('votes.status.cancelled')}</Badge>
                        : <Badge tone={open ? 'neutral' : 'primary'}>{open ? t('votes.status.called') : t('votes.status.started')}</Badge>}</KV>
                    {v.Status === 'cancelled' ? <KV label={t('votes.f.cancelled')}>{`${v.CancelledByName ?? '—'}, ${when(v.CancelledAt)}: ${v.CancelReason ?? ''}`}</KV> : null}
                    <KV label={t('votes.f.kind')}>{t(TYPE_KEY[v.TypeCode])}</KV>
                    <KV label={t('votes.f.body')}>{t(BODY_KEY[v.Body])}</KV>
                    <KV label={t('votes.f.binding')}>{Number(v.Binding) === 1
                        ? `${t('votes.binding')} ${articleWords(v.EVoteArticle, lang)}` : t('votes.consultation')}</KV>
                    <KV label={t('votes.f.majority')}>{`${t(MAJORITY_KEY[v.Majority])} ${articleWords(v.TypeArticle, lang) || t('votes.proposal')}`}</KV>
                    <KV label={t('votes.f.quorum')}>{`${t(QUORUM_KEY[v.Quorum])} ${articleWords(v.QuorumArticle, lang)}`}</KV>
                    <KV label={t('votes.f.secret')}>{Number(v.Secret) === 1 ? t('common.yes') : t('common.no')}</KV>
                    <KV label={t('votes.f.voters')}>{articleWords(v.VotersArticle, lang) || '—'}</KV>
                    <KV label={t('votes.f.fee')}>{`${t(FEE_KEY[v.FeeRule])} ${articleWords(v.FeeArticle, lang)}`}</KV>
                    <KV label={t('votes.f.minors')}>{Number(v.MinorsVote) === 1 ? `${t('votes.statute.minorsYes')} ${articleWords(v.MinorsArticle, lang)}` : t('votes.statute.minorsNo')}</KV>
                    <KV label={t('votes.f.parent')}>{Number(v.ParentVotes) === 1 ? `${t('common.yes')} ${articleWords(v.ParentVotesArticle, lang)}` : t('common.no')}</KV>
                    <KV label={t('votes.f.starts')}>{when(v.StartsAt)}</KV>
                    <KV label={t('votes.f.rollDate')}>{formatDay(v.RollDate)}</KV>
                    <KV label={t('votes.f.roll')}>{t('votes.rollCount', { eligible: eligibleNow, size: rollOn.length })}
                        {eligibleNow !== Number(v.RollEligible) ? ` · ${t('votes.atCall', { n: Number(v.RollEligible) })}` : ''}</KV>
                    <KV label={t('votes.f.statute')}>{`${v.StatuteReference || '—'} · ${t('votes.statuteVersion', { n: Number(v.StatuteVersion) })}`}</KV>
                    <KV label={t('votes.f.called')}>{`${v.CalledByName}, ${when(v.CalledAt)}`}</KV>
                </div>
                <div className="actionrow">
                    <button type="button" className="btn btn--ghost" data-testid="vote-roll-pdf"
                        onClick={() => {
                            void files.rollPdf(v.VoteID, lang, `Popis-birača-${voteLabel(v.No, v.Year).replace('/', '-')}.pdf`)
                                .then((r) => setPdfError(r.success ? null : (r.error ?? t('common.error'))));
                        }}>{t('votes.rollPdf')}</button>
                </div>
                {pdfError ? <Notice kind="error">{pdfError}</Notice> : null}
            </Panel>

            {hasBallots && b ? (
                <Panel title={t('votes.ballot.title')} hint={t('votes.ballot.hint')}>
                    <div className="kv" data-testid="vote-ballot">
                        <KV label={t('votes.f.status')}><Badge tone={PHASE_TONE[phase] ?? 'neutral'}>{t(PHASE_KEY[phase] ?? PHASE_KEY.roll)}</Badge></KV>
                        <KV label={t('votes.ballot.when')}>{`${when(v.StartsAt)} – ${when(b.EndsAt)}`}</KV>
                        <KV label={t('votes.f.notice')}>{Number(b.NoticeDays) > 0 ? `${t('votes.statute.noticeDays', { n: Number(b.NoticeDays) })} ${articleWords(b.NoticeArticle, lang)}` : t('votes.statute.noNotice')}</KV>
                        <KV label={t('votes.ballot.eligible')}>{String(Number(b.Eligible))}</KV>
                        {b.OpenedAt ? <KV label={t('votes.ballot.opened')}>{when(b.OpenedAt)}</KV> : null}
                        {b.ContentHash ? <KV label={t('votes.ballot.contentHash')}><code data-testid="vote-content-hash">{b.ContentHash}</code></KV> : null}
                        {b.RemindedAt ? <KV label={t('votes.ballot.reminded')}>{when(b.RemindedAt)}</KV> : null}
                        {b.Casts != null ? <KV label={t('votes.ballot.casts')}>{t('votes.ballot.turnout', { casts: Number(b.Casts), eligible: Number(b.Eligible) })}</KV> : null}
                        {b.LastHash ? <KV label={t('votes.ballot.lastHash')}><code data-testid="vote-last-hash">{b.LastHash}</code></KV> : null}
                        {b.DecisionID ? <KV label={t('votes.ballot.decision')}>
                            <Link to={`/club/polls/decisions/${String(b.DecisionID)}`} data-testid="vote-decision-link">{voteLabel(b.DecisionNumber, b.DecisionYear)}</Link></KV> : null}
                    </div>
                    {Number(b.SmallGroup) === 1 ? <Notice kind="warning"><span data-testid="vote-small-group">{t('votes.smallGroup', { n: VOTE_LIMITS.minSecret })}</span></Notice> : null}
                    {phase === 'open' ? <Notice kind="info">{t('votes.ballot.noPartial')}</Notice> : null}

                    <h3>{t('votes.ballot.proposals')}</h3>
                    {proposals.map((p) => (
                        <div key={p.ProposalID} className="panel__hint" style={{ marginBottom: 12 }} data-testid={`vote-proposal-${String(p.ProposalID)}`}>
                            <div><strong>{`${String(p.Seq)}. ${p.Title}`}</strong> <Badge tone="neutral">{t(KIND_KEY[p.Kind])}</Badge>
                                {p.Kind === 'election' ? ` ${t('votes.ballot.seats', { n: Number(p.Seats) })}` : ''}</div>
                            {p.Text ? <div style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{p.Text}</div> : null}
                            {p.Options.length ? <ul>{[...p.Options].sort((x, y) => x.Seq - y.Seq).map((o) => <li key={o.OptionID}>{o.Label}</li>)}</ul> : null}
                        </div>
                    ))}

                    <h3>{t('votes.ballot.files')}</h3>
                    {(data.files ?? []).length === 0 ? <EmptyState>{t('votes.ballot.noFiles')}</EmptyState> : (
                        <table className="table" data-testid="vote-files">
                            <thead><tr><th>{t('votes.ballot.file')}</th><th>{t('votes.ballot.fingerprint')}</th><th /></tr></thead>
                            <tbody>
                                {(data.files ?? []).map((f) => (
                                    <tr key={f.FileID}>
                                        <td>{f.FileName}<div className="table__muted">{sizeWords(Number(f.SizeBytes))}</div></td>
                                        <td><code>{f.Sha256}</code></td>
                                        <td><button type="button" className="btn btn--ghost" data-testid={`vote-file-open-${String(f.FileID)}`}
                                            onClick={() => { void files.openFile(v.VoteID, f.FileID).then((ok) => { if (!ok) setFileNote({ kind: 'error', text: t('votes.ballot.fileFailed') }); }); }}>{t('votes.ballot.open')}</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {writable && phase === 'called' && (data.files ?? []).length < VOTE_LIMITS.filesMax ? (
                        <div className="actionrow">
                            <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,image/heic" data-testid="vote-files-pick"
                                onChange={(e) => setPicked(Array.from(e.target.files ?? []))} />
                            <button type="button" className="btn" disabled={!picked.length} data-testid="vote-files-add" onClick={() => { void upload(); }}>{t('votes.ballot.addFiles')}</button>
                        </div>
                    ) : null}
                    {writable && phase === 'called' ? <div className="panel__hint">{t('votes.ballot.filesHint')}</div> : null}
                    {fileNote ? <Notice kind={fileNote.kind}>{fileNote.text}</Notice> : null}

                    {writable && phase === 'open' ? (
                        <div className="actionrow">
                            <ActionButton label={t('votes.ballot.remind')} look="ghost" testid="vote-remind"
                                confirm={{ title: t('votes.ballot.remindTitle'), body: t('votes.ballot.remindBody', { hours: VOTE_LIMITS.remindGapHours }) }}
                                run={async () => svc.remind(v.VoteID)} onDone={() => { void load(); }} />
                        </div>
                    ) : null}

                    {phase === 'finished' && data.result ? (
                        <div className="formstack" data-testid="vote-result">
                            <h3>{t('votes.ballot.result')}</h3>
                            {data.result.Head.map((l, i) => <div key={`h${String(i)}`}><strong>{l}</strong></div>)}
                            {data.result.Lines.map((ls, i) => (
                                <div key={`p${String(i)}`} className="panel__hint">{ls.map((l, k) => <div key={k}>{l}</div>)}</div>
                            ))}
                        </div>
                    ) : null}
                    {phase === 'finished' && (data.voters ?? []).length ? (
                        <details data-testid="vote-voters">
                            <summary>{t('votes.ballot.voters', { n: (data.voters ?? []).length })}</summary>
                            <table className="table">
                                <thead><tr><th>{t('votes.col.member')}</th><th>{t('votes.ballot.castBy')}</th><th>{t('votes.col.when')}</th></tr></thead>
                                <tbody>
                                    {(data.voters ?? []).map((x) => (
                                        <tr key={x.MemberID}><td>{`${x.Name} ${x.Surname}`}<div className="table__muted">{String(x.MemberNo)}</div></td>
                                            <td>{x.CastAs === 'guardian' ? t('votes.ballot.byGuardian', { name: x.CastByName }) : x.CastByName}</td><td>{when(x.CastAt)}</td></tr>
                                    ))}
                                </tbody>
                            </table>
                            {Number(v.Secret) === 1 ? <div className="panel__hint">{t('votes.ballot.votersSecret')}</div> : null}
                        </details>
                    ) : null}
                    {phase === 'finished' && (data.named ?? []).length ? (
                        <details data-testid="vote-named">
                            <summary>{t('votes.ballot.named')}</summary>
                            <table className="table">
                                <thead><tr><th>{t('votes.col.member')}</th><th>{t('votes.ballot.proposal')}</th><th>{t('votes.ballot.answer')}</th></tr></thead>
                                <tbody>
                                    {(data.named ?? []).map((x) => (
                                        <tr key={`${String(x.MemberID)}-${String(x.ProposalID)}`}><td>{`${x.Name} ${x.Surname}`}</td>
                                            <td>{`${String(byID.get(x.ProposalID)?.Seq ?? '')}. ${byID.get(x.ProposalID)?.Title ?? ''}`}</td><td>{answerWords(t, byID.get(x.ProposalID), x)}</td></tr>
                                    ))}
                                </tbody>
                            </table>
                        </details>
                    ) : null}

                    {phase === 'finished' || phase === 'cancelled' ? (
                        <div className="actionrow">
                            <button type="button" className="btn btn--ghost" disabled={checking} data-testid="vote-chain-check" onClick={() => { void checkChain(); }}>{t('votes.ballot.checkChain')}</button>
                            {writable && phase === 'finished' && !b.DecisionID ? (
                                <ActionButton label={t('votes.ballot.enterDecision')} look="btn" testid="vote-decision"
                                    confirm={{ title: t('votes.ballot.decisionTitle'), body: Number(v.Binding) === 1 ? t('votes.ballot.decisionBody') : t('votes.ballot.decisionConsultation') }}
                                    run={async () => svc.decision(v.VoteID)} onDone={() => { void load(); }} />
                            ) : null}
                        </div>
                    ) : null}
                    {chainError ? <Notice kind="error">{chainError}</Notice> : null}
                    {chain ? (
                        <div data-testid="vote-chain">
                            <Notice kind={Number(chain.Ok) === 1 ? 'success' : 'error'}>
                                {Number(chain.Ok) === 1 ? t('votes.ballot.chainOk', { n: Number(chain.Events) }) : t('votes.ballot.chainBad', { n: chain.Findings.length })}
                            </Notice>
                            {chain.Findings.length ? (
                                <ul data-testid="vote-chain-findings">{chain.Findings.map((f, i) => <li key={i}>{`#${String(f.Seq)} · ${f.Text}`}</li>)}</ul>
                            ) : null}
                            <div className="panel__hint">{t('votes.ballot.chainLast')} <code>{chain.LastHash}</code></div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            <Panel title={t('votes.roll')} count={rollOn.length} hint={t('votes.rollHint', { day: formatDay(v.RollDate) })}>
                {rollOn.length === 0 ? <EmptyState>{t('votes.rollEmpty')}</EmptyState> : (
                    <table className="table" data-testid="vote-roll">
                        <thead><tr><th>{t('votes.col.member')}</th><th>{t('votes.col.category')}</th><th>{t('votes.col.right')}</th><th /></tr></thead>
                        <tbody>{rollOn.map(rollRow)}</tbody>
                    </table>
                )}
            </Panel>

            <Panel title={t('votes.objections')} count={data.objections.length} hint={t('votes.objectionsHint')}>
                {data.objections.length === 0 ? <EmptyState>{t('votes.noObjections')}</EmptyState> : data.objections.map(objectionRow)}
            </Panel>

            <Panel title={t('votes.changes')} count={data.changes.length} hint={t('votes.changesHint')}>
                {data.changes.length === 0 ? <EmptyState>{t('votes.noChanges')}</EmptyState> : (
                    <table className="table" data-testid="vote-changes">
                        <thead><tr><th>{t('votes.col.when')}</th><th>{t('votes.col.member')}</th><th>{t('votes.col.change')}</th><th>{t('votes.col.by')}</th></tr></thead>
                        <tbody>
                            {data.changes.map((c) => (
                                <tr key={c.ChangeID}>
                                    <td>{when(c.At)}</td>
                                    <td>{`${c.Name ?? ''} ${c.Surname ?? ''}`.trim()}</td>
                                    <td>{Number(c.ToEligible) === 1 ? t('votes.changeYes') : t('votes.changeNo', { reason: t(reasonKey(c.ToReason)) })}
                                        <div className="table__muted">{c.Note}{c.ObjectionID ? ` · ${t('votes.fromObjection')}` : ''}</div></td>
                                    <td>{c.ByName ?? '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>

            {writable && called ? (
                <Panel title={t('votes.cancel.title')} hint={phase === 'open' ? t('votes.cancel.hintOpen') : t('votes.cancel.hint')}>
                    <div className="actionrow">
                        <ActionButton label={t('votes.cancel.button')} look="btn" tone="danger" testid="vote-cancel"
                            confirm={{
                                title: t('votes.cancel.confirmTitle', { label: voteLabel(v.No, v.Year) }),
                                body: <div className="formstack"><div>{t('votes.cancel.body')}</div>
                                    <textarea className="input" rows={3} maxLength={VOTE_LIMITS.noteMax} value={cancelReason} aria-label={t('votes.cancel.reason')}
                                        data-testid="vote-cancel-reason" onChange={(e) => setCancelReason(e.target.value)} /></div>,
                            }}
                            confirmBlocked={cancelReason.trim().length < VOTE_LIMITS.noteMin ? t('votes.noteShort', { n: VOTE_LIMITS.noteMin }) : null}
                            run={async () => svc.cancel(v.VoteID, cancelReason.trim())}
                            onDone={() => { setCancelReason(''); void load(); }} />
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
