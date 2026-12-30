import React, { useState } from 'react';
import i18n from 'i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    VOTE_BODIES, VOTE_LIMITS, VOTE_PROPOSAL_KINDS, VOTE_TYPES, useVotesService, type SessionItemInput, type SessionPreviewAnswer, type VoteBody,
    type VoteProposalKind, type VoteTypeCode,
} from '@library/services/votesService';
import { optionLines } from '@library/utils/voteCall';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Field, KV, Notice, Panel } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { fromLocalInput } from './glasUi';
import { formatDay } from './membersUi';
import { BODY_KEY, KIND_KEY, QUORUM_KEY, TIE_KEY, TYPE_KEY, VotesNav, WAIT_KEY, articleWords, when } from './votesUi';

/**
 * SAZOVI SJEDNICU (/club/votes/sessions/new; PLAN §4.27 step 1; task 82): a session of a body (the assembly, the board, the supervisory
 * board) with its AGENDA -- each item a report or a discussion, or a decision of a type the statute gives that body (yes / no, one of
 * several, an election with its seats; "elects those who represent" marks what the county office must hear of) --, the place and the
 * start (at least the statute's notice period ahead), taking part online only where the statute allows it (with the meeting's link).
 * **Pregled** shows the statute's rules that will be copied (quorum, notice, online, proxies, the tie and the wait) and the roll as it
 * would freeze, writing nothing; **Sazovi** calls it: the next number of the year, the roll frozen, the invitations to the members and
 * their parents. `?repeat=<VoteID>` calls a POSTPONED session again (the same body; the API checks). The API decides everything.
 */
interface ItemDraft { Title: string; Text: string; Decides: boolean; TypeCode: VoteTypeCode; Kind: VoteProposalKind; Seats: number; Options: string; Represents: boolean }
const emptyItem = (): ItemDraft => ({ Title: '', Text: '', Decides: false, TypeCode: 'other', Kind: 'yes_no', Seats: 1, Options: '', Represents: false });
const OPTIONS_MAX = 30;
const ITEM_PROBLEM_KEY: Record<string, string> = {
    title: 'votes.session.new.problem.title', choice: 'votes.session.new.problem.choice', election: 'votes.session.new.problem.election',
};

/** What the API refuses with 118293, said before the call: the n-th item and why. */
export const itemProblem = (it: ItemDraft): string => {
    const title = it.Title.trim();
    if (title.length < 3 || title.length > 200 || /[\r\n]/.test(title)) return 'title';
    if (!it.Decides) return '';
    const n = optionLines(it.Options).length;
    if (it.Kind === 'choice' && (n < 2 || n > OPTIONS_MAX)) return 'choice';
    if (it.Kind === 'election' && (n < 1 || n > OPTIONS_MAX || it.Seats < 1 || it.Seats > n)) return 'election';
    return '';
};
export const itemBody = (it: ItemDraft): SessionItemInput => {
    const base: SessionItemInput = { Title: it.Title.trim(), Text: it.Text.trim(), Decides: it.Decides ? 1 : 0 };
    if (!it.Decides) return base;
    const options = it.Kind === 'yes_no' ? undefined : optionLines(it.Options);
    return {
        ...base, TypeCode: it.TypeCode, Kind: it.Kind, ...(options ? { Options: options } : {}),
        ...(it.Kind === 'election' ? { Seats: it.Seats, Represents: it.Represents ? 1 : 0 } : {}),
    };
};

