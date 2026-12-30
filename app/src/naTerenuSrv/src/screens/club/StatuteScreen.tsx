import React, { useCallback, useEffect, useMemo, useState } from 'react';
import i18n from 'i18next';
import { useTranslation } from 'react-i18next';
import { useMembersService, type MemberRow } from '@library/services/membersService';
import {
    VOTE_BODIES, VOTE_CATEGORIES, VOTE_FEE_RULES, VOTE_LIMITS, VOTE_MAJORITIES, VOTE_QUORUMS, VOTE_TYPES, useVotesService, type StatuteAnswer,
    type StatuteBodyRow, type StatuteDraftInput, type StatuteTypeRow, type StatuteVersion, type VoteBody, type VoteCategory, type VoteFeeRule,
    type VoteMajority, type VoteQuorum, TIE_RULES, WAIT_QUORUMS, type TieRule, type WaitQuorum,
} from '@library/services/votesService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { formatDay } from './membersUi';
import { BODY_KEY, CATEGORY_KEY, FEE_KEY, MAJORITY_KEY, QUORUM_KEY, STATUTE_STATUS_KEY, TIE_KEY, TYPE_KEY, VotesNav, WAIT_KEY, articleWords, when } from './votesUi';

/**
 * Glasanja › STATUT (/club/votes/statute; PLAN §4.25 steps 1-3; task 80): THE CLUB'S RULES FROM ITS STATUTE, each with the article's
 * number. THE PRESIDENT TYPES them (which bodies exist and their quorum, whether each may vote electronically, who votes, the fee
 * condition, minors 14+, a parent's vote, proxies, secret ballots, and per kind of decision its body, majority and secret ballot);
 * ANOTHER BOARD MEMBER CONFIRMS them or sends them back with a note (the API: 118223 for the one who typed). The defaults are
 * PROPOSALS WITH THEIR SOURCE, not law: a kind saved with no article says "prijedlog aplikacije" everywhere. Without a statute clause
 * for a body's electronic voting, every vote of that body is ONLY A CONSULTATION. Below: who sits on the board and the supervisory
 * board (the president or the secretary), and the versions. The API decides who may do what (VoteBoardAccess).
 */
type Draft = StatuteDraftInput;

/** Task 82: a body's session rules, filled where an older version had none. */
const sessionRules = (b: StatuteBodyRow): StatuteBodyRow => ({
    ...b, Remote: Number(b.Remote ?? 0), RemoteArticle: b.RemoteArticle ?? '', TieRule: b.TieRule ?? 'not_adopted', TieArticle: b.TieArticle ?? '',
    WaitMinutes: Number(b.WaitMinutes ?? 0), WaitQuorum: b.WaitQuorum ?? 'none', WaitArticle: b.WaitArticle ?? '',
});
const fromVersion = (s: StatuteVersion): Draft => ({
    AdoptedOn: s.AdoptedOn, Reference: s.Reference ?? '', VoterCategories: [...s.VoterCategories], VotersArticle: s.VotersArticle ?? '',
    FeeRule: s.FeeRule, FeeArticle: s.FeeArticle ?? '', MinorsVote: Number(s.MinorsVote), MinorsArticle: s.MinorsArticle ?? '',
    ParentVotes: Number(s.ParentVotes), ParentVotesArticle: s.ParentVotesArticle ?? '', ProxiesAllowed: Number(s.ProxiesAllowed),
    ProxyLimit: Number(s.ProxyLimit ?? 0), ProxiesArticle: s.ProxiesArticle ?? '', SecretAllowed: Number(s.SecretAllowed), SecretArticle: s.SecretArticle ?? '',
    Bodies: s.Bodies.map((b) => sessionRules({ ...b, EVote: Number(b.EVote), NoticeDays: Number(b.NoticeDays ?? 0), NoticeArticle: b.NoticeArticle ?? '' })), Types: s.Types.map(({ Source: _s, ...x }) => ({ ...x, Secret: Number(x.Secret) })),
});
const fromDefaults = (d: StatuteAnswer['defaults']): Draft => ({
    AdoptedOn: null, Reference: '', VoterCategories: ['active'], VotersArticle: '', FeeRule: 'none', FeeArticle: '', MinorsVote: 0, MinorsArticle: '',
    ParentVotes: 0, ParentVotesArticle: '', ProxiesAllowed: 0, ProxyLimit: 0, ProxiesArticle: '', SecretAllowed: 1, SecretArticle: '',
    Bodies: d.Bodies.map((b) => sessionRules({ ...b, NoticeDays: Number(b.NoticeDays ?? 0), NoticeArticle: b.NoticeArticle ?? '' })), Types: d.Types.map(({ Source: _s, ...x }) => ({ ...x })),
});
const art = (v: string | undefined) => (v ?? '').slice(0, VOTE_LIMITS.articleMax);

