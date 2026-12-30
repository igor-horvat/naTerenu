import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ClubRequestStatus } from '@library/services/clubRequestsService';
import { offeredBy, sportName } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, KV, Notice, Panel, Spinner, formatDate, formatDateTime } from '@/components/ui';
import { useClubsAdminService, type AdminRequestDetail, type AdminRequestRow, type RequestApproved } from '@/services/clubsAdminService';

/**
 * Zahtjevi klubova (PLAN §2.5, §3.1 step 3; task 07), our admin's: the list (the waiting ones first) and one request
 * with WHAT WAS TYPED BESIDE THE REGISTER'S DATA. Approve or refuse with a reason; both are audited by the API.
 *
 * APPROVAL NEEDS THE SIGNED DPA: the contract record with its PDF is added on the club's page (the same panel as for
 * every club); until it is there the button is off and says why (the API refuses with 117024 regardless). Approval
 * makes the club `setup`, gives the asker their role and invites the president when it is somebody else. Checking
 * that the asker belongs to the club is done BY HAND (the public Registar udruga names who represents it).
 */
const STATUS_KEY: Record<ClubRequestStatus, string> = {
    open: 'clubRequests.status.open', approved: 'clubRequests.status.approved', refused: 'clubRequests.status.refused', withdrawn: 'clubRequests.status.withdrawn',
};
const STATUS_TONE: Record<ClubRequestStatus, 'warning' | 'success' | 'danger' | 'neutral'> = { open: 'warning', approved: 'success', refused: 'danger', withdrawn: 'neutral' };
const ROLE_KEY: Record<string, string> = { president: 'roles.role.president', treasurer: 'roles.role.treasurer', secretary: 'roles.role.secretary' };
const FILTERS: ReadonlyArray<'' | ClubRequestStatus> = ['open', '', 'approved', 'refused'];
const FILTER_KEY: Record<string, string> = { '': 'common.all', open: 'clubRequests.status.open', approved: 'clubRequests.status.approved', refused: 'clubRequests.status.refused' };

const RequestBadge: React.FC<{ status: ClubRequestStatus }> = ({ status }) => {
    const { t } = useTranslation('srv');
    return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{t(STATUS_KEY[status] ?? 'clubRequests.status.open')}</Badge>;
};

