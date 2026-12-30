import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    BAN_LIFT_REASONS, useBackgroundService, type BackgroundPerson, type BackgroundStatus, type BanRow, type BanStepState,
} from '@library/services/backgroundService';
import type { ApiResponse } from '@library/types';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { rolesText } from './coachesUi';
import { formatDay } from './membersUi';

/**
 * CRIMINAL-RECORD CERTIFICATES in the console (posebna uvjerenja; task 21; PLAN §4.13): the key maps, a status badge, a ban's
 * steps, and THE PERSON'S PANEL -- the checks (ONLY DATES AND "CLEAR": the form has nothing else to send), the bans with the
 * three dated steps and the lift, and "Zabrana rada s djecom" (the president). EVERY WRITE ASKS FOR THE PASSWORD (ActionButton
 * `reauth`: the API's step-up). EVERY READ HERE IS A LOOK THE API LOGS: the panel opens on a click, never by itself.
 */
export const BG_STATUS_KEY: Record<BackgroundStatus, string> = {
    valid: 'srv:background.status.valid', due: 'srv:background.status.due', expired: 'srv:background.status.expired',
    pending: 'srv:background.status.pending', missing: 'srv:background.status.missing',
};
const TONE: Record<string, 'success' | 'warning' | 'danger'> = { ok: 'success', warn: 'warning', bad: 'danger' };
export const WHY_KEY: Record<string, string> = {
    coach: 'srv:background.why.coach', team_manager: 'srv:background.why.team_manager', added: 'srv:background.why.added',
    volunteer: 'srv:background.why.volunteer', former: 'srv:background.why.former',
};
export const ADDED_KIND_KEY: Record<string, string> = {
    volunteer: 'srv:background.kind.volunteer', driver: 'srv:background.kind.driver', board: 'srv:background.kind.board', other: 'srv:background.kind.other',
};
export const BAN_KIND_KEY: Record<string, string> = { pending: 'srv:background.ban.pending', conviction: 'srv:background.ban.conviction' };
export const STEP_STATE_KEY: Record<string, string> = { open: 'srv:background.step.open', done: 'srv:background.step.done', na: 'srv:background.step.na' };
export const STEP_SET_KEY: Record<'contract' | 'office', Record<BanStepState, string>> = {
    contract: { done: 'srv:background.stepSet.contract.done', na: 'srv:background.stepSet.contract.na', open: 'srv:background.stepSet.contract.open' },
    office: { done: 'srv:background.stepSet.office.done', na: 'srv:background.stepSet.office.na', open: 'srv:background.stepSet.office.open' },
};
export const LIFT_REASON_KEY: Record<string, string> = {
    case_closed: 'srv:background.lift.case_closed', acquitted: 'srv:background.lift.acquitted', mistake: 'srv:background.lift.mistake', other: 'srv:background.lift.other',
};

export function BackgroundBadge({ status, icon, testid }: { status: BackgroundStatus; icon: string; testid?: string }) {
    const { t } = useTranslation('srv');
    return <span data-testid={testid}><Badge tone={TONE[icon] ?? 'warning'}>{t(BG_STATUS_KEY[status] ?? 'srv:background.status.missing')}</Badge></span>;
}

type T = (key: string, opts?: Record<string, unknown>) => string;
/** "vrijedi do 1.12.2027." / "novo za 20 dana (1.12.2026.)" / "isteklo 1.11.2026." / "zatraženo 9.11.2026." / "nema ga". */
export function backgroundLine(t: T, s: { Status: BackgroundStatus; NextCheckOn: string | null; DaysLeft: number | null; RequestedOn?: string | null; ConsentOn?: string | null }): string {
    if (s.Status === 'valid') return s.NextCheckOn ? t('background.line.valid', { date: formatDay(s.NextCheckOn) }) : t('background.status.valid');
    if (s.Status === 'due') return t('background.line.due', { n: s.DaysLeft ?? 0, date: formatDay(s.NextCheckOn) });
    if (s.Status === 'expired') return t('background.line.expired', { date: formatDay(s.NextCheckOn) });
    if (s.Status === 'pending') return s.RequestedOn ? t('background.line.requested', { date: formatDay(s.RequestedOn) }) : t('background.line.consented', { date: formatDay(s.ConsentOn ?? null) });
    return t('background.line.missing');
}