export const StatuteScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVotesService();
    const members = useMembersService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';

    const [data, setData] = useState<StatuteAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [returnNote, setReturnNote] = useState('');
    const [roster, setRoster] = useState<MemberRow[]>([]);
    const [bodyPick, setBodyPick] = useState<{ board: number[]; supervisory: number[] }>({ board: [], supervisory: [] });
    const [q, setQ] = useState('');

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.statute(clubID, lang);
        setLoading(false);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            const base = r.data.draft ?? r.data.current;
            setDraft(base ? fromVersion(base) : fromDefaults(r.data.defaults));
            setBodyPick({
                board: r.data.bodyMembers.filter((b) => b.Body === 'board').map((b) => b.MemberID),
                supervisory: r.data.bodyMembers.filter((b) => b.Body === 'supervisory').map((b) => b.MemberID),
            });
        } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, lang]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        if (!clubID) return;
        void members.list(clubID, {}).then((r) => { if (r.success && r.data) setRoster(r.data.members); });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);

    const sourceOf = useMemo(() => new Map((data?.defaults.Types ?? []).map((x) => [x.TypeCode, x.Source ?? ''])), [data]);
    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const a = data?.access;
    const canType = !readOnly && Number(a?.CanType) === 1;
    const canEnter = !readOnly && Number(a?.CanEnter) === 1;
    const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
    const bodyOf = (b: VoteBody): StatuteBodyRow | undefined => draft?.Bodies.find((x) => x.Body === b);
    const setBody = (b: VoteBody, patch: Partial<StatuteBodyRow>) => set({ Bodies: (draft?.Bodies ?? []).map((x) => (x.Body === b ? { ...x, ...patch } : x)) });
    const toggleBody = (b: VoteBody, on: boolean) => {
        if (!draft) return;
        const rest = draft.Bodies.filter((x) => x.Body !== b);
        set({
            Bodies: on ? [...rest, { Body: b, Article: '', Quorum: 'half', QuorumArticle: '', EVote: 0, EVoteArticle: '', NoticeDays: 0, NoticeArticle: '', Remote: 0, RemoteArticle: '', TieRule: 'not_adopted', TieArticle: '', WaitMinutes: 0, WaitQuorum: 'none', WaitArticle: '' }] : rest,
            // A kind of a body that goes falls back to the assembly (the API refuses a kind of a body the statute lacks: 42255).
            Types: on ? draft.Types : draft.Types.map((x) => (x.Body === b ? { ...x, Body: 'assembly' } : x)),
        });
    };
    const setType = (code: string, patch: Partial<Omit<StatuteTypeRow, 'Source'>>) => set({ Types: (draft?.Types ?? []).map((x) => (x.TypeCode === code ? { ...x, ...patch } : x)) });
    const toggleCat = (c: VoteCategory, on: boolean) => set({ VoterCategories: on ? [...new Set([...(draft?.VoterCategories ?? []), c])] : (draft?.VoterCategories ?? []).filter((x) => x !== c) });

    /** The confirmed or the draft rules as they read. */
    const RulesView: React.FC<{ s: StatuteVersion; testid: string }> = ({ s, testid }) => (
        <div className="formstack" data-testid={testid}>
            <div className="kv">
                <KV label={t('votes.statute.version')}>{String(s.Version)}{s.Reference ? ` · ${s.Reference}` : ''}{s.AdoptedOn ? ` · ${formatDay(s.AdoptedOn)}` : ''}</KV>
                <KV label={t('votes.statute.voters')}>{s.VoterCategories.map((c) => t(CATEGORY_KEY[c])).join(', ')} {articleWords(s.VotersArticle, lang)}</KV>
                <KV label={t('votes.statute.fee')}>{t(FEE_KEY[s.FeeRule])} {articleWords(s.FeeArticle, lang)}</KV>
                <KV label={t('votes.statute.minors')}>{Number(s.MinorsVote) === 1 ? t('votes.statute.minorsYes') : t('votes.statute.minorsNo')} {articleWords(s.MinorsArticle, lang)}</KV>
                <KV label={t('votes.statute.parent')}>{Number(s.ParentVotes) === 1 ? t('common.yes') : t('common.no')} {articleWords(s.ParentVotesArticle, lang)}</KV>
                <KV label={t('votes.statute.proxies')}>{Number(s.ProxiesAllowed) === 1 ? t('votes.statute.proxyLimit', { n: Number(s.ProxyLimit) }) : t('common.no')} {articleWords(s.ProxiesArticle, lang)}</KV>
                <KV label={t('votes.statute.secret')}>{Number(s.SecretAllowed) === 1 ? t('common.yes') : t('common.no')} {articleWords(s.SecretArticle, lang)}</KV>
                <KV label={t('votes.statute.typed')}>{`${s.TypedByName} · ${when(s.TypedAt)}`}</KV>
                {s.ConfirmedByName ? <KV label={t('votes.statute.confirmed')}>{`${s.ConfirmedByName} · ${when(s.ConfirmedAt)}`}</KV> : null}
            </div>
            <table className="table">
                <thead><tr><th>{t('votes.statute.body')}</th><th>{t('votes.statute.article')}</th><th>{t('votes.statute.quorum')}</th><th>{t('votes.statute.evote')}</th><th>{t('votes.statute.notice')}</th></tr></thead>
                <tbody>
                    {s.Bodies.map((b) => (
                        <tr key={b.Body}>
                            <td>{t(BODY_KEY[b.Body])}</td><td>{articleWords(b.Article, lang)}</td>
                            <td>{t(QUORUM_KEY[b.Quorum])} {articleWords(b.QuorumArticle, lang)}</td>
                            <td>{Number(b.EVote) === 1 ? <Badge tone="success">{`${t('votes.binding')} ${articleWords(b.EVoteArticle, lang)}`}</Badge> : <Badge tone="warning">{t('votes.consultation')}</Badge>}</td>
                            <td>{Number(b.NoticeDays ?? 0) > 0 ? `${t('votes.statute.noticeDays', { n: Number(b.NoticeDays) })} ${articleWords(b.NoticeArticle, lang)}` : t('votes.statute.noNotice')}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <table className="table" data-testid={`${testid}-sessions`}>
                <thead><tr><th>{t('votes.statute.body')}</th><th>{t('votes.session.rules.remote')}</th><th>{t('votes.session.rules.tie')}</th><th>{t('votes.session.rules.wait')}</th></tr></thead>
                <tbody>
                    {s.Bodies.map((b) => (
                        <tr key={b.Body}>
                            <td>{t(BODY_KEY[b.Body])}</td>
                            <td>{Number(b.Remote ?? 0) === 1 ? `${t('common.yes')} ${articleWords(b.RemoteArticle, lang)}` : t('common.no')}</td>
                            <td>{t(TIE_KEY[(b.TieRule ?? 'not_adopted') as TieRule])} {articleWords(b.TieArticle, lang)}</td>
                            <td>{Number(b.WaitMinutes ?? 0) > 0
                                ? `${t('votes.session.rules.waitText', { n: Number(b.WaitMinutes), quorum: t(WAIT_KEY[(b.WaitQuorum ?? 'none') as WaitQuorum]) })} ${articleWords(b.WaitArticle, lang)}`
                                : t('votes.session.rules.noWait')}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <table className="table">
                <thead><tr><th>{t('votes.statute.kind')}</th><th>{t('votes.statute.body')}</th><th>{t('votes.statute.majority')}</th><th>{t('votes.statute.secretCol')}</th><th>{t('votes.statute.article')}</th></tr></thead>
                <tbody>
                    {s.Types.map((x) => (
                        <tr key={x.TypeCode}>
                            <td>{t(TYPE_KEY[x.TypeCode])}</td><td>{t(BODY_KEY[x.Body])}</td><td>{t(MAJORITY_KEY[x.Majority])}</td>
                            <td>{Number(x.Secret) === 1 ? t('common.yes') : t('common.no')}</td>
                            <td>{articleWords(x.Article, lang) || <span className="table__muted">{t('votes.proposal')}</span>}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const filtered = roster.filter((m) => !q.trim() || `${m.Name} ${m.Surname} ${String(m.MemberNo)}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 60);
    const pickToggle = (body: 'board' | 'supervisory', id: number, on: boolean) =>
        setBodyPick((p) => ({ ...p, [body]: on ? [...new Set([...p[body], id])] : p[body].filter((x) => x !== id) }));

    return (
        <div className="page" data-testid="statute-screen">
            <VotesNav />
            <Notice kind="info">{t('votes.statute.lead')}</Notice>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}

            {data ? (
                <Panel title={t('votes.statute.current')} hint={t('votes.statute.currentHint')}>
                    {data.current ? <RulesView s={data.current} testid="statute-current" /> : <EmptyState>{t('votes.statute.noCurrent')}</EmptyState>}
                </Panel>
            ) : null}

            {data?.draft ? (
                <Panel title={t('votes.statute.draft')} hint={Number(data.draft.Mine) === 1 ? t('votes.statute.draftMine') : t('votes.statute.draftOther')}>
                    {data.draft.ReturnNote ? <Notice kind="warning">{t('votes.statute.returned', { name: data.draft.ReturnedByName ?? '', note: data.draft.ReturnNote })}</Notice> : null}
                    <RulesView s={data.draft} testid="statute-draft" />
                    {Number(a?.CanConfirm) === 1 && !readOnly ? (
                        <div className="actionrow">
                            <ActionButton label={t('votes.statute.confirm')} testid="statute-confirm"
                                confirm={{ title: t('votes.statute.confirmTitle'), body: t('votes.statute.confirmBody') }}
                                run={async () => {
                                    const r = await svc.statuteConfirm(Number(data.draft?.StatuteID));
                                    if (r.success) setNote(t('votes.statute.confirmedNote'));
                                    return r;
                                }}
                                onDone={() => { void load(); }} />
                            <ActionButton label={t('votes.statute.return')} look="ghost" testid="statute-return"
                                confirm={{
                                    title: t('votes.statute.returnTitle'),
                                    body: <textarea className="input" rows={3} maxLength={VOTE_LIMITS.noteMax} value={returnNote} aria-label={t('votes.statute.returnNote')}
                                        data-testid="statute-return-note" onChange={(e) => setReturnNote(e.target.value)} />,
                                }}
                                confirmBlocked={returnNote.trim().length < VOTE_LIMITS.noteMin ? t('votes.noteShort', { n: VOTE_LIMITS.noteMin }) : null}
                                run={async () => svc.statuteReturn(Number(data.draft?.StatuteID), returnNote.trim())}
                                onDone={() => { setReturnNote(''); void load(); }} />
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data && draft && canType ? (
                <Panel title={t('votes.statute.form')} hint={t('votes.statute.formHint')}>
                    <div className="formstack" data-testid="statute-form">
                        <div className="formgrid">
                            <Field label={t('votes.statute.adoptedOn')} htmlFor="st-adopted">
                                <input id="st-adopted" className="input" type="date" value={draft.AdoptedOn ?? ''} data-testid="statute-adopted" onChange={(e) => set({ AdoptedOn: e.target.value || null })} />
                            </Field>
                            <Field label={t('votes.statute.reference')} htmlFor="st-ref">
                                <input id="st-ref" className="input" maxLength={VOTE_LIMITS.referenceMax} value={draft.Reference ?? ''} data-testid="statute-reference" onChange={(e) => set({ Reference: e.target.value })} />
                            </Field>
                        </div>
                        <fieldset className="formstack">
                            <legend>{t('votes.statute.voters')}</legend>
                            <div className="chips">
                                {VOTE_CATEGORIES.map((c) => (
                                    <label key={c} className="chip">
                                        <input type="checkbox" checked={draft.VoterCategories.includes(c)} data-testid={`statute-cat-${c}`} onChange={(e) => toggleCat(c, e.target.checked)} /> {t(CATEGORY_KEY[c])}
                                    </label>
                                ))}
                            </div>
                            <input className="input" maxLength={VOTE_LIMITS.articleMax} value={draft.VotersArticle ?? ''} placeholder={t('votes.statute.articlePh')}
                                aria-label={t('votes.statute.votersArticle')} data-testid="statute-voters-article" onChange={(e) => set({ VotersArticle: art(e.target.value) })} />
                        </fieldset>
                        <div className="formgrid">
                            <Field label={t('votes.statute.fee')} htmlFor="st-fee">
                                <select id="st-fee" className="input input--select" value={draft.FeeRule} data-testid="statute-fee" onChange={(e) => set({ FeeRule: e.target.value as VoteFeeRule })}>
                                    {VOTE_FEE_RULES.map((f) => <option key={f} value={f}>{t(FEE_KEY[f])}</option>)}
                                </select>
                            </Field>
                            <Field label={t('votes.statute.article')} htmlFor="st-fee-art">
                                <input id="st-fee-art" className="input" value={draft.FeeArticle ?? ''} disabled={draft.FeeRule === 'none'} data-testid="statute-fee-article" onChange={(e) => set({ FeeArticle: art(e.target.value) })} />
                            </Field>
                        </div>
                        {([
                            ['MinorsVote', 'MinorsArticle', 'votes.statute.minorsAllowed', 'minors'],
                            ['ParentVotes', 'ParentVotesArticle', 'votes.statute.parentAllowed', 'parent'],
                            ['ProxiesAllowed', 'ProxiesArticle', 'votes.statute.proxiesAllowed', 'proxies'],
                            ['SecretAllowed', 'SecretArticle', 'votes.statute.secretAllowed', 'secret'],
                        ] as const).map(([flag, article, label, id]) => (
                            <div key={flag} className="formgrid">
                                <label className="checkline">
                                    <input type="checkbox" checked={Number(draft[flag]) === 1} data-testid={`statute-${id}`} onChange={(e) => set({ [flag]: e.target.checked ? 1 : 0 } as Partial<Draft>)} /> {t(label)}
                                </label>
                                <input className="input" value={String(draft[article] ?? '')} disabled={Number(draft[flag]) !== 1} placeholder={t('votes.statute.articlePh')}
                                    aria-label={`${t(label)} · ${t('votes.statute.article')}`} data-testid={`statute-${id}-article`} onChange={(e) => set({ [article]: art(e.target.value) } as Partial<Draft>)} />
                            </div>
                        ))}
                        {Number(draft.ProxiesAllowed) === 1 ? (
                            <Field label={t('votes.statute.proxyLimitLabel')} htmlFor="st-proxy-limit">
                                <input id="st-proxy-limit" className="input" type="number" min={1} max={VOTE_LIMITS.proxyLimitMax} value={String(draft.ProxyLimit ?? 1)}
                                    data-testid="statute-proxy-limit" onChange={(e) => set({ ProxyLimit: Number(e.target.value) })} />
                            </Field>
                        ) : null}

                        <h3>{t('votes.statute.bodies')}</h3>
                        <table className="table" data-testid="statute-bodies">
                            <thead><tr><th>{t('votes.statute.body')}</th><th>{t('votes.statute.article')}</th><th>{t('votes.statute.quorum')}</th><th>{t('votes.statute.article')}</th><th>{t('votes.statute.evote')}</th><th>{t('votes.statute.article')}</th><th>{t('votes.statute.notice')}</th><th>{t('votes.statute.article')}</th></tr></thead>
                            <tbody>
                                {VOTE_BODIES.map((b) => {
                                    const row = bodyOf(b);
                                    return (
                                        <tr key={b}>
                                            <td><label className="checkline">
                                                <input type="checkbox" checked={!!row} disabled={b === 'assembly'} data-testid={`statute-body-${b}`} onChange={(e) => toggleBody(b, e.target.checked)} /> {t(BODY_KEY[b])}
                                            </label></td>
                                            <td><input className="input" value={row?.Article ?? ''} disabled={!row} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-article`} onChange={(e) => setBody(b, { Article: art(e.target.value) })} /></td>
                                            <td><select className="input input--select" value={row?.Quorum ?? 'half'} disabled={!row} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.quorum')}`} data-testid={`statute-body-${b}-quorum`} onChange={(e) => setBody(b, { Quorum: e.target.value as VoteQuorum })}>
                                                {VOTE_QUORUMS.map((x) => <option key={x} value={x}>{t(QUORUM_KEY[x])}</option>)}
                                            </select></td>
                                            <td><input className="input" value={row?.QuorumArticle ?? ''} disabled={!row || row.Quorum === 'none'} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.quorum')} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-quorum-article`} onChange={(e) => setBody(b, { QuorumArticle: art(e.target.value) })} /></td>
                                            <td><input type="checkbox" checked={Number(row?.EVote ?? 0) === 1} disabled={!row} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.evote')}`} data-testid={`statute-body-${b}-evote`} onChange={(e) => setBody(b, { EVote: e.target.checked ? 1 : 0 })} /></td>
                                            <td><input className="input" value={row?.EVoteArticle ?? ''} disabled={!row || Number(row.EVote) !== 1} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.evote')} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-evote-article`} onChange={(e) => setBody(b, { EVoteArticle: art(e.target.value) })} /></td>
                                            <td><input className="input" type="number" min={0} max={VOTE_LIMITS.noticeDaysMax} value={String(row?.NoticeDays ?? 0)} disabled={!row} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.notice')}`} data-testid={`statute-body-${b}-notice`}
                                                onChange={(e) => setBody(b, { NoticeDays: Math.max(0, Math.min(VOTE_LIMITS.noticeDaysMax, Math.trunc(Number(e.target.value) || 0))) })} /></td>
                                            <td><input className="input" value={row?.NoticeArticle ?? ''} disabled={!row || Number(row.NoticeDays ?? 0) === 0} aria-label={`${t(BODY_KEY[b])} · ${t('votes.statute.notice')} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-notice-article`} onChange={(e) => setBody(b, { NoticeArticle: art(e.target.value) })} /></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <div className="panel__hint">{t('votes.statute.evoteHint')}</div>
                        <h3>{t('votes.session.rules.title')}</h3>
                        <div className="panel__hint">{t('votes.session.rules.hint')}</div>
                        <table className="table" data-testid="statute-sessions">
                            <thead><tr><th>{t('votes.statute.body')}</th><th>{t('votes.session.rules.remote')}</th><th>{t('votes.statute.article')}</th><th>{t('votes.session.rules.tie')}</th><th>{t('votes.statute.article')}</th><th>{t('votes.session.rules.waitMinutes')}</th><th>{t('votes.session.rules.waitQuorum')}</th><th>{t('votes.statute.article')}</th></tr></thead>
                            <tbody>
                                {(draft?.Bodies ?? []).map((row) => {
                                    const b = row.Body;
                                    const label = t(BODY_KEY[b]);
                                    const waits = Number(row.WaitMinutes ?? 0) > 0;
                                    return (
                                        <tr key={b}>
                                            <td>{label}</td>
                                            <td><input type="checkbox" checked={Number(row.Remote ?? 0) === 1} aria-label={`${label} · ${t('votes.session.rules.remote')}`} data-testid={`statute-body-${b}-remote`} onChange={(e) => setBody(b, { Remote: e.target.checked ? 1 : 0 })} /></td>
                                            <td><input className="input" value={row.RemoteArticle ?? ''} disabled={Number(row.Remote ?? 0) !== 1} aria-label={`${label} · ${t('votes.session.rules.remote')} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-remote-article`} onChange={(e) => setBody(b, { RemoteArticle: art(e.target.value) })} /></td>
                                            <td><select className="input input--select" value={row.TieRule ?? 'not_adopted'} aria-label={`${label} · ${t('votes.session.rules.tie')}`} data-testid={`statute-body-${b}-tie`} onChange={(e) => setBody(b, { TieRule: e.target.value as TieRule })}>
                                                {TIE_RULES.map((x) => <option key={x} value={x}>{t(TIE_KEY[x])}</option>)}
                                            </select></td>
                                            <td><input className="input" value={row.TieArticle ?? ''} disabled={(row.TieRule ?? 'not_adopted') === 'not_adopted'} aria-label={`${label} · ${t('votes.session.rules.tie')} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-tie-article`} onChange={(e) => setBody(b, { TieArticle: art(e.target.value) })} /></td>
                                            <td><input className="input" type="number" min={0} max={VOTE_LIMITS.waitMinutesMax} value={String(row.WaitMinutes ?? 0)} aria-label={`${label} · ${t('votes.session.rules.waitMinutes')}`} data-testid={`statute-body-${b}-wait`}
                                                onChange={(e) => setBody(b, { WaitMinutes: Math.max(0, Math.min(VOTE_LIMITS.waitMinutesMax, Math.trunc(Number(e.target.value) || 0))) })} /></td>
                                            <td><select className="input input--select" value={row.WaitQuorum ?? 'none'} disabled={!waits} aria-label={`${label} · ${t('votes.session.rules.waitQuorum')}`} data-testid={`statute-body-${b}-wait-quorum`} onChange={(e) => setBody(b, { WaitQuorum: e.target.value as WaitQuorum })}>
                                                {WAIT_QUORUMS.map((x) => <option key={x} value={x}>{t(WAIT_KEY[x])}</option>)}
                                            </select></td>
                                            <td><input className="input" value={row.WaitArticle ?? ''} disabled={!waits} aria-label={`${label} · ${t('votes.session.rules.wait')} · ${t('votes.statute.article')}`} data-testid={`statute-body-${b}-wait-article`} onChange={(e) => setBody(b, { WaitArticle: art(e.target.value) })} /></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <div className="panel__hint">{t('votes.statute.noticeHint')}</div>

                        <h3>{t('votes.statute.kinds')}</h3>
                        <table className="table" data-testid="statute-types">
                            <thead><tr><th>{t('votes.statute.kind')}</th><th>{t('votes.statute.body')}</th><th>{t('votes.statute.majority')}</th><th>{t('votes.statute.secretCol')}</th><th>{t('votes.statute.article')}</th></tr></thead>
                            <tbody>
                                {VOTE_TYPES.map((code) => {
                                    const x = draft.Types.find((y) => y.TypeCode === code);
                                    if (!x) return null;
                                    return (
                                        <tr key={code}>
                                            <td>{t(TYPE_KEY[code])}<div className="table__muted">{sourceOf.get(code) ?? ''}</div></td>
                                            <td><select className="input input--select" value={x.Body} aria-label={`${t(TYPE_KEY[code])} · ${t('votes.statute.body')}`} data-testid={`statute-type-${code}-body`} onChange={(e) => setType(code, { Body: e.target.value as VoteBody })}>
                                                {draft.Bodies.map((b) => <option key={b.Body} value={b.Body}>{t(BODY_KEY[b.Body])}</option>)}
                                            </select></td>
                                            <td><select className="input input--select" value={x.Majority} aria-label={`${t(TYPE_KEY[code])} · ${t('votes.statute.majority')}`} data-testid={`statute-type-${code}-majority`} onChange={(e) => setType(code, { Majority: e.target.value as VoteMajority })}>
                                                {VOTE_MAJORITIES.map((m) => <option key={m} value={m}>{t(MAJORITY_KEY[m])}</option>)}
                                            </select></td>
                                            <td><input type="checkbox" checked={Number(x.Secret) === 1} disabled={Number(draft.SecretAllowed) !== 1} aria-label={`${t(TYPE_KEY[code])} · ${t('votes.statute.secretCol')}`} data-testid={`statute-type-${code}-secret`} onChange={(e) => setType(code, { Secret: e.target.checked ? 1 : 0 })} /></td>
                                            <td><input className="input" value={x.Article ?? ''} placeholder={t('votes.proposal')} aria-label={`${t(TYPE_KEY[code])} · ${t('votes.statute.article')}`} data-testid={`statute-type-${code}-article`} onChange={(e) => setType(code, { Article: art(e.target.value) })} /></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <div className="actionrow">
                            <ActionButton label={t('votes.statute.save')} testid="statute-save"
                                confirm={{ title: t('votes.statute.saveTitle'), body: t('votes.statute.saveBody') }}
                                run={async () => {
                                    const r = await svc.statuteSave(clubID, {
                                        ...draft,
                                        ProxyLimit: Number(draft.ProxiesAllowed) === 1 ? Number(draft.ProxyLimit ?? 1) : 0,
                                        Types: draft.Types.map((x) => ({ ...x, Secret: Number(draft.SecretAllowed) === 1 ? Number(x.Secret) : 0 })),
                                    });
                                    if (r.success) setNote(t('votes.statute.savedNote'));
                                    return r;
                                }}
                                onDone={() => { void load(); }} />
                        </div>
                    </div>
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('votes.statute.members')} hint={t('votes.statute.membersHint')}>
                    {(['board', 'supervisory'] as const).map((body) => {
                        const now = data.bodyMembers.filter((b) => b.Body === body);
                        return (
                            <div key={body} className="formstack" data-testid={`statute-members-${body}`}>
                                <h3>{t(BODY_KEY[body])}</h3>
                                {now.length === 0 ? <EmptyState>{t('votes.statute.nobody')}</EmptyState> : (
                                    <div>{now.map((m) => `${m.Name} ${m.Surname} (${String(m.MemberNo)})`).join(', ')}</div>
                                )}
                            </div>
                        );
                    })}
                    {canEnter ? (
                        <div className="formstack">
                            <input className="input" type="search" value={q} placeholder={t('votes.statute.searchMember')} data-testid="statute-members-search" onChange={(e) => setQ(e.target.value)} />
                            <table className="table">
                                <thead><tr><th>{t('votes.statute.member')}</th><th>{t(BODY_KEY.board)}</th><th>{t(BODY_KEY.supervisory)}</th></tr></thead>
                                <tbody>
                                    {filtered.map((m) => (
                                        <tr key={m.MemberID}>
                                            <td>{`${m.Name} ${m.Surname}`}<div className="table__muted">{String(m.MemberNo)}</div></td>
                                            {(['board', 'supervisory'] as const).map((body) => (
                                                <td key={body}><input type="checkbox" checked={bodyPick[body].includes(m.MemberID)} aria-label={`${m.Name} ${m.Surname} · ${t(BODY_KEY[body])}`}
                                                    data-testid={`statute-pick-${body}-${String(m.MemberID)}`} onChange={(e) => pickToggle(body, m.MemberID, e.target.checked)} /></td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <div className="actionrow">
                                {(['board', 'supervisory'] as const).map((body) => (
                                    <ActionButton key={body} label={t('votes.statute.saveMembers', { body: t(BODY_KEY[body]) })} look="ghost" testid={`statute-members-save-${body}`}
                                        disabled={bodyPick[body].length > VOTE_LIMITS.bodyMembersMax}
                                        run={async () => {
                                            const r = await svc.bodies(clubID, body, bodyPick[body]);
                                            if (r.success) setNote(t('votes.statute.membersSaved', { body: t(BODY_KEY[body]), n: Number(r.data?.result.Now ?? 0) }));
                                            return r;
                                        }}
                                        onDone={() => { void load(); }} />
                                ))}
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {data && data.versions.length ? (
                <Panel title={t('votes.statute.versions')} count={data.versions.length}>
                    <table className="table" data-testid="statute-versions">
                        <thead><tr><th>{t('votes.statute.version')}</th><th>{t('votes.statute.state')}</th><th>{t('votes.statute.typed')}</th><th>{t('votes.statute.confirmed')}</th></tr></thead>
                        <tbody>
                            {data.versions.map((v) => (
                                <tr key={v.StatuteID}>
                                    <td>{String(v.Version)}</td>
                                    <td>{t(STATUTE_STATUS_KEY[v.Status] ?? STATUTE_STATUS_KEY.replaced)}</td>
                                    <td>{`${v.TypedByName} · ${when(v.TypedAt)}`}</td>
                                    <td>{v.ConfirmedByName ? `${v.ConfirmedByName} · ${when(v.ConfirmedAt)}` : '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Panel>
            ) : null}
        </div>
    );
};
