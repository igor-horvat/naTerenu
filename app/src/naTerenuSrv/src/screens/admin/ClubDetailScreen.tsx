import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BOARD_ROLES, parseIds, roleNeedsPassword, sportName, type ClubRole, type ClubStatus } from '@library/services/clubsService';
import type { ApiResponse } from '@library/types';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDate, formatDateTime } from '@/components/ui';
import {
    CONTRACT_KINDS, CONTRACT_STATUSES, PLAN_IDS, STATUS_STEPS, useClubsAdminService,
    type AdminClubDetail, type AdminContract, type ContractInput, type ContractKind, type ContractStatus, type PlanID,
} from '@/services/clubsAdminService';
import { isReadOnly } from '@/utils/readOnly';
import { ChecklistPanel } from '@/screens/club/ChecklistPanel';
import { ChatCountsPanel } from '@/screens/admin/ChatCountsPanel';
import { ClubExitPanel } from '@/screens/admin/ClubExitPanel';
import { SensitiveCountsPanel } from '@/screens/admin/SensitiveCountsPanel';
import { StatusBadge, dayOf, personLabel } from '../club/clubUi';

/**
 * One club for our admin (PLAN §2.5, §3.1 step 3; GET /clubs/admin/:id, audited as club.view -- never a member's data):
 *
 * - THE STATUS SWITCH: setup -> active, pause and resume, close. Each step behind a confirmation, closing behind the
 *   typed short name (closed is final), every one audited as `club.status` (the audit screen shows it).
 * - THE PLAN (free / Uprava) and what the club may use now (everything, while the beta is on).
 * - THE BOARD: the people with a board role and the pending invitations; another president or a board member by
 *   e-mail (a club that lost its president); a role taken away. Giving or taking a PRESIDENT's role asks the password.
 * - THE CONTRACT RECORD: the data processing agreement above all -- status, dates, who signed, the plan's terms, and
 *   the signed PDF (private: fetched with the session and opened in a new tab).
 * - THE ONBOARDING CHECKLIST (task 07): the same panel the board sees (ChecklistPanel), with our admin's "go active".
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ContractForm { id: number; kind: ContractKind; status: ContractStatus; signedOn: string; endedOn: string; signedBy: string; planTerms: string; notes: string }
const emptyContract = (): ContractForm => ({ id: 0, kind: 'dpa', status: 'draft', signedOn: '', endedOn: '', signedBy: '', planTerms: '', notes: '' });

export const ClubDetailScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const lang = i18n.language?.startsWith('en') ? 'en' : 'hr';
    const { clubID: raw } = useParams();
    const clubID = Number(raw);
    const location = useLocation();
    const created = (location.state ?? null) as { created?: boolean; president?: string | null; email?: string } | null;
    const svc = useClubsAdminService();
    const [data, setData] = useState<AdminClubDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [role, setRole] = useState<ClubRole>('president');
    const [inviteNote, setInviteNote] = useState<string | null>(null);
    const [contract, setContract] = useState<ContractForm | null>(null);
    const [contractNote, setContractNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [checkKey, setCheckKey] = useState(0);

    const reload = useCallback(async () => {
        if (!Number.isInteger(clubID) || clubID <= 0) return;
        setLoading(true);
        const r = await svc.clubDetail(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? null); }
        setCheckKey((k) => k + 1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void reload(); }, [reload]);

    const club = data?.club ?? null;
    useHeaderTools(club ? club.ShortName : t('menu.clubs'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(); }, disabled: loading },
    ], [loading, club?.ShortName, t], club ? `OIB ${club.Oib}` : undefined);

    const invite = async (proof: string): Promise<ApiResponse<unknown>> => {
        setInviteNote(null);
        const sent = email.trim();
        const r = await svc.roleInvite(clubID, { Email: sent, Name: name.trim() || undefined, Role: role }, proof || undefined);
        if (r.success && r.data) {
            setInviteNote(r.data.Result === 'added'
                ? t(r.data.AlreadyHad ? 'roles.invite.alreadyHad' : 'roles.invite.added', { email: sent, role: t(`roles.role.${role}`) })
                : t('roles.invite.invited', { email: sent, role: t(`roles.role.${role}`) }));
            setEmail('');
            setName('');
        }
        return r;
    };

    const editContract = (k: AdminContract): ContractForm => ({
        id: k.ContractID, kind: k.Kind, status: k.Status, signedOn: dayOf(k.SignedOn), endedOn: dayOf(k.EndedOn),
        signedBy: k.SignedByName ?? '', planTerms: k.PlanTerms ?? '', notes: k.Notes ?? '',
    });

    const saveContract = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!contract || busy || isReadOnly()) return;
        const body: ContractInput = {
            Kind: contract.kind, Status: contract.status, SignedOn: contract.signedOn || undefined, EndedOn: contract.endedOn || undefined,
            SignedByName: contract.signedBy.trim(), PlanTerms: contract.planTerms.trim(), Notes: contract.notes.trim(),
        };
        setBusy(true);
        setContractNote(null);
        const r = contract.id ? await svc.contractUpdate(clubID, contract.id, body) : await svc.contractCreate(clubID, body);
        setBusy(false);
        if (r.success) {
            setContract(null);
            setContractNote({ kind: 'success', text: t('common.saved') });
            void reload();
        } else {
            setContractNote({ kind: 'error', text: r.error ?? t('common.error') });
        }
    };

    const uploadPdf = async (contractID: number, file: File | undefined) => {
        if (!file || isReadOnly()) return;
        setBusy(true);
        setContractNote(null);
        const r = await svc.contractFileUpload(contractID, file);
        setBusy(false);
        setContractNote(r.success ? { kind: 'success', text: t('clubDetail.contracts.pdfStored') } : { kind: 'error', text: r.error ?? t('common.error') });
        if (r.success) void reload();
    };

    const openPdf = async (contractID: number) => {
        const url = await svc.contractFileUrl(contractID);
        if (!url) { setContractNote({ kind: 'error', text: t('clubDetail.contracts.pdfMissing') }); return; }
        window.open(url, '_blank', 'noopener');
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    };

    if (loading && !data) return <Spinner />;
    if (!club) return <div className="page"><Notice kind="error">{error ?? t('clubDetail.notFound')}</Notice><Link to="/admin/clubs">{t('clubDetail.back')}</Link></div>;

    const steps = STATUS_STEPS[club.Status] ?? [];
    const hasDpa = (data?.contracts ?? []).some((k) => k.Kind === 'dpa' && k.Status === 'signed');
    const presidents = (data?.roles ?? []).filter((r) => r.Role === 'president');
    const closed = club.Status === 'closed';
    const contractBlocked = contract && contract.status === 'signed' && !contract.signedOn;

    return (
        <div className="page" data-testid="admin-club">
            <p><Link to="/admin/clubs">← {t('clubDetail.back')}</Link></p>
            {error ? <Notice kind="error">{error}</Notice> : null}
            {created?.created ? (
                <Notice kind={created.president ? 'success' : 'warning'}>
                    {created.president === 'added' ? t('clubDetail.created.added', { email: created.email ?? '' })
                        : created.president === 'invited' ? t('clubDetail.created.invited', { email: created.email ?? '' })
                            : t('clubDetail.created.failed')}
                </Notice>
            ) : null}

            <Panel title={t('clubDetail.club.title')}>
                <div className="kv">
                    <KV label={t('adminClubs.form.legalName')}>{club.LegalName}</KV>
                    <KV label={t('adminClubs.form.shortName')}>{club.ShortName}</KV>
                    <KV label="OIB"><span className="mono">{club.Oib}</span></KV>
                    <KV label={t('adminClubs.form.slug')}><span className="mono">/k/{club.Slug}</span></KV>
                    <KV label={t('adminClubs.form.address')}>{[club.Address, [club.PostalCode, club.City].filter(Boolean).join(' ')].filter(Boolean).join(', ') || '—'}</KV>
                    <KV label={t('clubDetail.club.taxProfile')}>
                        {t(`legalForm.${club.LegalForm}`)} · {t(`bookkeeping.${club.Bookkeeping}`)}
                        {Number(club.InVat) === 1 ? ` · ${t('clubDetail.club.inVat')}` : ''}
                        {Number(club.ProfitTaxPayer) === 1 ? ` · ${t('clubDetail.club.profitTax')}` : ''}
                    </KV>
                    <KV label={t('clubDetail.club.contact')}>{[club.ContactEmail, club.ContactPhone, club.Website].filter(Boolean).join(' · ') || '—'}</KV>
                    <KV label={t('clubDetail.club.counts')}>
                        {t('clubDetail.club.countsValue', { bank: club.BankAccounts, seasons: club.Seasons, groups: club.Groups })}
                    </KV>
                    <KV label={t('adminClubs.col.created')}>{formatDateTime(club.CreatedAt)}</KV>
                    {/* Task 69: the sections with their sports (the reader's language) and what those switch on. */}
                    <KV label={t('adminClubs.col.sports')}>
                        <span data-testid="club-sections">
                            {(data?.sections ?? []).filter((x) => Number(x.Active) === 1)
                                .map((x) => `${sportName(x, lang)} (${t(`sports.kind.${x.Kind}`)}, ${t('structure.section.monthsValue', { n: x.MedicalMonths })})`)
                                .join(' · ') || '—'}
                        </span>
                    </KV>
                    <KV label={t('features.title')}>
                        <span data-testid="club-features">
                            {(data?.features ?? []).map((f) => `${t(`features.key.${f.Feature}.name`)}${Number(f.Task) > 0
                                ? ` (${t('features.comesWith', { n: f.Task })})` : Number(f.IsOn) === 1 ? '' : ` (${t('features.off')})`}`).join(' · ') || t('features.none')}
                        </span>
                    </KV>
                </div>
                <p className="panel__hint">{t('clubDetail.club.hint')}</p>
            </Panel>

            <Panel title={t('clubDetail.status.title')} hint={t('clubDetail.status.hint')}>
                <div className="kv">
                    <KV label={t('adminClubs.col.status')}><span data-testid="club-status"><StatusBadge status={club.Status} /></span> <span className="table__muted">{t(`clubStatus.hint.${club.Status}`)}</span></KV>
                    <KV label={t('clubDetail.status.since')}>{formatDateTime(club.StatusAt)}</KV>
                </div>
                {club.Status === 'setup' && !hasDpa ? <Notice kind="warning">{t('clubDetail.status.noDpa')}</Notice> : null}
                {closed ? <Notice kind="info">{t('clubDetail.status.closedFinal')}</Notice> : (
                    <div className="actionrow">
                        {steps.map((to: ClubStatus) => (
                            <ActionButton
                                key={to}
                                label={t(`clubDetail.status.to.${to}`)}
                                look="btn"
                                tone={to === 'closed' ? 'danger' : 'default'}
                                confirm={{
                                    title: t('clubDetail.status.confirmTitle', { club: club.ShortName, status: t(`clubStatus.${to}`) }),
                                    body: (
                                        <>
                                            {t(`clubDetail.status.what.${to}`)}
                                            {to === 'active' && !hasDpa ? <Notice kind="warning">{t('clubDetail.status.noDpa')}</Notice> : null}
                                        </>
                                    ),
                                    okLabel: t(`clubDetail.status.to.${to}`),
                                }}
                                confirmWord={to === 'closed' ? club.ShortName : undefined}
                                reauth
                                run={(_w, proof) => svc.clubStatus(clubID, to, proof)}
                                onDone={() => { void reload(); }}
                            />
                        ))}
                    </div>
                )}
                <p className="panel__hint">{t('clubDetail.status.audited')}</p>
            </Panel>

            <Panel title={t('clubDetail.plan.title')} hint={t('clubDetail.plan.hint')}>
                <div className="kv">
                    <KV label={t('clubDetail.plan.onPaper')}><span data-testid="club-plan">{t(`plans.id${String(club.PlanID)}`)}</span></KV>
                    <KV label={t('clubDetail.plan.effective')}>
                        {data?.EffectivePlanID ? t(`plans.id${String(data.EffectivePlanID)}`) : '—'}
                        {data?.EffectivePlanID && Number(data.EffectivePlanID) !== Number(club.PlanID) ? <> <Badge tone="primary">{t('clubSettings.status.beta')}</Badge></> : null}
                    </KV>
                </div>
                {!closed ? (
                    <div className="actionrow">
                        {PLAN_IDS.filter((p) => p !== Number(club.PlanID)).map((p: PlanID) => (
                            <ActionButton
                                key={p}
                                label={t('clubDetail.plan.switchTo', { plan: t(`plans.id${String(p)}`) })}
                                look="ghost"
                                confirm={{
                                    title: t('clubDetail.plan.confirmTitle', { plan: t(`plans.id${String(p)}`) }),
                                    body: t('clubDetail.plan.confirmBody', { club: club.ShortName }),
                                }}
                                reauth
                                run={(_w, proof) => svc.clubPlan(clubID, p, proof)}
                                onDone={() => { void reload(); }}
                            />
                        ))}
                    </div>
                ) : null}
            </Panel>

            {club.Status === 'requested' ? <Notice kind="info">{t('clubDetail.requestedNote')} <Link to="/admin/club-requests">{t('menu.clubRequests')}</Link></Notice> : null}
            <ChecklistPanel
                clubName={club.ShortName}
                reloadKey={`${String(clubID)}-${club.Status}-${String(data?.contracts.length ?? 0)}-${String(checkKey)}`}
                load={() => svc.clubChecklist(clubID)}
                goActive={(proof) => svc.clubStatus(clubID, 'active', proof)}
                goActiveReauth
                onChanged={() => { void reload(); }}
            />

            {/* Task 18, rule 9: our admin sees the chat's COUNTS -- never a text, a name or a conversation. */}
            {/* task 26: the closing request and the exports (never the file), confirming a closing, the support view */}
            <ClubExitPanel clubID={clubID} onClosed={() => { void reload(); }} />
            <ChatCountsPanel clubID={clubID} />
            {/* Task 20: the sensitive-data log, counts only (our admin never sees health data: PLAN §2.1, §5.8). */}
            <SensitiveCountsPanel clubID={clubID} />

            <Panel title={t('clubDetail.contracts.title')} count={data?.contracts.length ?? 0} hint={t('clubDetail.contracts.hint')}>
                {contractNote ? <Notice kind={contractNote.kind}>{contractNote.text}</Notice> : null}
                {(data?.contracts ?? []).length === 0 ? <EmptyState>{t('clubDetail.contracts.none')}</EmptyState> : (
                    <table className="table" data-testid="contracts-table">
                        <thead>
                            <tr>
                                <th>{t('clubDetail.contracts.kind')}</th><th>{t('adminClubs.col.status')}</th><th>{t('clubDetail.contracts.signedOn')}</th>
                                <th>{t('clubDetail.contracts.signedBy')}</th><th>{t('clubDetail.contracts.planTerms')}</th><th>PDF</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            {(data?.contracts ?? []).map((k) => (
                                <tr key={k.ContractID}>
                                    <td>{t(`contractKind.${k.Kind}`)}</td>
                                    <td>
                                        <Badge tone={k.Status === 'signed' ? 'success' : k.Status === 'ended' ? 'neutral' : 'warning'}>{t(`contractStatus.${k.Status}`)}</Badge>
                                        {k.EndedOn ? <span className="table__muted"> · {formatDate(k.EndedOn)}</span> : null}
                                    </td>
                                    <td>{formatDate(k.SignedOn)}</td>
                                    <td>{k.SignedByName || '—'}</td>
                                    <td>{k.PlanTerms || '—'}{k.Notes ? <div className="table__muted">{k.Notes}</div> : null}</td>
                                    <td>
                                        {Number(k.HasFile) === 1 ? (
                                            <button type="button" className="linkbtn" onClick={() => { void openPdf(k.ContractID); }} data-testid={`pdf-open-${String(k.ContractID)}`}>
                                                {k.FileName || t('clubDetail.contracts.openPdf')}
                                            </button>
                                        ) : <span className="table__muted">{t('clubDetail.contracts.noPdf')}</span>}
                                    </td>
                                    <td>
                                        <div className="actionrow actionrow--tight">
                                            <button type="button" className="btn btn--ghost" disabled={isReadOnly()} onClick={() => setContract(editContract(k))}>{t('common.edit')}</button>
                                            <label className={`btn btn--ghost${busy || isReadOnly() ? ' btn--disabled' : ''}`}>
                                                {Number(k.HasFile) === 1 ? t('clubDetail.contracts.replacePdf') : t('clubDetail.contracts.uploadPdf')}
                                                <input type="file" accept="application/pdf" hidden disabled={busy || isReadOnly()} data-testid={`pdf-file-${String(k.ContractID)}`}
                                                    onChange={(e) => { void uploadPdf(k.ContractID, e.target.files?.[0]); e.target.value = ''; }} />
                                            </label>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {!contract ? (
                    <div className="actionrow">
                        <button type="button" className="btn btn--ghost" disabled={isReadOnly()} onClick={() => setContract(emptyContract())} data-testid="contract-add">
                            {t('clubDetail.contracts.add')}
                        </button>
                    </div>
                ) : (
                    <form onSubmit={saveContract} data-testid="contract-form">
                        <h3 className="panel__subtitle">{contract.id ? t('clubDetail.contracts.editTitle') : t('clubDetail.contracts.addTitle')}</h3>
                        <div className="formgrid">
                            <Field label={t('clubDetail.contracts.kind')} htmlFor="k-kind">
                                <select id="k-kind" className="input input--select" value={contract.kind} onChange={(e) => setContract({ ...contract, kind: e.target.value as ContractKind })}>
                                    {CONTRACT_KINDS.map((k) => <option key={k} value={k}>{t(`contractKind.${k}`)}</option>)}
                                </select>
                            </Field>
                            <Field label={t('adminClubs.col.status')} htmlFor="k-status">
                                <select id="k-status" className="input input--select" value={contract.status} onChange={(e) => setContract({ ...contract, status: e.target.value as ContractStatus })}>
                                    {CONTRACT_STATUSES.map((s) => <option key={s} value={s}>{t(`contractStatus.${s}`)}</option>)}
                                </select>
                            </Field>
                            <Field label={t('clubDetail.contracts.signedOn')} htmlFor="k-signed">
                                <input id="k-signed" className="input" type="date" value={contract.signedOn} onChange={(e) => setContract({ ...contract, signedOn: e.target.value })} />
                            </Field>
                            <Field label={t('clubDetail.contracts.endedOn')} htmlFor="k-ended">
                                <input id="k-ended" className="input" type="date" value={contract.endedOn} onChange={(e) => setContract({ ...contract, endedOn: e.target.value })} />
                            </Field>
                            <Field label={t('clubDetail.contracts.signedBy')} htmlFor="k-by">
                                <input id="k-by" className="input" maxLength={100} value={contract.signedBy} onChange={(e) => setContract({ ...contract, signedBy: e.target.value })} />
                            </Field>
                            <Field label={t('clubDetail.contracts.planTerms')} htmlFor="k-terms">
                                <input id="k-terms" className="input" maxLength={500} value={contract.planTerms} onChange={(e) => setContract({ ...contract, planTerms: e.target.value })} />
                            </Field>
                            <Field label={t('clubDetail.contracts.notes')} htmlFor="k-notes">
                                <input id="k-notes" className="input" maxLength={1000} value={contract.notes} onChange={(e) => setContract({ ...contract, notes: e.target.value })} />
                            </Field>
                        </div>
                        {contractBlocked ? <Notice kind="warning">{t('clubDetail.contracts.needDate')}</Notice> : null}
                        <p className="panel__hint">{t('clubDetail.contracts.pdfAfter')}</p>
                        <div className="actionrow">
                            <button type="submit" className="btn" disabled={busy || Boolean(contractBlocked) || isReadOnly()} data-testid="contract-save">{busy ? t('common.loading') : t('common.save')}</button>
                            <button type="button" className="btn btn--ghost" onClick={() => setContract(null)}>{t('common.cancel')}</button>
                        </div>
                    </form>
                )}
            </Panel>

            <Panel title={t('clubDetail.board.title')} count={data?.roles.length ?? 0} hint={t('clubDetail.board.hint')}>
                {presidents.length === 0 && !closed ? <Notice kind="warning">{t('clubDetail.board.noPresident')}</Notice> : null}
                {(data?.roles ?? []).length === 0 ? <EmptyState>{t('roles.none')}</EmptyState> : (
                    <table className="table" data-testid="admin-roles">
                        <thead><tr><th>{t('roles.col.person')}</th><th>{t('common.role')}</th><th>{t('roles.col.from')}</th><th /></tr></thead>
                        <tbody>
                            {(data?.roles ?? []).map((r) => (
                                <tr key={r.ClubRoleID}>
                                    <td><Link to={`/users/${String(r.UserID)}`}>{personLabel(r)}</Link></td>
                                    <td>
                                        {t(`roles.role.${r.Role}`)}
                                        {parseIds(r.GroupIDs).length ? <span className="table__muted"> · {t('clubDetail.board.groupCount', { n: parseIds(r.GroupIDs).length })}</span> : null}
                                    </td>
                                    <td>{formatDate(r.FromDate)}</td>
                                    <td>
                                        <ActionButton
                                            label={t('roles.remove')}
                                            look="ghost"
                                            tone="danger"
                                            reauth={r.Role === 'president'}
                                            confirm={{
                                                title: t('roles.removeTitle'),
                                                body: t('roles.removeBody', { person: personLabel(r), role: t(`roles.role.${r.Role}`) }),
                                                okLabel: t('roles.remove'),
                                            }}
                                            run={(_w, proof) => svc.roleRemove(r.ClubRoleID, proof || undefined)}
                                            onDone={() => { void reload(); }}
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}

                {(data?.invites ?? []).length > 0 ? (
                    <>
                        <h3 className="panel__subtitle">{t('roles.invitesTitle')}</h3>
                        <table className="table" data-testid="admin-invites">
                            <thead><tr><th>{t('common.email')}</th><th>{t('common.role')}</th><th>{t('roles.col.expires')}</th><th /></tr></thead>
                            <tbody>
                                {(data?.invites ?? []).map((i) => (
                                    <tr key={i.InviteID}>
                                        <td>{i.Name ? `${i.Name} <${i.Email}>` : i.Email}</td>
                                        <td>{t(`roles.role.${i.Role}`)}</td>
                                        <td>{formatDate(i.ExpiresAt)}</td>
                                        <td>
                                            <ActionButton
                                                label={t('roles.revoke')}
                                                look="ghost"
                                                tone="danger"
                                                confirm={{ title: t('roles.revokeTitle'), body: t('roles.revokeBody', { email: i.Email }), okLabel: t('roles.revoke') }}
                                                run={() => svc.inviteRevoke(i.InviteID)}
                                                onDone={() => { void reload(); }}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </>
                ) : null}

                {!closed && club.Status !== 'paused' ? (
                    <>
                        <h3 className="panel__subtitle">{t('clubDetail.board.inviteTitle')}</h3>
                        {inviteNote ? <Notice kind="success">{inviteNote}</Notice> : null}
                        <div className="formgrid">
                            <Field label={t('common.email')} htmlFor="ai-email">
                                <input id="ai-email" className="input" type="email" maxLength={100} value={email} onChange={(e) => setEmail(e.target.value)} />
                            </Field>
                            <Field label={t('roles.invite.name')} htmlFor="ai-name">
                                <input id="ai-name" className="input" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                            </Field>
                            <Field label={t('common.role')} htmlFor="ai-role">
                                <select id="ai-role" className="input input--select" value={role} onChange={(e) => setRole(e.target.value as ClubRole)}>
                                    {BOARD_ROLES.map((r) => <option key={r} value={r}>{t(`roles.role.${r}`)}</option>)}
                                </select>
                            </Field>
                        </div>
                        <p className="panel__hint">{t('clubDetail.board.inviteHint')}</p>
                        <div className="actionrow">
                            <ActionButton
                                label={t('roles.invite.send')}
                                look="btn"
                                reauth={roleNeedsPassword(role)}
                                confirm={roleNeedsPassword(role) ? {
                                    title: role === 'president' ? t('roles.invite.presidentTitle') : t('roles.invite.boardTitle', { role: t(`roles.role.${role}`) }),
                                    body: t(`roles.invite.${role}Body`, { email: email.trim() }),
                                    okLabel: t('roles.invite.send'),
                                } : undefined}
                                disabled={!EMAIL_RE.test(email.trim())}
                                disabledReason={t('roles.invite.needEmail')}
                                run={(_w, proof) => invite(proof)}
                                onDone={() => { void reload(); }}
                            />
                        </div>
                    </>
                ) : null}
            </Panel>
        </div>
    );
};
