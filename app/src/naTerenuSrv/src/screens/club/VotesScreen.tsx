import React, { useCallback, useEffect, useState } from 'react';
import i18n from 'i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    VOTE_LIMITS, VOTE_PROPOSAL_KINDS, VOTE_TYPES, useVotesService, type ClubVoteRow, type ClubVotesAnswer, type VotePreviewAnswer, type VoteTypeCode,
} from '@library/services/votesService';
import {
    CALL_LIMITS, type VoteCallKind, type VoteProposalDraft, callTimesProblem, emptyProposal, optionLines, proposalsBody, proposalsProblem,
} from '@library/utils/voteCall';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { fromLocalInput } from './glasUi';
import { formatDay } from './membersUi';
import {
    BODY_KEY, KIND_KEY, MAJORITY_KEY, PHASE_KEY, PHASE_TONE, PROBLEM_KEY, QUORUM_KEY, SESSION_STATUS_KEY, TIMES_KEY, TYPE_KEY, VoteNoticeBox, VotesNav,
    articleWords, reasonKey, voteLabel, when,
} from './votesUi';

/**
 * GLASANJA (/club/votes; PLAN §4.25 steps 4-5; task 80): the club's votes, newest first -- the number of the year, the title, the kind
 * and its body, BINDING OR A CONSULTATION ONLY, when it opens, the roll's size and who may vote (frozen at the call; now, after the
 * corrections), the open objections. **Raspiši glasanje** (the president or the secretary, once the statute's rules are confirmed): a
 * title, the kind (its body, majority and secret ballot come from the statute), when it opens; **Pregled** shows the rules and THE ROLL
 * AS IT WOULD FREEZE with every exclusion's reason, writing nothing; **Raspiši** calls it: the next number of the year, the rules copied,
 * THE ROLL FROZEN with its day, the alerts to the members and their parents. Every screen and paper starts with the API's notice.
 * TASK 81 (PLAN §4.26 step 1): the call also has ITS END and ITS PROPOSALS (za / protiv / suzdržan, one of several, an election of N),
 * the start at least the statute's notice period ahead (Pregled says the earliest), the small-group warning of a secret vote; the
 * files are added on the vote's page before it opens. The checks are `@library/utils/voteCall` (the API's twins). TASK 82 (PLAN §4.27):
 * the list also holds the club's SESSIONS (a session of a body in the room, online where the statute allows), each opening its desk;
 * **Sazovi sjednicu** calls a new one.
 */