export const SessionNewScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useVotesService();
    const navigate = useNavigate();
    const [search] = useSearchParams();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;
    const lang: 'hr' | 'en' = i18n.language?.startsWith('en') ? 'en' : 'hr';
    const repeatOf = Math.max(0, Math.trunc(Number(search.get('repeat') ?? 0)) || 0);
    const repeatBody = search.get('body');

    const [body, setBody] = useState<VoteBody>((VOTE_BODIES as readonly string[]).includes(repeatBody ?? '') ? repeatBody as VoteBody : 'assembly');
    const [title, setTitle] = useState(search.get('title') ?? '');
    const [regular, setRegular] = useState(false);
    const [place, setPlace] = useState('');
    const [startsAt, setStartsAt] = useState('');
    const [remote, setRemote] = useState(false);
    const [url, setUrl] = useState('');
    const [items, setItems] = useState<ItemDraft[]>([emptyItem()]);
    const [preview, setPreview] = useState<SessionPreviewAnswer | null>(null);
    const [previewFor, setPreviewFor] = useState<VoteBody | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (readOnly) return <div className="page"><VotesNav /><Notice kind="info">{t('votes.session.readOnly')}</Notice></div>;

    const p = preview?.preview ?? null;
    const iso = fromLocalInput(startsAt);
    const setItem = (i: number, patch: Partial<ItemDraft>) => setItems((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
    const types = (preview?.types ?? []).map((x) => x.TypeCode);
    const look = async () => {
        setBusy(true);
        const r = await svc.sessionPreview(clubID, body);
        setBusy(false);
        if (r.success && r.data) { setPreview(r.data); setPreviewFor(body); setError(null); } else { setPreview(null); setPreviewFor(null); setError(r.error ?? t('common.error')); }
    };
    const callWhy = (): string | null => {
        if (title.trim().length < 3) return t('votes.session.new.titleShort');
        if (place.trim().length < VOTE_LIMITS.placeMin) return t('votes.session.new.placeShort');
        if (!iso) return t('votes.call.startsMissing');
        if (!p || previewFor !== body) return t('votes.call.previewFirst');
        if (p.EarliestStart && new Date(iso) < new Date(p.EarliestStart)) return t('votes.session.new.tooSoon', { at: when(p.EarliestStart) });
        if (remote && (Number(p.Remote) !== 1 || url.trim().length < 10 || !url.trim().startsWith('https://'))) return t('votes.session.new.urlNeeded');
        if (items.length < 1 || items.length > VOTE_LIMITS.agendaMax) return t('votes.session.new.agendaSize', { n: VOTE_LIMITS.agendaMax });
        const bad = items.findIndex((it) => itemProblem(it) !== '');
        if (bad >= 0) return t(ITEM_PROBLEM_KEY[itemProblem(items[bad])] ?? ITEM_PROBLEM_KEY.title, { n: bad + 1 });
        const noType = items.findIndex((it) => it.Decides && types.length > 0 && !types.includes(it.TypeCode));
        if (noType >= 0) return t('votes.session.new.problem.type', { n: noType + 1 });
        return null;
    };

    const itemForm = (it: ItemDraft, i: number) => (
        <fieldset key={i} className="formstack" data-testid={`session-item-${String(i)}`} style={{ border: '1px solid var(--border, #ddd)', borderRadius: 8, padding: 12 }}>
            <legend>{t('votes.session.new.itemNo', { n: i + 1 })}</legend>
            <Field label={t('votes.session.new.itemTitle')} htmlFor={`session-i${String(i)}-title`}>
                <input id={`session-i${String(i)}-title`} className="input" maxLength={200} value={it.Title} data-testid={`session-item-${String(i)}-title`}
                    onChange={(e) => setItem(i, { Title: e.target.value })} />
            </Field>
            <Field label={t('votes.session.new.itemText')} htmlFor={`session-i${String(i)}-text`}>
                <textarea id={`session-i${String(i)}-text`} className="input" rows={3} maxLength={4000} value={it.Text} data-testid={`session-item-${String(i)}-text`}
                    onChange={(e) => setItem(i, { Text: e.target.value })} />
            </Field>
            <label className="checkline">
                <input type="checkbox" checked={it.Decides} data-testid={`session-item-${String(i)}-decides`} onChange={(e) => setItem(i, { Decides: e.target.checked })} />
                {' '}{t('votes.session.new.decides')}
            </label>
            {it.Decides ? (
                <div className="formgrid">
                    <Field label={t('votes.call.kind')} htmlFor={`session-i${String(i)}-type`}>
                        <select id={`session-i${String(i)}-type`} className="input input--select" value={it.TypeCode} data-testid={`session-item-${String(i)}-type`}
                            onChange={(e) => setItem(i, { TypeCode: e.target.value as VoteTypeCode })}>
                            {VOTE_TYPES.map((k) => <option key={k} value={k}>{t(TYPE_KEY[k])}</option>)}
                        </select>
                    </Field>
                    <Field label={t('votes.call.proposalKind')} htmlFor={`session-i${String(i)}-kind`}>
                        <select id={`session-i${String(i)}-kind`} className="input input--select" value={it.Kind} data-testid={`session-item-${String(i)}-kind`}
                            onChange={(e) => setItem(i, { Kind: e.target.value as VoteProposalKind, Represents: e.target.value === 'election' ? it.Represents : false })}>
                            {VOTE_PROPOSAL_KINDS.map((k) => <option key={k} value={k}>{t(KIND_KEY[k])}</option>)}
                        </select>
                    </Field>
                    {it.Kind === 'election' ? (
                        <Field label={t('votes.call.seats')} htmlFor={`session-i${String(i)}-seats`}>
                            <input id={`session-i${String(i)}-seats`} className="input" type="number" min={1} max={OPTIONS_MAX} value={String(it.Seats)} data-testid={`session-item-${String(i)}-seats`}
                                onChange={(e) => setItem(i, { Seats: Math.trunc(Number(e.target.value) || 0) })} />
                        </Field>
                    ) : null}
                </div>
            ) : <div className="panel__hint">{t('votes.session.new.reportHint')}</div>}
            {it.Decides && it.Kind !== 'yes_no' ? (
                <Field label={t(it.Kind === 'election' ? 'votes.call.candidates' : 'votes.call.options', { n: optionLines(it.Options).length })} htmlFor={`session-i${String(i)}-options`}>
                    <textarea id={`session-i${String(i)}-options`} className="input" rows={4} value={it.Options} data-testid={`session-item-${String(i)}-options`}
                        placeholder={t('votes.call.optionsPh')} onChange={(e) => setItem(i, { Options: e.target.value })} />
                </Field>
            ) : null}
            {it.Decides && it.Kind === 'election' ? (
                <label className="checkline">
                    <input type="checkbox" checked={it.Represents} data-testid={`session-item-${String(i)}-represents`} onChange={(e) => setItem(i, { Represents: e.target.checked })} />
                    {' '}{t('votes.session.new.represents')}
                </label>
            ) : null}
            <div className="actionrow">
                {i > 0 ? <button type="button" className="btn btn--ghost" data-testid={`session-item-${String(i)}-up`}
                    onClick={() => setItems((xs) => { const c = [...xs]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })}>{t('votes.session.new.up')}</button> : null}
                {items.length > 1 ? <button type="button" className="btn btn--ghost" data-testid={`session-item-${String(i)}-remove`}
                    onClick={() => setItems((xs) => xs.filter((_, k) => k !== i))}>{t('votes.call.proposalRemove')}</button> : null}
            </div>
        </fieldset>
    );

    return (
        <div className="page" data-testid="session-new-screen">
            <VotesNav />
            <Notice kind="info">{t('votes.session.new.lead')}</Notice>
            {repeatOf > 0 ? <Notice kind="warning"><span data-testid="session-new-repeat">{t('votes.session.new.repeat')}</span></Notice> : null}
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('votes.session.new.title')} hint={t('votes.session.new.hint')}>
                <div className="formstack" data-testid="session-new">
                    <div className="formgrid">
                        <Field label={t('votes.f.body')} htmlFor="session-body">
                            <select id="session-body" className="input input--select" value={body} disabled={repeatOf > 0} data-testid="session-new-body"
                                onChange={(e) => { setBody(e.target.value as VoteBody); setPreview(null); setPreviewFor(null); }}>
                                {VOTE_BODIES.map((b) => <option key={b} value={b}>{t(BODY_KEY[b])}</option>)}
                            </select>
                        </Field>
                        <Field label={t('votes.session.new.sessionTitle')} htmlFor="session-title">
                            <input id="session-title" className="input" maxLength={200} value={title} data-testid="session-new-title" onChange={(e) => setTitle(e.target.value)} />
                        </Field>
                        <Field label={t('votes.session.new.place')} htmlFor="session-place">
                            <input id="session-place" className="input" maxLength={VOTE_LIMITS.placeMax} value={place} data-testid="session-new-place" onChange={(e) => setPlace(e.target.value)} />
                        </Field>
                        <Field label={t('votes.session.new.starts')} htmlFor="session-starts">
                            <input id="session-starts" className="input" type="datetime-local" value={startsAt} data-testid="session-new-starts" onChange={(e) => setStartsAt(e.target.value)} />
                        </Field>
                    </div>
                    {body === 'assembly' ? (
                        <label className="checkline">
                            <input type="checkbox" checked={regular} data-testid="session-new-regular" onChange={(e) => setRegular(e.target.checked)} />
                            {' '}{t('votes.session.new.regular')}
                        </label>
                    ) : null}
                    <div className="actionrow">
                        <button type="button" className="btn btn--ghost" disabled={busy} data-testid="session-new-preview" onClick={() => { void look(); }}>{t('votes.call.preview')}</button>
                    </div>
                    {p ? (
                        <div className="formstack" data-testid="session-new-rules">
                            <div className="kv">
                                <KV label={t('votes.f.body')}>{t(BODY_KEY[p.Body])}</KV>
                                <KV label={t('votes.f.quorum')}>{t(QUORUM_KEY[p.Quorum])} {articleWords(p.QuorumArticle, lang)}</KV>
                                <KV label={t('votes.f.notice')}>{Number(p.NoticeDays) > 0
                                    ? `${t('votes.statute.noticeDays', { n: Number(p.NoticeDays) })} ${articleWords(p.NoticeArticle, lang)}` : t('votes.statute.noNotice')}</KV>
                                {p.EarliestStart ? <KV label={t('votes.f.earliest')}>{when(p.EarliestStart)}</KV> : null}
                                <KV label={t('votes.session.rules.remote')}>{Number(p.Remote) === 1 ? `${t('common.yes')} ${articleWords(p.RemoteArticle, lang)}` : t('votes.session.rules.remoteNo')}</KV>
                                <KV label={t('votes.statute.proxies')}>{Number(p.ProxiesAllowed) === 1
                                    ? `${t('votes.statute.proxyLimit', { n: Number(p.ProxyLimit) })} ${articleWords(p.ProxiesArticle, lang)}` : t('votes.session.rules.proxiesNo')}</KV>
                                <KV label={t('votes.session.rules.tie')}>{t(TIE_KEY[p.TieRule])} {articleWords(p.TieArticle, lang) || t('votes.proposal')}</KV>
                                <KV label={t('votes.session.rules.wait')}>{Number(p.WaitMinutes) > 0
                                    ? `${t('votes.session.rules.waitText', { n: Number(p.WaitMinutes), quorum: t(WAIT_KEY[p.WaitQuorum]) })} ${articleWords(p.WaitArticle, lang)}`
                                    : t('votes.session.rules.noWait')}</KV>
                                <KV label={t('votes.f.rollDate')}>{formatDay(p.RollDate)}</KV>
                                <KV label={t('votes.f.roll')}>{t('votes.rollCount', { eligible: Number(p.Eligible), size: Number(p.RollSize) })}</KV>
                            </div>
                            {Number(p.SendCode) !== 0 ? <Notice kind="warning">{t('votes.call.noSend')}</Notice> : null}
                            {preview?.types.length ? (
                                <div className="panel__hint">{t('votes.session.new.types')}{' '}
                                    {preview.types.map((x) => <Badge key={x.TypeCode} tone="neutral">{t(TYPE_KEY[x.TypeCode])}</Badge>)}</div>
                            ) : null}
                        </div>
                    ) : null}
                    {p && Number(p.Remote) === 1 ? (
                        <div className="formstack">
                            <label className="checkline">
                                <input type="checkbox" checked={remote} data-testid="session-new-remote" onChange={(e) => setRemote(e.target.checked)} />
                                {' '}{t('votes.session.new.remote')}
                            </label>
                            {remote ? (
                                <Field label={t('votes.session.new.url')} htmlFor="session-url">
                                    <input id="session-url" className="input" maxLength={300} value={url} placeholder="https://" data-testid="session-new-url" onChange={(e) => setUrl(e.target.value)} />
                                </Field>
                            ) : null}
                        </div>
                    ) : null}

                    <h3>{t('votes.session.agenda')}</h3>
                    <div className="panel__hint">{t('votes.session.new.agendaHint')}</div>
                    {items.map(itemForm)}
                    {items.length < VOTE_LIMITS.agendaMax ? (
                        <div className="actionrow">
                            <button type="button" className="btn btn--ghost" data-testid="session-item-add" onClick={() => setItems((xs) => [...xs, emptyItem()])}>{t('votes.session.new.itemAdd')}</button>
                        </div>
                    ) : null}
                    <div className="actionrow">
                        <ActionButton label={t('votes.session.new.call')} testid="session-new-go"
                            confirm={{
                                title: t('votes.session.new.confirmTitle', { title: title.trim() }),
                                body: p ? (
                                    <div className="formstack">
                                        <div>{t('votes.call.confirmBody', { size: Number(p.RollSize), eligible: Number(p.Eligible) })}</div>
                                        <div>{t('votes.session.new.confirmWhen', { at: when(iso), place: place.trim(), n: items.length })}</div>
                                    </div>
                                ) : '',
                            }}
                            confirmBlocked={callWhy()}
                            run={async () => {
                                const r = await svc.sessionCreate(clubID, {
                                    Body: body, Title: title.trim(), Regular: body === 'assembly' && regular ? 1 : 0, Place: place.trim(), StartsAt: iso,
                                    ...(remote ? { Remote: 1, OnlineUrl: url.trim() } : {}), Items: items.map(itemBody), ...(repeatOf > 0 ? { RepeatOf: repeatOf } : {}),
                                });
                                if (r.success && r.data) navigate(`/club/votes/sessions/${String(r.data.vote.VoteID)}`);
                                return r;
                            }} />
                    </div>
                </div>
            </Panel>
        </div>
    );
};