export const ClubRequestsScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const svc = useClubsAdminService();
    const navigate = useNavigate();
    const [filter, setFilter] = useState<'' | ClubRequestStatus>('open');
    const [rows, setRows] = useState<AdminRequestRow[] | null>(null);
    const [open, setOpen] = useState(0);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async () => {
        const r = await svc.requests(filter);
        if (r.success && r.data) { setRows(r.data.rows); setOpen(r.data.Open); setError(null); } else { setRows([]); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filter]);
    useEffect(() => { void reload(); }, [reload]);

    useHeaderTools(t('staffMenu.clubRequests'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(); } },
    ], [reload, t]);

    return (
        <div className="page" data-testid="club-requests">
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('clubRequests.list.title')} count={open} hint={t('clubRequests.list.hint')}>
                <div className="formrow">
                    {FILTERS.map((f) => (
                        <button key={f || 'all'} type="button" className={`btn ${filter === f ? '' : 'btn--ghost'}`} onClick={() => setFilter(f)} data-testid={`req-filter-${f || 'all'}`}>
                            {t(FILTER_KEY[f])}
                        </button>
                    ))}
                </div>
                {rows === null ? <Spinner /> : rows.length === 0 ? <EmptyState>{t('clubRequests.list.none')}</EmptyState> : (
                    <table className="table" data-testid="requests-table">
                        <thead>
                            <tr><th>{t('clubRequests.col.club')}</th><th>OIB</th><th>{t('clubRequests.col.asker')}</th><th>{t('clubRequests.col.role')}</th>
                                <th>{t('adminClubs.col.sports')}</th><th>{t('clubRequests.col.register')}</th><th>{t('clubRequests.col.dpa')}</th><th>{t('common.status')}</th><th>{t('clubRequests.col.sent')}</th></tr>
                        </thead>
                        <tbody>
                            {rows.map((r) => (
                                <tr key={r.RequestID} className="table__row--link" onClick={() => navigate(`/admin/club-requests/${String(r.RequestID)}`)} data-testid={`request-${String(r.RequestID)}`}>
                                    <td><Link to={`/admin/club-requests/${String(r.RequestID)}`} onClick={(e) => e.stopPropagation()}>{r.ShortName}</Link><div className="table__muted">{r.City || ''}</div></td>
                                    <td className="mono">{r.Oib}</td>
                                    <td>{r.AskerName || '—'}<div className="table__muted">{r.AskerEmail}</div></td>
                                    <td>{t(ROLE_KEY[r.RoleClaimed] ?? 'roles.role.president')}</td>
                                    <td data-testid={`request-sports-${String(r.RequestID)}`}>{(i18n.language?.startsWith('en') ? r.SportsEn : r.SportsHr) || '—'}</td>
                                    <td>{Number(r.InRegistry) === 1 ? <Badge tone="success">{t('clubRequests.inRegister')}</Badge> : <Badge tone="warning">{t('clubRequests.notInRegister')}</Badge>}</td>
                                    <td>{r.Status === 'open' ? (Number(r.HasDpa) === 1 ? t('common.yes') : t('common.no')) : '—'}</td>
                                    <td><RequestBadge status={r.Status} /></td>
                                    <td>{formatDate(r.CreatedAt)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>
        </div>
    );
};

/** One compared field: what was typed, what the register says, and whether they differ. */
const Compare: React.FC<{ label: string; typed: string; register: string | null }> = ({ label, typed, register }) => {
    const differs = register !== null && register.trim().toLowerCase() !== typed.trim().toLowerCase();
    return (
        <tr data-differs={differs ? '1' : '0'}>
            <th scope="row">{label}</th>
            <td>{typed || '—'}</td>
            <td>{register === null ? '—' : (register || '—')}{differs ? <> <Badge tone="warning">≠</Badge></> : null}</td>
        </tr>
    );
};

export const ClubRequestDetailScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const lang = i18n.language?.startsWith('en') ? 'en' : 'hr';
    const { requestID: raw } = useParams();
    const requestID = Number(raw);
    const svc = useClubsAdminService();
    const [data, setData] = useState<AdminRequestDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [reason, setReason] = useState('');
    const [done, setDone] = useState<RequestApproved | null>(null);

    const reload = useCallback(async () => {
        if (!Number.isInteger(requestID) || requestID <= 0) { setLoading(false); return; }
        setLoading(true);
        const r = await svc.request(requestID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestID]);
    useEffect(() => { void reload(); }, [reload]);

    const q = data?.request ?? null;
    useHeaderTools(t('staffMenu.clubRequests'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(); }, disabled: loading },
    ], [loading, reload, t], q?.ShortName);

    if (loading && !data) return <Spinner />;
    if (!q) return <div className="page"><Notice kind="error">{error ?? t('clubRequests.notFound')}</Notice><Link to="/admin/club-requests">{t('clubRequests.back')}</Link></div>;

    const reg = data?.registry ?? null;
    const dpa = (data?.contracts ?? []).find((k) => k.Kind === 'dpa' && k.Status === 'signed' && Number(k.HasFile) === 1) ?? null;
    const isOpen = q.Status === 'open';
    const regAddress = reg ? [reg.Address, [reg.PostalCode, reg.City].filter(Boolean).join(' ')].filter(Boolean).join(', ') : null;
    const president = done?.President;

    return (
        <div className="page" data-testid="club-request">
            <p><Link to="/admin/club-requests">← {t('clubRequests.back')}</Link></p>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {done ? (
                <Notice kind={president === null ? 'warning' : 'success'}>
                    <span data-testid="request-approved">
                        {t('clubRequests.approved.done')}{' '}
                        {president === 'asker' ? t('clubRequests.approved.askerPresident')
                            : president === null ? t('clubRequests.approved.presidentFailed')
                                : president?.Result === 'added' ? t('clubRequests.approved.presidentAdded') : t('clubRequests.approved.presidentInvited')}
                    </span>
                    {(done.sections ?? []).length > 0 ? (
                        <span data-testid="request-sections">{' '}{t('clubRequests.approved.sections', { list: (done.sections ?? []).map((x) => x.Sport).join(', ') })}</span>
                    ) : null}
                </Notice>
            ) : null}

            <Panel title={t('clubRequests.detail.title')}>
                <div className="kv">
                    <KV label={t('common.status')}><span data-testid="request-status"><RequestBadge status={q.Status} /></span></KV>
                    <KV label={t('clubRequests.col.sent')}>{formatDateTime(q.CreatedAt)}</KV>
                    <KV label={t('clubRequests.col.asker')}>{q.AskerName || '—'} · {q.AskerEmail || '—'}{q.AskerPhone ? ` · ${q.AskerPhone}` : ''}</KV>
                    <KV label={t('clubRequests.detail.roleClaimed')}>{t(ROLE_KEY[q.RoleClaimed] ?? 'roles.role.president')}</KV>
                    {q.RoleClaimed !== 'president' ? <KV label={t('clubRequests.detail.president')}>{[q.PresidentName, q.PresidentEmail].filter(Boolean).join(' · ') || '—'}</KV> : null}
                    {/* Task 69: the sports asked for; the approval makes a section of each with the sport's default interval. */}
                    <KV label={t('adminClubs.col.sports')}>
                        <span data-testid="request-sports">
                            {(data?.sports ?? []).map((x) => `${sportName(x, lang)} (${t(`sports.kind.${x.Kind}`)}, ${t('structure.section.monthsValue', { n: x.MedicalMonths })})`).join(' · ') || '—'}
                        </span>
                        {(data?.sports ?? []).length > 0 ? (
                            <div className="table__muted" data-testid="request-features">
                                {offeredBy((data?.sports ?? []).map((x) => x.Kind)).map((k) => t(`features.key.${k}.name`)).join(', ') || t('sports.basic')}
                            </div>
                        ) : null}
                    </KV>
                    {q.Note ? <KV label={t('clubRequests.detail.note')}>{q.Note}</KV> : null}
                    {q.Status !== 'open' ? <KV label={t('clubRequests.detail.decided')}>{formatDateTime(q.DecidedAt)}{q.DecidedBy ? ` · ${q.DecidedBy}` : ''}</KV> : null}
                    {q.Status === 'refused' ? <KV label={t('clubRequests.detail.reason')}>{q.RefuseReason}</KV> : null}
                    {q.ClubID ? <KV label={t('clubRequests.col.club')}><Link to={`/admin/clubs/${String(q.ClubID)}`}>{t('clubRequests.detail.openClub')}</Link></KV> : null}
                </div>
                <p className="panel__hint">{t('clubRequests.detail.checkByHand')}</p>
            </Panel>

            <Panel title={t('clubRequests.compare.title')} hint={t('clubRequests.compare.hint')}>
                {reg ? (reg.Status === 'gone' ? <Notice kind="warning">{t('clubRequests.compare.gone')}</Notice> : null)
                    : <Notice kind="warning"><span data-testid="request-not-in-register">{t('clubRequests.compare.notFound')}</span></Notice>}
                <table className="table" data-testid="request-compare">
                    <thead><tr><th /><th>{t('clubRequests.compare.typed')}</th><th>{t('clubRequests.compare.register')}</th></tr></thead>
                    <tbody>
                        <Compare label="OIB" typed={q.Oib} register={reg ? reg.Oib : null} />
                        <Compare label={t('adminClubs.form.legalName')} typed={q.LegalName} register={reg ? reg.Name : null} />
                        <Compare label={t('adminClubs.form.address')} typed={[q.Address, [q.PostalCode, q.City].filter(Boolean).join(' ')].filter(Boolean).join(', ')} register={regAddress} />
                        <Compare label={t('clubSettings.field.RnoNumber')} typed={q.RnoNumber} register={reg ? reg.RnoNumber : null} />
                        <Compare label={t('clubSettings.tax.legalForm')} typed={t(`legalForm.${q.LegalForm}`)} register={reg ? (reg.LegalFormKey ? t(`legalForm.${reg.LegalFormKey}`) : reg.LegalForm) : null} />
                    </tbody>
                </table>
                <div className="kv">
                    <KV label={t('adminClubs.form.shortName')}>{q.ShortName}{q.Slug ? <span className="table__muted"> · /k/{q.Slug}</span> : null}</KV>
                    <KV label={t('clubDetail.club.taxProfile')}>
                        {t(`legalForm.${q.LegalForm}`)} · {t(`bookkeeping.${q.Bookkeeping}`)}
                        {Number(q.InVat) === 1 ? ` · ${t('clubDetail.club.inVat')}` : ''}
                        {Number(q.ProfitTaxPayer) === 1 ? ` · ${t('clubDetail.club.profitTax')}` : ''}
                    </KV>
                    <KV label={t('clubSettings.field.FoundedYear')}>{q.FoundedYear ?? '—'}</KV>
                </div>
            </Panel>

            {isOpen ? (
                <Panel title={t('clubRequests.decide.title')} hint={t('clubRequests.decide.hint')}>
                    <div className="kv">
                        <KV label={t('clubRequests.decide.dpa')}>
                            <span data-testid="request-dpa">{dpa ? `${t('common.yes')} · ${formatDate(dpa.SignedOn)}${dpa.SignedByName ? ` · ${dpa.SignedByName}` : ''}` : t('common.no')}</span>
                        </KV>
                    </div>
                    {!dpa ? (
                        <Notice kind="warning">
                            {t('clubRequests.decide.noDpa')}{' '}
                            {q.ClubID ? <Link to={`/admin/clubs/${String(q.ClubID)}`}>{t('clubRequests.decide.addDpa')}</Link> : null}
                        </Notice>
                    ) : null}
                    <div className="actionrow">
                        <ActionButton
                            label={t('clubRequests.decide.approve')}
                            look="btn"
                            disabled={!dpa}
                            disabledReason={!dpa ? t('clubRequests.decide.noDpa') : undefined}
                            confirm={{
                                title: t('clubRequests.decide.approveTitle', { club: q.ShortName }),
                                body: q.RoleClaimed === 'president'
                                    ? t('clubRequests.decide.approveBodyPresident', { name: q.AskerName || q.AskerEmail })
                                    : t('clubRequests.decide.approveBodyOther', { name: q.AskerName || q.AskerEmail, role: t(ROLE_KEY[q.RoleClaimed] ?? 'roles.role.president'), email: q.PresidentEmail }),
                                okLabel: t('clubRequests.decide.approve'),
                            }}
                            reauth
                            run={async (_w, proof) => {
                                const r = await svc.requestApprove(requestID, proof);
                                if (r.success && r.data) setDone(r.data);
                                return r;
                            }}
                            onDone={() => { void reload(); }}
                        />
                    </div>
                    <h3 className="panel__subtitle">{t('clubRequests.decide.refuseTitle')}</h3>
                    <textarea className="input" rows={3} maxLength={500} value={reason} placeholder={t('clubRequests.decide.reasonPlaceholder')}
                        aria-label={t('clubRequests.detail.reason')} onChange={(e) => setReason(e.target.value)} data-testid="request-reason" />
                    <div className="actionrow">
                        <ActionButton
                            label={t('clubRequests.decide.refuse')}
                            look="btn"
                            tone="danger"
                            disabled={!reason.trim()}
                            disabledReason={!reason.trim() ? t('clubRequests.decide.reasonNeeded') : undefined}
                            confirm={{
                                title: t('clubRequests.decide.refuseConfirm', { club: q.ShortName }),
                                body: t('clubRequests.decide.refuseBody'),
                                okLabel: t('clubRequests.decide.refuse'),
                            }}
                            run={() => svc.requestRefuse(requestID, reason.trim())}
                            onDone={() => { setReason(''); void reload(); }}
                        />
                    </div>
                    <p className="panel__hint">{t('clubRequests.decide.audited')}</p>
                </Panel>
            ) : null}

            {(data?.others.length ?? 0) > 0 ? (
                <Panel title={t('clubRequests.others.title')} count={data?.others.length}>
                    <table className="table">
                        <tbody>
                            {data?.others.map((o) => (
                                <tr key={o.RequestID}>
                                    <td><Link to={`/admin/club-requests/${String(o.RequestID)}`}>#{o.RequestID}</Link></td>
                                    <td><RequestBadge status={o.Status} /></td><td>{formatDate(o.CreatedAt)}</td><td>{o.RefuseReason || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Panel>
            ) : null}
        </div>
    );
};
