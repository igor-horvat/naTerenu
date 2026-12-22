import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    useLadderService, type ClubLaddersAnswer, type DisputeDecision, type LadderDetail, type LadderJoinScope, type LadderMoveRow, type LadderStatus,
    type LadderUnanswered,
} from '@library/services/ladderService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';

/**
 * RANG-LISTE (/club/ladders; PLAN §4.20; task 73), the board: THE CLUB'S LADDERS (singles).
 *   * Rang-liste: each ladder with its sport, players, live challenges and disputes; Nova rang-lista / Uredi (the president and the
 *     secretary: LadderSave, audited) -- the name, the racket section, who may join (every member or chosen groups), the rules with the
 *     task's defaults (3 places up, 7 days to answer, 14 to play, no answer = a loss, 7 safe days, the drop for inactivity off), open
 *     or closed;
 *   * Sporovi: the disputed results; the board decides -- the result stands, a corrected result, or the match void -- with a note
 *     (LadderDisputeDecide, audited);
 *   * a ladder's order, with **Pomakni** (a place and a reason: LadderHandMove, logged and audited), and its moves (who, why, the match).
 * Members join, challenge and enter results in the app ("Moje" › Rang-lista); a challenge has no chat. The API sends names only.
 * The feature `ladder` must be on.
 */
interface LadderDraft {
    LadderID: number; SectionID: number; Name: string; JoinScope: LadderJoinScope; GroupIDs: number[]; Status: LadderStatus;
    RangeUp: string; AnswerDays: string; PlayDays: string; Unanswered: LadderUnanswered; SafeDays: string; DropPlaces: string; DropDays: string;
}
const intOf = (s: string): number => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : NaN);
const within = (n: number, lo: number, hi: number): boolean => Number.isInteger(n) && n >= lo && n <= hi;
/** "6:4 6:3" -> [[6,4],[6,3]] (the API checks it again: MatchScoreCheck). */
const setsOf = (text: string): number[][] | null => {
    const parts = text.trim().split(/[\s,;]+/).filter(Boolean);
    if (parts.length < 2 || parts.length > 3) return null;
    const out: number[][] = [];
    for (const p of parts) { const m = /^(\d{1,2})\s*[:\-/]\s*(\d{1,2})$/.exec(p); if (!m) return null; out.push([Number(m[1]), Number(m[2])]); }
    return out;
};

