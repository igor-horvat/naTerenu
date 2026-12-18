import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCoachesService, type CoachesList } from '@library/services/backgroundService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Notice, Panel, Spinner, Stat, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { CoachProfilePanel, FIELD_KEY, fieldValue, rolesText, warningText } from './coachesUi';
import { UpravaNav } from './medicalUi';

/**
 * UPRAVA › TRENERI (/club/board/coaches; PLAN §4.12, §2.5 "Uprava (…, coaches, …)"; task 21), the president and the secretary
 * -- an (Uprava) feature (the API asks ClubEffectivePlanGet): THE FOUR WARNINGS per group (no criminal-record check for a coach
 * or team manager of a group with minors; a level 1 coach alone with under-16s; not in the Registar stručnih kadrova; a
 * licence running out within 60 days) -- THEY BLOCK NOTHING --, the coaches with their level, register, licence and contract, the
 * coaches' open proposals (accept / refuse), the groups with minors. A row opens THE COACH'S PANEL below (the profile's form).
 * The criminal-record certificates themselves are Posebna uvjerenja (the president's): here only "a check is on file: no".
 */
export const CoachesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useCoachesService();
    const clubID = club?.ClubID ?? 0;
    const [data, setData] = useState<CoachesList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState<number | null>(null);

    const load = useCallback(async () => {
        if (!clubID) return;
        const r = await svc.list(clubID);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('coaches.failed')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void load(); }, [load]);
    const c = data?.counts;

    return (
        <div className="page" data-testid="coaches-screen">
            <UpravaNav />
            {error ? <div data-testid="coaches-error"><Notice kind="error">{error}</Notice></div> : null}
            {!data && !error ? <Spinner /> : null}
            {c ? (
                <div className="statgrid" data-testid="coaches-counts">
                    <Stat label={t('coaches.count.coaches')} value={c.Coaches} />
                    <Stat label={t('coaches.count.warnings')} value={<span data-testid="coaches-count-warnings">{c.Warnings}</span>} />
                    <Stat label={t('coaches.count.proposals')} value={c.Proposals} />
                </div>
            ) : null}
            {data ? (
                <Panel title={t('coaches.warningsTitle')} count={data.warnings.length} hint={t('coaches.warningsHint')}>
                    {data.warnings.length === 0 ? <EmptyState>{t('coaches.noWarnings')}</EmptyState> : (
                        <table className="table" data-testid="coaches-warnings">
                            <thead><tr><th>{t('coaches.col.group')}</th><th>{t('coaches.col.coach')}</th><th>{t('coaches.col.warning')}</th></tr></thead>
                            <tbody>{data.warnings.map((w, i) => (
                                <tr key={`${w.Kind}-${String(w.UserID)}-${String(w.GroupID)}-${String(i)}`} data-testid={`coaches-warning-${w.Kind}-${String(w.UserID)}-${String(w.GroupID)}`}>
                                    <td>{w.GroupName ?? '—'}</td><td>{`${w.Name ?? ''} ${w.Surname ?? ''}`}</td>
                                    <td><Badge tone={w.Kind === 'noCheck' || w.Kind === 'level1Alone' ? 'danger' : 'warning'}>{warningText(t, w)}</Badge></td>
                                </tr>
                            ))}</tbody>
                        </table>
                    )}
                </Panel>
            ) : null}
            {data && data.proposals.length ? (
                <Panel title={t('coaches.proposalsTitle')} count={data.proposals.length} hint={t('coaches.proposalsHint')}>
                    <table className="table" data-testid="coaches-proposals">
                        <thead><tr><th>{t('coaches.col.coach')}</th><th>{t('coaches.col.proposal')}</th><th>{t('coaches.col.when')}</th><th /></tr></thead>
                        <tbody>{data.proposals.map((p) => (
                            <tr key={p.ProposalID} data-testid={`coaches-proposal-${String(p.ProposalID)}`}>
                                <td>{`${p.Name ?? ''} ${p.Surname ?? ''}`}</td>
                                <td>{Object.entries(p.Changes ?? {}).map(([k, v]) => `${t(FIELD_KEY[k] ?? k)}: ${fieldValue(t, k, v)}`).join('; ')}</td>
                                <td>{formatDateTime(p.CreatedAt)}</td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                    <ActionButton look="btn" label={t('coaches.accept')} testid={`coaches-proposal-accept-${String(p.ProposalID)}`} disabled={Number(data.my.CanWrite) !== 1}
                                        run={() => svc.decide(p.ProposalID, true)} onDone={() => { void load(); }} />
                                    <ActionButton look="ghost" tone="danger" label={t('coaches.refuse')} testid={`coaches-proposal-refuse-${String(p.ProposalID)}`} disabled={Number(data.my.CanWrite) !== 1}
                                        confirm={{ title: t('coaches.refuseTitle'), body: t('coaches.refuseBody') }}
                                        run={() => svc.decide(p.ProposalID, false)} onDone={() => { void load(); }} />
                                </td>
                            </tr>
                        ))}</tbody>
                    </table>
                </Panel>
            ) : null}
            {data ? (
                <Panel title={t('coaches.title')} count={data.coaches.length} hint={t('coaches.hint')}>
                    {data.coaches.length === 0 ? <EmptyState>{t('coaches.none')}</EmptyState> : (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="table" data-testid="coaches-table">
                                <thead><tr><th>{t('coaches.col.coach')}</th><th>{t('coaches.col.groups')}</th><th>{t('coaches.field.Level')}</th><th>{t('coaches.col.register')}</th>
                                    <th>{t('coaches.col.licence')}</th><th>{t('coaches.field.HasContract')}</th><th>{t('coaches.col.warnings')}</th></tr></thead>
                                <tbody>{data.coaches.map((r) => (
                                    <tr key={r.UserID} className="table__row--click" onClick={() => setOpen(r.UserID)} data-testid={`coaches-row-${String(r.UserID)}`}>
                                        <td>{`${r.Surname} ${r.Name}`}<div className="table__muted">{rolesText(t, r.Roles)}</div></td>
                                        <td>{r.Groups || '—'}</td>
                                        <td>{r.Level ?? '—'}{Number(r.Pedagogical) === 1 ? <div className="table__muted">{t('coaches.pedagogicalShort')}</div> : null}</td>
                                        <td>{r.InRegister === null || r.InRegister === undefined ? <Badge tone="warning">{t('coaches.notEntered')}</Badge>
                                            : Number(r.InRegister) === 1 ? (r.RegisterNumber || t('common.yes')) : <Badge tone="danger">{t('common.no')}</Badge>}</td>
                                        <td>{r.LicenceValidUntil ? `${r.LicenceNumber ?? ''} ${t('coaches.until', { date: fieldValue(t, 'LicenceValidUntil', r.LicenceValidUntil) })}` : '—'}</td>
                                        <td>{Number(r.HasContract) === 1 ? fieldValue(t, 'ContractFrom', r.ContractFrom) : t('common.no')}</td>
                                        <td>{r.Warnings > 0 ? <Badge tone="warning">{r.Warnings}</Badge> : '—'}{r.OpenProposalID ? <div><Badge tone="primary">{t('coaches.proposed')}</Badge></div> : null}</td>
                                    </tr>
                                ))}</tbody>
                            </table>
                        </div>
                    )}
                </Panel>
            ) : null}
            {data && data.groups.length ? (
                <Panel title={t('coaches.groupsTitle')} hint={t('coaches.groupsHint')}>
                    <table className="table" data-testid="coaches-groups">
                        <thead><tr><th>{t('coaches.col.group')}</th><th>{t('coaches.col.minors')}</th><th>{t('coaches.col.coaches')}</th></tr></thead>
                        <tbody>{data.groups.map((g) => (
                            <tr key={g.GroupID}><td>{g.Name}</td>
                                <td>{Number(g.Under16) === 1 ? t('coaches.under16') : Number(g.Minors) === 1 ? t('coaches.minors') : t('coaches.adults')}</td>
                                <td>{g.Coaches || '—'}</td></tr>
                        ))}</tbody>
                    </table>
                </Panel>
            ) : null}
            {open ? <CoachProfilePanel key={open} clubID={clubID} userID={open} onChanged={() => { void load(); }} /> : null}
        </div>
    );
};