/** A ban's dated steps, one line each: "do 16.11.2026. · napravljeno 13.11.2026." */
function StepLine({ label, by, state, doneOn }: { label: string; by: string | null; state: BanStepState | null; doneOn: string | null }) {
    const { t } = useTranslation('srv');
    if (!state) return null;
    return (
        <div>{label}: {t('background.step.by', { date: formatDay(by) })} · <Badge tone={state === 'done' ? 'success' : state === 'na' ? 'neutral' : 'warning'}>{t(STEP_STATE_KEY[state])}</Badge>
            {state === 'done' && doneOn ? ` ${formatDay(doneOn)}` : ''}</div>
    );
}

export function BanSummary({ b }: { b: BanRow }) {
    const { t } = useTranslation('srv');
    return (
        <div data-testid={`background-ban-${String(b.BanID)}`}>
            <strong>{t('background.ban.notWithChildren', { date: formatDay(b.FromDate) })}</strong> · {t(BAN_KIND_KEY[b.Kind])}
            {b.LiftedAt ? <> · <Badge tone="neutral">{t('background.ban.lifted', { date: formatDateTime(b.LiftedAt) })}</Badge> {b.LiftReason ? t(LIFT_REASON_KEY[b.LiftReason] ?? 'srv:background.lift.other') : ''}</> : null}
            <div className="table__muted">{t('background.ban.removed', { date: formatDay(b.RemovedOn), n: b.RemovedGroups })}</div>
            {b.Kind === 'conviction' ? (
                <div className="table__muted">
                    <div>{t('background.step.removed')}: {t('background.step.by', { date: formatDay(b.RemovedBy) })} · <Badge tone="success">{t('background.step.done')}</Badge> {formatDay(b.RemovedOn)}</div>
                    <StepLine label={t('background.step.contract')} by={b.ContractBy} state={b.ContractStep} doneOn={b.ContractDoneOn} />
                    <StepLine label={t('background.step.office')} by={b.OfficeBy} state={b.OfficeStep} doneOn={b.OfficeDoneOn} />
                </div>
            ) : null}
        </div>
    );
}

const after = (set: (p: BackgroundPerson) => void, onChanged?: () => void) => (r: ApiResponse<BackgroundPerson>): ApiResponse<BackgroundPerson> => {
    if (r.success && r.data) { set(r.data); onChanged?.(); }
    return r;
};

/**
 * ONE PERSON'S POSEBNO UVJERENJE (the president; the secretary with the club's switch): the status, the checks (record one --
 * the consent, the request, the certificate "uredno", an earlier next check --, delete a mistake), the bans (the steps, the
 * lift) and, for the president, "Ne smije raditi s djecom". Opening it is a logged look.
 */