export const LaddersScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useLadderService();
    const readOnly = isReadOnly();
    const clubID = club?.ClubID ?? 0;

    const [data, setData] = useState<ClubLaddersAnswer | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [draft, setDraft] = useState<LadderDraft | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [openID, setOpenID] = useState(0);
    const [detail, setDetail] = useState<LadderDetail | null>(null);
    const [moves, setMoves] = useState<LadderMoveRow[] | null>(null);
    const [moveTo, setMoveTo] = useState('');
    const [reason, setReason] = useState('');
    const [decision, setDecision] = useState<DisputeDecision>('upheld');
    const [sets, setSets] = useState('');

    const load = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.club(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // svc is a fresh object every render; the call never changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    const loadLadder = useCallback(async (id: number) => {
        if (!id) { setDetail(null); setMoves(null); return; }
        const [d, m] = await Promise.all([svc.get(id), svc.moves(id)]);
        setDetail(d.success && d.data ? d.data : null);
        setMoves(m.success && m.data ? m.data.moves : null);
        if (!d.success) setError(d.error ?? t('common.error'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => { void loadLadder(openID); }, [openID, loadLadder]);

    const canEdit = !readOnly && Number(data?.my.CanEdit) === 1;

    // ---- a ladder's form
    const openForm = (l: ClubLaddersAnswer['ladders'][number] | null) => {
        setFormError(null);
        setDraft(l ? {
            LadderID: l.LadderID, SectionID: Number(l.SectionID), Name: l.Name, JoinScope: l.JoinScope, Status: l.Status,
            GroupIDs: String(l.GroupIDs ?? '').split(',').map(Number).filter((n) => n > 0),
            RangeUp: String(l.RangeUp), AnswerDays: String(l.AnswerDays), PlayDays: String(l.PlayDays), Unanswered: l.Unanswered, SafeDays: String(l.SafeDays),
            DropPlaces: String(l.DropPlaces), DropDays: String(l.DropDays),
        } : {
            LadderID: 0, SectionID: data?.sections.length === 1 ? Number(data.sections[0].SectionID) : 0, Name: '', JoinScope: 'all', GroupIDs: [], Status: 'open',
            RangeUp: '3', AnswerDays: '7', PlayDays: '14', Unanswered: 'loss', SafeDays: '7', DropPlaces: '0', DropDays: '30',
        });
    };
    /** LadderSave's checks (ladderRules.ts ladderRefusal), said where they belong; the API checks again (118104). */
    const draftWhy = (d: LadderDraft): string | null => {
        const name = d.Name.trim();
        if (name.length < 2 || name.length > 60) return t('ladders.form.nameShort');
        if (!d.SectionID) return t('ladders.form.pickSport');
        if (d.JoinScope === 'groups' && (d.GroupIDs.length === 0 || d.GroupIDs.length > 20)) return t('ladders.form.pickGroups');
        if (!within(intOf(d.RangeUp), 1, 10) || !within(intOf(d.AnswerDays), 1, 30) || !within(intOf(d.PlayDays), 1, 60)) return t('ladders.form.rulesBad');
        if (!within(intOf(d.SafeDays), 0, 60) || !within(intOf(d.DropPlaces), 0, 10) || !within(intOf(d.DropDays), 7, 365)) return t('ladders.form.rulesBad');
        return null;
    };
    const save = async (d: LadderDraft) => {
        setSaving(true);
        const r = await svc.save(clubID, {
            ...(d.LadderID ? { LadderID: d.LadderID } : {}), SectionID: d.SectionID, Name: d.Name.trim(), JoinScope: d.JoinScope, GroupIDs: d.JoinScope === 'groups' ? d.GroupIDs : [],
            Status: d.Status, RangeUp: intOf(d.RangeUp), AnswerDays: intOf(d.AnswerDays), PlayDays: intOf(d.PlayDays), Unanswered: d.Unanswered, SafeDays: intOf(d.SafeDays),
            DropPlaces: intOf(d.DropPlaces), DropDays: intOf(d.DropDays),
        });
        setSaving(false);
        if (r.success) { setDraft(null); setFormError(null); setNote(t('ladders.form.saved', { name: d.Name.trim() })); void load(); } else setFormError(r.error ?? t('common.error'));
    };
    const groupsFor = (sectionID: number) => (data?.groups ?? []).filter((g) => !g.SectionID || Number(g.SectionID) === sectionID);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    const moveWord = (m: LadderMoveRow) => t(`ladders.move.${m.Reason}`);
    const placeOf = (n: number | null) => (n ? `${String(n)}.` : '—');
    return (
        <div className="page" data-testid="ladders-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            {loading && !data ? <Spinner /> : null}
            {data && readOnly ? <Notice kind="info">{t('ladders.readOnlyConsole')}</Notice> : null}

            {data && data.disputes.length > 0 ? (
                <Panel title={t('ladders.disputes.title')} count={data.disputes.length} hint={t('ladders.disputes.hint')}>
                    <table className="table" data-testid="ladders-disputes">
                        <thead><tr>
                            <th>{t('ladders.disputes.ladder')}</th><th>{t('ladders.disputes.match')}</th><th>{t('ladders.disputes.score')}</th>
                            <th>{t('ladders.disputes.reason')}</th><th />
                        </tr></thead>
                        <tbody>
                            {data.disputes.map((x) => (
                                <tr key={x.ChallengeID} data-testid={`ladders-dispute-${String(x.ChallengeID)}`}>
                                    <td>{x.LadderName}</td>
                                    <td>{x.ChallengerName} → {x.ChallengedName}<div className="table__muted">{t('ladders.disputes.enteredBy', { name: x.EnteredByName })}</div></td>
                                    <td>{x.ScoreText}</td>
                                    <td>«{x.DisputeReason}»<div className="table__muted">{x.DisputedByName} · {formatDateTime(x.DisputedAt)}</div></td>
                                    <td>{canEdit ? (
                                        <ActionButton label={t('ladders.disputes.decide')} look="btn" testid={`ladders-decide-${String(x.ChallengeID)}`}
                                            confirm={{
                                                title: t('ladders.disputes.decideTitle', { a: x.ChallengerName, b: x.ChallengedName }),
                                                body: (
                                                    <div className="formstack">
                                                        <select className="input input--select" value={decision} aria-label={t('ladders.disputes.decision')}
                                                            data-testid={`ladders-decide-${String(x.ChallengeID)}-decision`} onChange={(e) => setDecision(e.target.value as DisputeDecision)}>
                                                            {(['upheld', 'replaced', 'void'] as const).map((k) => <option key={k} value={k}>{t(`ladders.decision.${k}`)}</option>)}
                                                        </select>
                                                        {decision === 'replaced' ? (
                                                            <input className="input" value={sets} placeholder="6:4 6:3" aria-label={t('ladders.disputes.sets', { first: x.ChallengerName })}
                                                                data-testid={`ladders-decide-${String(x.ChallengeID)}-sets`} onChange={(e) => setSets(e.target.value)} />
                                                        ) : null}
                                                        {decision === 'replaced' ? <div className="panel__hint">{t('ladders.disputes.sets', { first: x.ChallengerName })}</div> : null}
                                                        <input className="input" maxLength={300} value={reason} placeholder={t('ladders.disputes.notePlaceholder')} aria-label={t('ladders.disputes.note')}
                                                            data-testid={`ladders-decide-${String(x.ChallengeID)}-note`} onChange={(e) => setReason(e.target.value)} />
                                                    </div>
                                                ),
                                                okLabel: t('ladders.disputes.decide'),
                                            }}
                                            confirmBlocked={reason.trim().length < 3 ? t('ladders.reasonShort') : decision === 'replaced' && !setsOf(sets) ? t('ladders.disputes.setsBad') : null}
                                            run={async () => {
                                                const replaced = decision === 'replaced' ? { Kind: 'sets' as const, Sets: setsOf(sets) ?? [] } : undefined;
                                                const r = await svc.decide(x.ChallengeID, decision, reason.trim(), replaced);
                                                if (r.success) setNote(t('ladders.disputes.decided'));
                                                return r;
                                            }}
                                            onDone={() => { setReason(''); setSets(''); setDecision('upheld'); void load(); void loadLadder(openID); }} />
                                    ) : null}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Panel>
            ) : null}

            {data ? (
                <Panel title={t('ladders.title')} count={data.ladders.length} hint={t('ladders.hint')}>
                    {data.sections.length === 0 ? <Notice kind="info">{t('ladders.noSection')}</Notice> : null}
                    {data.ladders.length === 0 ? <EmptyState>{t('ladders.none')}</EmptyState> : (
                        <table className="table" data-testid="ladders-list">
                            <thead><tr>
                                <th>{t('ladders.name')}</th><th>{t('ladders.sport')}</th><th>{t('ladders.players')}</th><th>{t('ladders.live')}</th>
                                <th>{t('ladders.rules')}</th><th>{t('ladders.status')}</th><th />
                            </tr></thead>
                            <tbody>
                                {data.ladders.map((l) => (
                                    <tr key={l.LadderID} data-testid={`ladders-row-${String(l.LadderID)}`}>
                                        <td><button type="button" className="linkbtn" onClick={() => setOpenID(openID === l.LadderID ? 0 : l.LadderID)} data-testid={`ladders-open-${String(l.LadderID)}`}>{l.Name}</button>
                                            {l.JoinScope === 'groups' ? <div className="table__muted">{t('ladders.form.scope_groups')}</div> : null}</td>
                                        <td>{l.Sport}</td>
                                        <td>{Number(l.Players)}</td>
                                        <td>{Number(l.Live)}{Number(l.Disputes) > 0 ? <> <Badge tone="danger">{t('ladders.disputesN', { n: Number(l.Disputes) })}</Badge></> : null}</td>
                                        <td className="table__muted">{t('ladders.rulesLine', { range: l.RangeUp, answer: l.AnswerDays, play: l.PlayDays, safe: l.SafeDays })}
                                            {' · '}{t(l.Unanswered === 'loss' ? 'ladders.form.unanswered_loss' : 'ladders.form.unanswered_nothing')}
                                            {Number(l.DropPlaces) > 0 ? ` · ${t('ladders.dropLine', { places: l.DropPlaces, days: l.DropDays })}` : ''}</td>
                                        <td>{l.Status === 'open' ? <Badge tone="success">{t('ladders.open')}</Badge> : <Badge tone="neutral">{t('ladders.closed')}</Badge>}</td>
                                        <td>{canEdit ? <button type="button" className="btn btn--ghost" onClick={() => openForm(l)} data-testid={`ladders-edit-${String(l.LadderID)}`}>{t('ladders.edit')}</button> : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {canEdit && !draft && data.sections.length > 0 ? <div className="actionrow"><button type="button" className="btn" onClick={() => openForm(null)} data-testid="ladders-add">{t('ladders.add')}</button></div> : null}
                    {draft ? (
                        <div className="formstack" data-testid="ladders-form">
                            <h3 className="panel__subtitle">{draft.LadderID ? t('ladders.form.editTitle', { name: draft.Name }) : t('ladders.add')}</h3>
                            <div className="formgrid">
                                <Field label={t('ladders.name')} htmlFor="ld-name">
                                    <input id="ld-name" className="input" maxLength={60} placeholder={t('ladders.form.namePlaceholder')} value={draft.Name} data-testid="ladders-form-name"
                                        onChange={(e) => setDraft({ ...draft, Name: e.target.value })} />
                                </Field>
                                <Field label={t('ladders.sport')} htmlFor="ld-sport">
                                    <select id="ld-sport" className="input input--select" value={draft.SectionID} data-testid="ladders-form-sport"
                                        onChange={(e) => setDraft({ ...draft, SectionID: Number(e.target.value), GroupIDs: [] })}>
                                        <option value={0}>—</option>
                                        {data.sections.map((s) => <option key={s.SectionID} value={s.SectionID}>{s.Sport}</option>)}
                                    </select>
                                </Field>
                                <Field label={t('ladders.form.scope')} htmlFor="ld-scope">
                                    <select id="ld-scope" className="input input--select" value={draft.JoinScope} data-testid="ladders-form-scope"
                                        onChange={(e) => setDraft({ ...draft, JoinScope: e.target.value as LadderJoinScope })}>
                                        <option value="all">{t('ladders.form.scope_all')}</option>
                                        <option value="groups">{t('ladders.form.scope_groups')}</option>
                                    </select>
                                </Field>
                                {([
                                    ['RangeUp', 'range'], ['AnswerDays', 'answer'], ['PlayDays', 'play'], ['SafeDays', 'safe'], ['DropPlaces', 'dropPlaces'], ['DropDays', 'dropDays'],
                                ] as const).map(([k, label]) => (
                                    <Field key={k} label={t(`ladders.form.${label}`)} htmlFor={`ld-${k}`}>
                                        <input id={`ld-${k}`} className="input" inputMode="numeric" value={draft[k]} data-testid={`ladders-form-${k}`}
                                            onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
                                    </Field>
                                ))}
                                <Field label={t('ladders.form.unanswered')} htmlFor="ld-unanswered">
                                    <select id="ld-unanswered" className="input input--select" value={draft.Unanswered} data-testid="ladders-form-unanswered"
                                        onChange={(e) => setDraft({ ...draft, Unanswered: e.target.value as LadderUnanswered })}>
                                        <option value="loss">{t('ladders.form.unanswered_loss')}</option>
                                        <option value="nothing">{t('ladders.form.unanswered_nothing')}</option>
                                    </select>
                                </Field>
                                <Field label={t('ladders.status')} htmlFor="ld-status">
                                    <select id="ld-status" className="input input--select" value={draft.Status} data-testid="ladders-form-status"
                                        onChange={(e) => setDraft({ ...draft, Status: e.target.value as LadderStatus })}>
                                        <option value="open">{t('ladders.open')}</option>
                                        <option value="closed">{t('ladders.closed')}</option>
                                    </select>
                                </Field>
                            </div>
                            {draft.JoinScope === 'groups' ? (
                                <div className="field">
                                    <span className="field__label">{t('ladders.form.groups')}</span>
                                    {groupsFor(draft.SectionID).length === 0 ? <div className="panel__hint">{t('ladders.form.noGroups')}</div> : null}
                                    {groupsFor(draft.SectionID).map((g) => (
                                        <label key={g.GroupID}><input type="checkbox" checked={draft.GroupIDs.includes(Number(g.GroupID))} data-testid={`ladders-form-group-${String(g.GroupID)}`}
                                            onChange={(e) => setDraft({ ...draft, GroupIDs: e.target.checked ? [...draft.GroupIDs, Number(g.GroupID)] : draft.GroupIDs.filter((x) => x !== Number(g.GroupID)) })} /> {g.Name}</label>
                                    ))}
                                </div>
                            ) : null}
                            <div className="panel__hint">{t('ladders.form.hint')}</div>
                            {formError ? <Notice kind="error">{formError}</Notice> : null}
                            {draftWhy(draft) ? <div className="panel__hint" data-testid="ladders-form-why">{draftWhy(draft)}</div> : null}
                            <div className="actionrow">
                                <button type="button" className="btn" disabled={saving || !!draftWhy(draft)} onClick={() => { void save(draft); }} data-testid="ladders-form-save">{t('ladders.form.save')}</button>
                                <button type="button" className="btn btn--ghost" onClick={() => setDraft(null)}>{t('common.cancel')}</button>
                            </div>
                        </div>
                    ) : null}
                </Panel>
            ) : null}

            {detail && openID ? (
                <Panel title={t('ladders.order.title', { name: detail.ladder.Name })} count={detail.players.length} hint={`${detail.ladder.Sport} · ${t('ladders.order.hint')}`}>
                    {detail.players.length === 0 ? <EmptyState>{t('ladders.order.none')}</EmptyState> : (
                        <table className="table" data-testid="ladders-order">
                            <thead><tr><th>#</th><th>{t('ladders.order.player')}</th><th>{t('ladders.order.played')}</th><th>{t('ladders.order.state')}</th><th /></tr></thead>
                            <tbody>
                                {detail.players.map((p) => (
                                    <tr key={p.LadderPlayerID} data-testid={`ladders-player-${String(p.LadderPlayerID)}`}>
                                        <td>{Number(p.Position)}</td>
                                        <td>{p.Name}</td>
                                        <td>{t('ladders.order.playedWon', { played: Number(p.Played), won: Number(p.Won) })}</td>
                                        <td>{Number(p.Busy) === 1 ? <Badge tone="warning">{t('ladders.order.busy')}</Badge> : null}</td>
                                        <td>{canEdit && detail.players.length > 1 ? (
                                            <ActionButton label={t('ladders.order.move')} look="ghost" testid={`ladders-move-${String(p.LadderPlayerID)}`}
                                                confirm={{
                                                    title: t('ladders.order.moveTitle', { name: p.Name, n: Number(p.Position) }),
                                                    body: (
                                                        <div className="formstack">
                                                            <input className="input" inputMode="numeric" value={moveTo} placeholder={t('ladders.order.toPlaceholder', { max: detail.players.length })}
                                                                aria-label={t('ladders.order.to')} data-testid={`ladders-move-${String(p.LadderPlayerID)}-to`} onChange={(e) => setMoveTo(e.target.value)} />
                                                            <input className="input" maxLength={300} value={reason} placeholder={t('ladders.order.reasonPlaceholder')} aria-label={t('ladders.order.reason')}
                                                                data-testid={`ladders-move-${String(p.LadderPlayerID)}-reason`} onChange={(e) => setReason(e.target.value)} />
                                                            <div className="panel__hint">{t('ladders.order.moveHint')}</div>
                                                        </div>
                                                    ),
                                                    okLabel: t('ladders.order.move'),
                                                }}
                                                confirmBlocked={!within(intOf(moveTo), 1, detail.players.length) || intOf(moveTo) === Number(p.Position) ? t('ladders.order.toBad')
                                                    : reason.trim().length < 3 ? t('ladders.reasonShort') : null}
                                                run={async () => {
                                                    const r = await svc.move(p.LadderPlayerID, intOf(moveTo), reason.trim());
                                                    if (r.success) setNote(t('ladders.order.moved', { name: p.Name, n: intOf(moveTo) }));
                                                    return r;
                                                }}
                                                onDone={() => { setMoveTo(''); setReason(''); void loadLadder(openID); }} />
                                        ) : null}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    <h3 className="panel__subtitle">{t('ladders.moves.title')}</h3>
                    {!moves || moves.length === 0 ? <EmptyState>{t('ladders.moves.none')}</EmptyState> : (
                        <table className="table" data-testid="ladders-moves">
                            <thead><tr><th>{t('ladders.moves.when')}</th><th>{t('ladders.order.player')}</th><th>{t('ladders.moves.from')}</th><th>{t('ladders.moves.why')}</th><th>{t('ladders.moves.by')}</th></tr></thead>
                            <tbody>
                                {moves.map((m) => (
                                    <tr key={m.MoveID} data-testid={`ladders-movelog-${String(m.MoveID)}`}>
                                        <td>{formatDateTime(m.At)}</td>
                                        <td>{m.Name ?? ''}</td>
                                        <td>{placeOf(m.FromPos)} → {placeOf(m.ToPos)}</td>
                                        <td>{moveWord(m)}{m.Note ? <div className="table__muted">«{m.Note}»</div> : null}</td>
                                        <td>{m.ByName || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Panel>
            ) : null}
        </div>
    );
};