const phaseOf = (v: ClubVoteRow): string => v.Phase ?? (v.Status === 'cancelled' ? 'cancelled' : 'roll');
const isSession = (v: ClubVoteRow): boolean => v.Mode === 'session';
/** Task 82: a session's state in the list (called, opened, ended, postponed, cancelled). */
const sessionState = (v: ClubVoteRow): 'called' | 'opened' | 'ended' | 'postponed' | 'cancelled' => {
    const st = String(v.Status);
    if (st === 'cancelled' || st === 'postponed') return st;
    return v.FinishedAt ? 'ended' : v.OpenedAt ? 'opened' : 'called';
};
const SESSION_TONE: Record<string, 'neutral' | 'primary' | 'success' | 'danger'> = { called: 'neutral', opened: 'primary', ended: 'success', postponed: 'danger', cancelled: 'danger' };
export const VotesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVotesService();
    const navigate = useNavigate();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<ClubVotesAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [title, setTitle] = useState('');
    const [type, setType] = useState<VoteTypeCode>('annual_report');
    const [startsAt, setStartsAt] = useState('');
    const [endsAt, setEndsAt] = useState('');
    const [proposals, setProposals] = useState<VoteProposalDraft[]>([emptyProposal()]);
    const [preview, setPreview] = useState<VotePreviewAnswer | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.list(clubID, lang);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, lang]);
    useEffect(() => { void load(); }, [load]);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const canEnter = !readOnly && Number(data?.access.CanEnter) === 1;
    const hasStatute = Number(data?.access.HasStatute) === 1;
    const rows = data?.votes ?? [];

    const look = async () => {
        setBusy(true);
        const r = await svc.preview(clubID, type, lang);
        setBusy(false);
        if (r.success && r.data) { setPreview(r.data); setError(null); } else { setPreview(null); setError(r.error ?? t('common.error')); }
    };
    const iso = fromLocalInput(startsAt);
    const endIso = fromLocalInput(endsAt);
    const noticeDays = Number(preview?.preview.NoticeDays ?? 0);
    const callWhy = (): string | null => {
        if (title.trim().length < VOTE_LIMITS.titleMin) return t('votes.call.titleShort', { n: VOTE_LIMITS.titleMin });
        const times = callTimesProblem(iso ? new Date(iso) : null, endIso ? new Date(endIso) : null, noticeDays);
        if (times === 'startMissing') return t('votes.call.startsMissing');
        if (times === 'endMissing') return t('votes.call.endMissing');
        if (!preview || preview.preview.TypeCode !== type) return t('votes.call.previewFirst');
        if (times) return t(TIMES_KEY[times], { days: noticeDays, max: CALL_LIMITS.startMaxDays, endMax: CALL_LIMITS.endMaxDays });
        const p = proposalsProblem(proposals);
        if (p) return t(PROBLEM_KEY[p.key] ?? PROBLEM_KEY.none, p.vars);
        return null;
    };
    const setProposal = (i: number, patch: Partial<VoteProposalDraft>) => setProposals((ps) => ps.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    const proposalForm = (p: VoteProposalDraft, i: number) => (
        <fieldset key={i} className="formstack" data-testid={`votes-call-proposal-${String(i)}`} style={{ border: '1px solid var(--border, #ddd)', borderRadius: 8, padding: 12 }}>
            <legend>{t('votes.call.proposalNo', { n: i + 1 })}</legend>
            <div className="formgrid">
                <Field label={t('votes.call.proposalKind')} htmlFor={`vote-p${String(i)}-kind`}>
                    <select id={`vote-p${String(i)}-kind`} className="input input--select" value={p.Kind} data-testid={`votes-call-proposal-${String(i)}-kind`}
                        onChange={(e) => setProposal(i, { Kind: e.target.value as VoteCallKind })}>
                        {VOTE_PROPOSAL_KINDS.map((k) => <option key={k} value={k}>{t(KIND_KEY[k])}</option>)}
                    </select>
                </Field>
                <Field label={t('votes.call.proposalTitle')} htmlFor={`vote-p${String(i)}-title`}>
                    <input id={`vote-p${String(i)}-title`} className="input" maxLength={CALL_LIMITS.titleMax} value={p.Title} data-testid={`votes-call-proposal-${String(i)}-title`}
                        onChange={(e) => setProposal(i, { Title: e.target.value })} />
                </Field>
                {p.Kind === 'election' ? (
                    <Field label={t('votes.call.seats')} htmlFor={`vote-p${String(i)}-seats`}>
                        <input id={`vote-p${String(i)}-seats`} className="input" type="number" min={1} max={CALL_LIMITS.optionsMax} value={String(p.Seats)} data-testid={`votes-call-proposal-${String(i)}-seats`}
                            onChange={(e) => setProposal(i, { Seats: Math.trunc(Number(e.target.value) || 0) })} />
                    </Field>
                ) : null}
            </div>
            <Field label={t('votes.call.proposalText')} htmlFor={`vote-p${String(i)}-text`}>
                <textarea id={`vote-p${String(i)}-text`} className="input" rows={4} maxLength={CALL_LIMITS.textMax} value={p.Text} data-testid={`votes-call-proposal-${String(i)}-text`}
                    onChange={(e) => setProposal(i, { Text: e.target.value })} />
            </Field>
            {p.Kind !== 'yes_no' ? (
                <Field label={t(p.Kind === 'election' ? 'votes.call.candidates' : 'votes.call.options', { n: optionLines(p.Options).length })} htmlFor={`vote-p${String(i)}-options`}>
                    <textarea id={`vote-p${String(i)}-options`} className="input" rows={4} value={p.Options} data-testid={`votes-call-proposal-${String(i)}-options`}
                        placeholder={t('votes.call.optionsPh')} onChange={(e) => setProposal(i, { Options: e.target.value })} />
                </Field>
            ) : <div className="panel__hint">{t('votes.call.yesNoHint')}</div>}
            {proposals.length > 1 ? (
                <div className="actionrow">
                    <button type="button" className="btn btn--ghost" data-testid={`votes-call-proposal-${String(i)}-remove`}
                        onClick={() => setProposals((ps) => ps.filter((_, k) => k !== i))}>{t('votes.call.proposalRemove')}</button>
                </div>
            ) : null}
        </fieldset>
    );

    return (
        <div className="page" data-testid="votes-screen">
            <VotesNav />
            <Notice kind="info">{t('votes.lead')}</Notice>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && !hasStatute ? (
                <Notice kind="warning">{t('votes.noStatute')} <Link to="/club/votes/statute" data-testid="votes-to-statute">{t('votes.nav.statute')}</Link></Notice>
            ) : null}

            {data ? (
                <Panel title={t('votes.list')} count={rows.length} hint={t('votes.listHint')}>
                    {rows.length === 0 ? <EmptyState>{t('votes.none')}</EmptyState> : (
                        <table className="table" data-testid="votes-table">
                            <thead><tr>
                                <th>{t('votes.col.no')}</th><th>{t('votes.col.title')}</th><th>{t('votes.col.kind')}</th><th>{t('votes.col.starts')}</th>
                                <th>{t('votes.col.ends')}</th><th>{t('votes.col.roll')}</th><th>{t('votes.col.objections')}</th><th>{t('votes.col.status')}</th>
                            </tr></thead>
                            <tbody>
                                {rows.map((v) => (
                                    <tr key={v.VoteID} data-testid={`votes-row-${String(v.VoteID)}`}>
                                        <td><Link to={isSession(v) ? `/club/votes/sessions/${String(v.VoteID)}` : `/club/votes/${String(v.VoteID)}`} data-testid={`votes-open-${String(v.VoteID)}`}><strong>{voteLabel(v.No, v.Year)}</strong></Link></td>
                                        <td>{v.Title}</td>
                                        {isSession(v) ? (
                                            <td>{t('votes.session.kind')}<div className="table__muted">{t(BODY_KEY[v.Body])}</div></td>
                                        ) : (
                                            <td>{t(TYPE_KEY[v.TypeCode])}<div className="table__muted">{t(BODY_KEY[v.Body])}</div>
                                                {Number(v.Binding) === 1 ? <Badge tone="success">{t('votes.binding')}</Badge> : <Badge tone="warning">{t('votes.consultation')}</Badge>}</td>
                                        )}
                                        <td>{when(v.StartsAt)}<div className="table__muted">{t('votes.rollFrozen', { day: formatDay(v.RollDate) })}</div></td>
                                        <td>{when(v.EndsAt)}</td>
                                        <td>{t('votes.rollCount', { eligible: Number(v.EligibleNow), size: Number(v.RollSize) })}
                                            {Number(v.EligibleNow) !== Number(v.RollEligible) ? <div className="table__muted">{t('votes.atCall', { n: Number(v.RollEligible) })}</div> : null}</td>
                                        <td>{Number(v.OpenObjections) > 0 ? <Badge tone="warning">{String(v.OpenObjections)}</Badge> : '—'}</td>
                                        <td>{isSession(v)
                                            ? <Badge tone={SESSION_TONE[sessionState(v)]}>{t(SESSION_STATUS_KEY[sessionState(v)])}</Badge>
                                            : <Badge tone={PHASE_TONE[phaseOf(v)] ?? 'neutral'}>{t(PHASE_KEY[phaseOf(v)] ?? PHASE_KEY.roll)}</Badge>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Panel>
            ) : null}

            {data && canEnter && hasStatute ? (
                <div className="actionrow">
                    <Link className="btn" to="/club/votes/sessions/new" data-testid="votes-session-new">{t('votes.session.new.title')}</Link>
                </div>
            ) : null}

            {data && canEnter && hasStatute ? (
                <Panel title={t('votes.call.title')} hint={t('votes.call.hint')}>
                    <div className="formstack" data-testid="votes-call">
                        <div className="formgrid">
                            <Field label={t('votes.call.voteTitle')} htmlFor="vote-title">
                                <input id="vote-title" className="input" maxLength={VOTE_LIMITS.titleMax} value={title} data-testid="votes-call-title" onChange={(e) => setTitle(e.target.value)} />
                            </Field>
                            <Field label={t('votes.call.kind')} htmlFor="vote-kind">
                                <select id="vote-kind" className="input input--select" value={type} data-testid="votes-call-kind" onChange={(e) => { setType(e.target.value as VoteTypeCode); setPreview(null); }}>
                                    {VOTE_TYPES.map((k) => <option key={k} value={k}>{t(TYPE_KEY[k])}</option>)}
                                </select>
                            </Field>
                            <Field label={t('votes.call.starts')} htmlFor="vote-starts">
                                <input id="vote-starts" className="input" type="datetime-local" value={startsAt} data-testid="votes-call-starts" onChange={(e) => setStartsAt(e.target.value)} />
                            </Field>
                            <Field label={t('votes.call.ends')} htmlFor="vote-ends">
                                <input id="vote-ends" className="input" type="datetime-local" value={endsAt} data-testid="votes-call-ends" onChange={(e) => setEndsAt(e.target.value)} />
                            </Field>
                        </div>
                        <h3>{t('votes.call.proposals')}</h3>
                        <div className="panel__hint">{t('votes.call.proposalsHint')}</div>
                        {proposals.map(proposalForm)}
                        {proposals.length < CALL_LIMITS.proposalsMax ? (
                            <div className="actionrow">
                                <button type="button" className="btn btn--ghost" data-testid="votes-call-proposal-add"
                                    onClick={() => setProposals((ps) => [...ps, emptyProposal()])}>{t('votes.call.proposalAdd')}</button>
                            </div>
                        ) : null}
                        <div className="actionrow">
                            <button type="button" className="btn btn--ghost" disabled={busy} data-testid="votes-call-preview" onClick={() => { void look(); }}>{t('votes.call.preview')}</button>
                        </div>
                        {preview ? (
                            <div className="formstack" data-testid="votes-preview">
                                <VoteNoticeBox binding={preview.preview.Binding} text={preview.preview.Notice} testid="votes-preview-notice" />
                                <div className="kv">
                                    <KV label={t('votes.f.body')}>{t(BODY_KEY[preview.preview.Body])}</KV>
                                    <KV label={t('votes.f.majority')}>{t(MAJORITY_KEY[preview.preview.Majority])} {articleWords(preview.preview.TypeArticle, lang) || t('votes.proposal')}</KV>
                                    <KV label={t('votes.f.quorum')}>{t(QUORUM_KEY[preview.preview.Quorum])} {articleWords(preview.preview.QuorumArticle, lang)}</KV>
                                    <KV label={t('votes.f.secret')}>{Number(preview.preview.Secret) === 1 ? t('common.yes') : t('common.no')}</KV>
                                    <KV label={t('votes.f.rollDate')}>{formatDay(preview.preview.RollDate)}</KV>
                                    <KV label={t('votes.f.roll')}>{t('votes.rollCount', { eligible: Number(preview.preview.Eligible), size: Number(preview.preview.RollSize) })}</KV>
                                    <KV label={t('votes.f.notice')}>{noticeDays > 0
                                        ? `${t('votes.statute.noticeDays', { n: noticeDays })} ${articleWords(preview.preview.NoticeArticle, lang)}` : t('votes.statute.noNotice')}</KV>
                                    {preview.preview.EarliestStart ? <KV label={t('votes.f.earliest')}>{when(preview.preview.EarliestStart)}</KV> : null}
                                </div>
                                {Number(preview.preview.SmallGroup ?? 0) === 1 ? (
                                    <Notice kind="warning"><span data-testid="votes-preview-small">{t('votes.smallGroup', { n: VOTE_LIMITS.minSecret })}</span></Notice>
                                ) : null}
                                {Number(preview.preview.SendCode) !== 0 ? <Notice kind="warning">{t('votes.call.noSend')}</Notice> : null}
                                {preview.reasons.length ? (
                                    <ul data-testid="votes-preview-reasons">
                                        {preview.reasons.map((x) => <li key={x.Reason || 'yes'}>{`${t(reasonKey(x.Reason))}: ${String(x.People)}`}</li>)}
                                    </ul>
                                ) : null}
                                <details>
                                    <summary>{t('votes.call.rollShow', { n: preview.roll.length })}</summary>
                                    <table className="table" data-testid="votes-preview-roll">
                                        <thead><tr><th>{t('votes.col.member')}</th><th>{t('votes.col.right')}</th></tr></thead>
                                        <tbody>
                                            {preview.roll.map((m) => (
                                                <tr key={m.MemberID}>
                                                    <td>{`${m.Name} ${m.Surname}`}<div className="table__muted">{String(m.MemberNo)}</div></td>
                                                    <td>{Number(m.Eligible) === 1 ? <Badge tone="success">{t('votes.yes')}</Badge> : <Badge tone="neutral">{t('votes.no')}</Badge>}
                                                        {Number(m.Eligible) !== 1 ? <div className="table__muted">{t(reasonKey(m.Reason))}</div> : null}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </details>
                            </div>
                        ) : null}
                        <div className="actionrow">
                            <ActionButton label={t('votes.call.call')} testid="votes-call-go"
                                confirm={{
                                    title: t('votes.call.confirmTitle', { title: title.trim() }),
                                    body: preview ? (
                                        <div className="formstack">
                                            <strong>{preview.preview.Notice}</strong>
                                            <div>{t('votes.call.confirmBody', { size: Number(preview.preview.RollSize), eligible: Number(preview.preview.Eligible) })}</div>
                                            <div>{t('votes.call.confirmTimes', { from: when(iso), to: when(endIso), n: proposals.length })}</div>
                                            <div>{t('votes.call.confirmLock')}</div>
                                        </div>
                                    ) : '',
                                }}
                                confirmBlocked={callWhy()}
                                run={async () => {
                                    const r = await svc.create(clubID, { Title: title.trim(), TypeCode: type, StartsAt: iso, EndsAt: endIso, Proposals: proposalsBody(proposals) });
                                    if (r.success && r.data) navigate(`/club/votes/${String(r.data.vote.VoteID)}`);
                                    return r;
                                }} />
                        </div>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