export function BackgroundPersonPanel({ clubID, userID, onChanged }: { clubID: number; userID: number; onChanged?: () => void }) {
    const { t } = useTranslation('srv');
    const svc = useBackgroundService();
    const [data, setData] = useState<BackgroundPerson | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [consent, setConsent] = useState('');
    const [requested, setRequested] = useState('');
    const [issued, setIssued] = useState('');
    const [clear, setClear] = useState(false);
    const [next, setNext] = useState('');
    const [banKind, setBanKind] = useState<'pending' | 'conviction'>('pending');
    const [banFrom, setBanFrom] = useState('');
    const [convictionOn, setConvictionOn] = useState('');
    const [liftReason, setLiftReason] = useState<(typeof BAN_LIFT_REASONS)[number]>('case_closed');
    const [removed, setRemoved] = useState<string[] | null>(null);
    const load = useCallback(async () => {
        const r = await svc.person(clubID, userID);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('background.failed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, userID]);
    useEffect(() => { void load(); }, [load]);
    const keep = after(setData, onChanged);
    const p = data?.person;
    const s = data?.status;
    const my = data?.my;
    const canWrite = Number(my?.CanWrite ?? 0) === 1;
    const canBan = Number(my?.CanBan ?? 0) === 1;
    const activeBan = (data?.bans ?? []).find((b) => Number(b.Active) === 1) ?? null;
    const checkReady = Boolean(consent || requested || issued) && (!issued || clear);
    return (
        <Panel title={t('background.panelTitle', { name: p ? `${p.Name} ${p.Surname}` : '' })} hint={t('background.panelHint')}>
            <div data-testid="background-person">
                {error ? <Notice kind="error">{error}</Notice> : null}
                {!data && !error ? <Spinner /> : null}
                {p ? <p>{rolesText(t, p.Roles) || t(WHY_KEY[p.Why] ?? 'srv:background.why.former')}{p.Groups ? ` · ${p.Groups}` : ''}
                    {p.AddedKind ? ` · ${t(ADDED_KIND_KEY[p.AddedKind] ?? 'srv:background.kind.other')}` : ''}</p> : null}
                {s ? <p data-testid={`background-person-status-${s.Status}`}><BackgroundBadge status={s.Status} icon={s.Icon} /> {backgroundLine(t, { ...s, RequestedOn: null })}</p> : null}
                {removed ? <Notice kind="success">{t('background.ban.removedNow', { groups: removed.length ? removed.join(', ') : t('background.ban.noGroups') })}</Notice> : null}

                <h4>{t('background.checksTitle')}</h4>
                {data && data.checks.length === 0 ? <EmptyState>{t('background.noChecks')}</EmptyState> : null}
                {data && data.checks.length > 0 ? (
                    <table className="table" data-testid="background-checks">
                        <thead><tr><th>{t('background.col.consent')}</th><th>{t('background.col.requested')}</th><th>{t('background.col.issued')}</th>
                            <th>{t('background.col.next')}</th><th>{t('background.col.entered')}</th><th /></tr></thead>
                        <tbody>{data.checks.map((c) => (
                            <tr key={c.BackgroundCheckID} data-testid={`background-check-${String(c.BackgroundCheckID)}`}>
                                <td>{formatDay(c.ConsentOn)}</td><td>{formatDay(c.RequestedOn)}</td>
                                <td>{c.IssuedOn ? <>{formatDay(c.IssuedOn)} · <Badge tone="success">{t('background.clear')}</Badge></> : '—'}</td>
                                <td>{formatDay(c.NextCheckOn)}</td>
                                <td>{c.EnteredByName}<div className="table__muted">{formatDateTime(c.EnteredAt)}</div></td>
                                <td>{canWrite ? (
                                    <ActionButton label={t('background.delete')} look="ghost" tone="danger" reauth testid={`background-check-delete-${String(c.BackgroundCheckID)}`}
                                        confirm={{ title: t('background.deleteTitle'), body: t('background.deleteBody') }}
                                        run={async (_w, proof) => keep(await svc.checkDelete(c.BackgroundCheckID, proof))} />
                                ) : null}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                ) : null}
                {canWrite && p ? (
                    <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'flex-end' }} data-testid="background-check-form">
                        <label>{t('background.col.consent')} <input className="input" type="date" value={consent} onChange={(e) => setConsent(e.target.value)} data-testid="background-consent" /></label>
                        <label>{t('background.col.requested')} <input className="input" type="date" value={requested} onChange={(e) => setRequested(e.target.value)} data-testid="background-requested" /></label>
                        <label>{t('background.col.issued')} <input className="input" type="date" value={issued} onChange={(e) => setIssued(e.target.value)} data-testid="background-issued" /></label>
                        {issued ? <label><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} data-testid="background-clear" /> {t('background.clearTick')}</label> : null}
                        {issued ? <label title={t('background.nextHint', { n: my?.Months ?? 12 })}>{t('background.nextShorter')} <input className="input" type="date" value={next} onChange={(e) => setNext(e.target.value)} data-testid="background-next" /></label> : null}
                        <ActionButton look="btn" reauth label={t('background.add')} disabled={!checkReady} disabledReason={issued && !clear ? t('background.notClearHint') : t('background.dayNeeded')} testid="background-check-save"
                            run={async (_w, proof) => {
                                const r = keep(await svc.checkAdd(clubID, { UserID: userID, ...(consent ? { ConsentOn: consent } : {}), ...(requested ? { RequestedOn: requested } : {}),
                                    ...(issued ? { IssuedOn: issued, Clear: clear ? 1 : 0 } : {}), ...(issued && next ? { NextCheckOn: next } : {}) }, proof));
                                if (r.success) { setConsent(''); setRequested(''); setIssued(''); setClear(false); setNext(''); }
                                return r;
                            }} />
                    </div>
                ) : null}
                {issued && !clear ? <p className="table__muted">{t('background.notClearHint')}</p> : null}

                <h4 style={{ marginTop: 16 }}>{t('background.bansTitle')}</h4>
                {data && data.bans.length === 0 ? <p className="table__muted">{t('background.noBans')}</p> : null}
                {(data?.bans ?? []).map((b) => (
                    <div key={b.BanID} style={{ marginBottom: 12 }}>
                        <BanSummary b={b} />
                        {canBan && Number(b.Active) === 1 ? (
                            <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                                {b.Kind === 'conviction' ? (['contract', 'office'] as const).map((step) => (['done', 'na', 'open'] as const)
                                    .filter((st) => st !== (step === 'contract' ? b.ContractStep : b.OfficeStep)).map((st) => (
                                        <ActionButton key={`${step}-${st}`} look="ghost" reauth label={t(STEP_SET_KEY[step][st])} testid={`background-ban-step-${step}-${st}`}
                                            run={async (_w, proof) => keep(await svc.banStep(b.BanID, { Step: step, State: st }, proof))} />
                                    ))) : null}
                                <select className="input input--select" value={liftReason} onChange={(e) => setLiftReason(e.target.value as (typeof BAN_LIFT_REASONS)[number])} data-testid="background-lift-reason">
                                    {BAN_LIFT_REASONS.map((r) => <option key={r} value={r}>{t(LIFT_REASON_KEY[r])}</option>)}
                                </select>
                                <ActionButton look="ghost" tone="danger" reauth label={t('background.lift.button')} testid={`background-ban-lift-${String(b.BanID)}`}
                                    confirm={{ title: t('background.lift.title'), body: t('background.lift.body') }}
                                    run={async (_w, proof) => keep(await svc.banLift(b.BanID, liftReason, proof))} />
                            </div>
                        ) : null}
                    </div>
                ))}
                {canBan && p && (!activeBan || activeBan.Kind === 'pending') ? (
                    <div className="formstack" style={{ marginTop: 12 }} data-testid="background-ban-form">
                        <Notice kind="warning">{t('background.ban.formHint')}</Notice>
                        <div className="formrow" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' }}>
                            <select className="input input--select" value={banKind} onChange={(e) => setBanKind(e.target.value as 'pending' | 'conviction')} data-testid="background-ban-kind">
                                {!activeBan ? <option value="pending">{t('background.ban.pending')}</option> : null}
                                <option value="conviction">{t('background.ban.conviction')}</option>
                            </select>
                            {!activeBan ? <label>{t('background.ban.from')} <input className="input" type="date" value={banFrom} onChange={(e) => setBanFrom(e.target.value)} data-testid="background-ban-from" /></label> : null}
                            {banKind === 'conviction' || activeBan ? <label>{t('background.ban.learnedOn')} <input className="input" type="date" value={convictionOn} onChange={(e) => setConvictionOn(e.target.value)} data-testid="background-ban-conviction" /></label> : null}
                            <ActionButton look="btn" tone="danger" reauth label={t('background.ban.button')} testid="background-ban-save"
                                confirm={{ title: t('background.ban.title', { name: `${p.Name} ${p.Surname}` }), body: t('background.ban.body') }}
                                run={async (_w, proof) => {
                                    const kind = activeBan ? 'conviction' : banKind;
                                    const r = keep(await svc.banCreate(clubID, { UserID: userID, Kind: kind, ...(banFrom && !activeBan ? { FromDate: banFrom } : {}),
                                        ...(kind === 'conviction' && convictionOn ? { ConvictionOn: convictionOn } : {}) }, proof));
                                    if (r.success) setRemoved((r.data?.removed ?? []).map((g) => g.Name));
                                    return r;
                                }} />
                        </div>
                    </div>
                ) : null}
                <p className="table__muted" style={{ marginTop: 8 }}>{t('background.datesOnly')}</p>
            </div>
        </Panel>
    );
}
