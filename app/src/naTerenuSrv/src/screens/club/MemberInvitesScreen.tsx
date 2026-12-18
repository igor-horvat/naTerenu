import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    CLAIM_FILTERS, useMembersService,
    type ClaimFilter, type InviteBatchResult, type InvitePreview, type MemberInviteRow, type MemberInvitesList, type MemberRow, type MembersList,
} from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, EmptyState, KV, Notice, Panel, Spinner, formatDate, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { useMembersFileService } from '@/services/membersFileService';
import {
    CLAIM_FILTER_KEY, ClaimBadge, INVITE_RELATION_KEY, INVITE_STATUS_KEY, INVITE_STATUS_TONE, SKIP_KEY, guardiansText,
} from './claimsUi';
import { fullName, today } from './membersUi';

/**
 * Članovi → Pozivnice (/club/members/invites; PLAN §3.2, §3.1 step 9; task 10), for the president and the secretary:
 * how the club's member records get tied to parents and members.
 *
 *   - the club's CURRENT members with their state (not invited / invited / a letter with a code / claimed), picked
 *     with checkboxes, and two actions on the picked ones: INVITATIONS BY E-MAIL (to the guardian's address on the
 *     record; the API says whom it skipped and why) and LETTERS WITH A CODE as a PDF (for those with no e-mail);
 *   - "what parents will get": the mail and a sample letter code, with the counts; nothing is sent, and looking turns
 *     the onboarding checklist's "preview" line green;
 *   - the club's invitations with their status and "revoke".
 *
 * IN SETUP NOTHING REACHES PARENTS: the API only prepares the invitations (`Prepared`) and sends them when the club
 * becomes active. Every letters PDF makes NEW codes and kills the old ones of those members: the confirmation says so.
 */
const FILTERS: ReadonlyArray<ClaimFilter | ''> = ['', ...CLAIM_FILTERS];

export const MemberInvitesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useMembersService();
    const files = useMembersFileService();
    const navigate = useNavigate();
    const clubID = club?.ClubID ?? 0;

    const [claim, setClaim] = useState<ClaimFilter | ''>('');
    const [members, setMembers] = useState<MembersList | null>(null);
    const [membersLoading, setMembersLoading] = useState(false);
    const [membersError, setMembersError] = useState<string | null>(null);
    const [picked, setPicked] = useState<number[]>([]);

    const [invites, setInvites] = useState<MemberInvitesList | null>(null);
    const [invitesLoading, setInvitesLoading] = useState(false);
    const [invitesError, setInvitesError] = useState<string | null>(null);

    const [batch, setBatch] = useState<InviteBatchResult | null>(null);
    const [lettersNote, setLettersNote] = useState<string | null>(null);
    const [preview, setPreview] = useState<InvitePreview | null>(null);
    const [previewBusy, setPreviewBusy] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);

    // Only the newest answer counts: a slow list must not overwrite a later filter's.
    const asked = useRef(0);
    const loadMembers = useCallback(async () => {
        if (!clubID) return;
        const mine = ++asked.current;
        setMembersLoading(true);
        const r = await svc.list(clubID, { Status: 'active', Claim: claim });
        if (mine !== asked.current) return;
        setMembersLoading(false);
        if (r.success && r.data) { setMembers(r.data); setMembersError(null); } else { setMembers(null); setMembersError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, claim]);
    const loadInvites = useCallback(async () => {
        if (!clubID) return;
        setInvitesLoading(true);
        const r = await svc.invitesList(clubID);
        setInvitesLoading(false);
        if (r.success && r.data) { setInvites(r.data); setInvitesError(null); } else { setInvites(null); setInvitesError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void loadMembers(); }, [loadMembers]);
    useEffect(() => { void loadInvites(); }, [loadInvites]);
    // Another club picked in the header: nothing of the old one stays.
    useEffect(() => { setPicked([]); setBatch(null); setLettersNote(null); setPreview(null); setPreviewError(null); }, [clubID]);

    const reloadAll = () => { void loadMembers(); void loadInvites(); };

    useHeaderTools(t('claims.invites.title'), [
        { id: 'back', label: t('members.page.back'), icon: '‹', onClick: () => navigate('/club/members') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: reloadAll, disabled: membersLoading || invitesLoading },
    ], [membersLoading, invitesLoading, t, clubID, claim], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;

    const frozen = club.Status === 'closed' || club.Status === 'paused';
    const canEdit = !frozen && Number(members?.my?.CanEdit ?? 0) === 1;
    const rows = members?.members ?? [];
    // What is picked AND shown: a filter change never sends somebody who is no longer on the screen.
    const chosen = rows.filter((m) => picked.includes(m.MemberID)).map((m) => m.MemberID);
    const allShown = rows.length > 0 && chosen.length === rows.length;
    const prepared = Number(invites?.summary?.Prepared ?? 0) === 1;

    const toggle = (m: MemberRow) => setPicked((p) => (p.includes(m.MemberID) ? p.filter((id) => id !== m.MemberID) : [...p, m.MemberID]));
    const toggleAll = () => setPicked(allShown ? [] : rows.map((m) => m.MemberID));

    const showPreview = async () => {
        if (previewBusy) return;
        setPreviewBusy(true);
        const r = await svc.invitePreview(clubID, true);
        setPreviewBusy(false);
        if (r.success && r.data) { setPreview(r.data); setPreviewError(null); } else { setPreview(null); setPreviewError(r.error ?? t('common.error')); }
    };

    const skipped = (batch?.results ?? []).filter((r) => r.Skip !== '');

    const inviteColumns: Array<Column<MemberInviteRow>> = [
        {
            key: 'member', header: t('claims.col.member'), sortValue: (i) => `${i.MemberSurname ?? ''} ${i.MemberName ?? ''}`.trim().toLowerCase(),
            render: (i) => {
                const name = fullName({ Name: i.MemberName, Surname: i.MemberSurname }) || '—';
                return i.MemberID ? <Link to={`/club/members/${String(i.MemberID)}`} className="table__link">{name}</Link> : name;
            },
        },
        {
            key: 'email', header: t('common.email'), sortValue: (i) => i.Email.toLowerCase(),
            render: (i) => (<>{i.Email}{i.Name ? <div className="table__muted">{i.Name}</div> : null}</>),
        },
        {
            key: 'relation', header: t('members.form.relation'), sortValue: (i) => i.Relation,
            render: (i) => (INVITE_RELATION_KEY[i.Relation] ? t(INVITE_RELATION_KEY[i.Relation]) : i.Relation),
        },
        {
            key: 'status', header: t('common.status'), sortValue: (i) => i.Status,
            render: (i) => <Badge tone={INVITE_STATUS_TONE[i.Status] ?? 'neutral'}>{INVITE_STATUS_KEY[i.Status] ? t(INVITE_STATUS_KEY[i.Status]) : i.Status}</Badge>,
        },
        { key: 'sent', header: t('claims.invites.col.sent'), sortValue: (i) => i.SentAt ?? '', render: (i) => formatDateTime(i.SentAt) },
        { key: 'expires', header: t('claims.invites.col.expires'), sortValue: (i) => i.ExpiresAt ?? '', render: (i) => formatDate(i.ExpiresAt) },
        { key: 'by', header: t('claims.invites.col.by'), sortValue: (i) => i.InvitedByName ?? '', render: (i) => i.InvitedByName || '—' },
        {
            key: 'actions', header: '',
            render: (i) => (canEdit && (i.Status === 'queued' || i.Status === 'pending') ? (
                <ActionButton
                    label={t('claims.revoke')}
                    tone="danger"
                    testid={`invites-revoke-${String(i.InviteID)}`}
                    confirm={{ title: t('claims.revokeTitle', { email: i.Email }), body: t('claims.revokeBody'), okLabel: t('claims.revoke') }}
                    run={() => svc.inviteRevoke(i.InviteID)}
                    onDone={reloadAll}
                />
            ) : null),
        },
    ];

    return (
        <div className="page" data-testid="invites-screen">
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {prepared ? <div data-testid="invites-prepared"><Notice kind="info">{t('claims.invites.preparedNote')}</Notice></div> : null}

            <Panel title={t('claims.invites.membersTitle')} count={members ? rows.length : undefined} hint={t('claims.invites.membersHint')}>
                <div className="formstack">
                    <div className="chips" role="group" aria-label={t('claims.col.claim')} data-testid="invites-filter">
                        {FILTERS.map((f) => (
                            <button key={f || 'all'} type="button" className={`chip${claim === f ? ' chip--on' : ''}`} aria-pressed={claim === f}
                                data-testid={`invites-filter-${f || 'all'}`} onClick={() => setClaim(f)}>
                                {t(CLAIM_FILTER_KEY[f])}
                            </button>
                        ))}
                    </div>
                    {membersError ? <Notice kind="error">{membersError}</Notice> : null}
                    {membersLoading && !members ? <Spinner /> : null}
                    {members && rows.length === 0 ? <EmptyState>{claim ? t('members.noneFound') : t('members.none')}</EmptyState> : null}
                    {rows.length > 0 ? (
                        <table className="table" data-testid="invites-members">
                            <thead>
                                <tr>
                                    <th style={{ width: 32 }}>
                                        <input type="checkbox" checked={allShown} disabled={!canEdit} aria-label={t('claims.invites.selectAll')}
                                            title={t('claims.invites.selectAll')} data-testid="invites-select-all" onChange={toggleAll} />
                                    </th>
                                    <th className="table__num">{t('members.col.no')}</th>
                                    <th>{t('members.col.name')}</th>
                                    <th>{t('members.col.groups')}</th>
                                    <th>{t('claims.col.claim')}</th>
                                    <th>{t('claims.col.guardians')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((m) => (
                                    <tr key={m.MemberID} data-testid={`invites-member-${String(m.MemberID)}`}>
                                        <td>
                                            <input type="checkbox" checked={picked.includes(m.MemberID)} disabled={!canEdit} aria-label={fullName(m)}
                                                data-testid={`invites-pick-${String(m.MemberID)}`} onChange={() => toggle(m)} />
                                        </td>
                                        <td className="table__num">{m.MemberNo}</td>
                                        <td><Link to={`/club/members/${String(m.MemberID)}`} className="table__link">{fullName(m) || '—'}</Link></td>
                                        <td>{m.Groups || <span className="table__muted">—</span>}</td>
                                        <td><ClaimBadge state={m.ClaimState} /></td>
                                        <td style={{ whiteSpace: 'normal' }}>{guardiansText(t, m.Guardians) || <span className="table__muted">—</span>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : null}

                    {canEdit ? (
                        <>
                            <p className="panel__hint" data-testid="invites-picked">{t('claims.invites.picked', { n: chosen.length })}</p>
                            <div className="actionrow">
                                <ActionButton
                                    label={t('claims.invites.send')}
                                    look="btn"
                                    testid="invites-send"
                                    disabled={chosen.length === 0}
                                    disabledReason={t('claims.invites.pickFirst')}
                                    confirm={{
                                        title: t('claims.invites.sendTitle', { n: chosen.length }),
                                        body: prepared ? t('claims.invites.sendBodyPrepared') : t('claims.invites.sendBody'),
                                        okLabel: t('claims.invites.send'),
                                    }}
                                    run={async () => {
                                        const r = await svc.inviteBatch(clubID, chosen);
                                        if (r.success && r.data) { setBatch(r.data); setLettersNote(null); }
                                        return r;
                                    }}
                                    onDone={() => { setPicked([]); reloadAll(); }}
                                />
                                <ActionButton
                                    label={t('claims.invites.letters')}
                                    look="ghost"
                                    testid="invites-letters"
                                    disabled={chosen.length === 0}
                                    disabledReason={t('claims.invites.pickFirst')}
                                    confirm={{
                                        title: t('claims.invites.lettersTitle', { n: chosen.length }),
                                        body: t('claims.lettersBody'),
                                        okLabel: t('claims.invites.letters'),
                                    }}
                                    run={async () => {
                                        const r = await files.claimLetters(clubID, chosen, `pisma-s-kodom-${club.Slug}-${today()}.pdf`);
                                        if (r.success) { setLettersNote(t('claims.lettersDone', { file: r.data?.FileName ?? '' })); setBatch(null); }
                                        return r;
                                    }}
                                    onDone={() => { setPicked([]); reloadAll(); }}
                                />
                            </div>
                        </>
                    ) : null}

                    {lettersNote ? <div data-testid="invites-letters-done"><Notice kind="success">{lettersNote}</Notice></div> : null}
                    {batch ? (
                        <div className="formstack" data-testid="invites-result">
                            <Notice kind={batch.summary.Queued > 0 ? 'success' : 'warning'}>
                                {Number(batch.summary.Prepared) === 1
                                    ? t('claims.invites.resultPrepared', { n: batch.summary.Queued })
                                    : t('claims.invites.resultQueued', { n: batch.summary.Queued })}
                                {batch.summary.Skipped > 0 ? ` ${t('claims.invites.resultSkipped', { n: batch.summary.Skipped })}` : ''}
                            </Notice>
                            {skipped.length > 0 ? (
                                <table className="table" data-testid="invites-skipped">
                                    <thead><tr><th className="table__num">{t('members.col.no')}</th><th>{t('members.col.name')}</th><th>{t('claims.invites.col.why')}</th></tr></thead>
                                    <tbody>
                                        {skipped.map((r) => (
                                            <tr key={r.MemberID} data-skip={r.Skip}>
                                                <td className="table__num">{r.MemberNo}</td>
                                                <td><Link to={`/club/members/${String(r.MemberID)}`} className="table__link">{fullName(r) || '—'}</Link></td>
                                                <td style={{ whiteSpace: 'normal' }}>{r.Skip !== '' && SKIP_KEY[r.Skip] ? t(SKIP_KEY[r.Skip]) : r.Skip}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : null}
                        </div>
                    ) : null}
                </div>
            </Panel>

            <Panel title={t('claims.preview.title')} hint={t('claims.preview.hint')}>
                <div className="formstack" data-testid="invites-preview">
                    {previewError ? <Notice kind="error">{previewError}</Notice> : null}
                    <div className="actionrow">
                        <button type="button" className="btn" data-testid="invites-preview-show" disabled={previewBusy} onClick={() => { void showPreview(); }}>
                            {previewBusy ? t('common.loading') : t('claims.preview.show')}
                        </button>
                        {preview ? <button type="button" className="btn btn--ghost" onClick={() => setPreview(null)}>{t('common.close')}</button> : null}
                    </div>
                    {preview ? (
                        <>
                            <div className="kv kv--wide" data-testid="invites-preview-counts">
                                <KV label={t('claims.preview.members')}><strong>{preview.preview.Members}</strong></KV>
                                <KV label={t('claims.preview.withEmail')}><strong>{preview.preview.WithEmail}</strong></KV>
                                <KV label={t('claims.preview.noEmail')}><strong>{preview.preview.NoEmail}</strong></KV>
                                <KV label={t('claims.preview.queued')}>{preview.preview.Queued}</KV>
                                <KV label={t('claims.preview.sample')}>{preview.preview.SampleMember || '—'}</KV>
                            </div>
                            <h3 className="panel__subtitle">{t('claims.preview.mail')}</h3>
                            <div className="kv">
                                <KV label={t('claims.preview.subject')}><span data-testid="invites-preview-subject">{preview.mail.Subject}</span></KV>
                            </div>
                            {/* The mail's own HTML, shut in a frame with no scripts, no forms and no way out to this page. */}
                            <iframe
                                sandbox="" srcDoc={preview.mail.Html} title={t('claims.preview.mail')} data-testid="invites-preview-mail"
                                style={{ width: '100%', height: 560, border: '1px solid var(--c-border)', borderRadius: 6, background: '#fff' }}
                            />
                            <h3 className="panel__subtitle">{t('claims.preview.letter')}</h3>
                            <p className="panel__hint">{t('claims.preview.letterHint')}</p>
                            <div className="kv">
                                <KV label={t('claims.preview.code')}><strong className="mono" data-testid="invites-preview-code">{preview.letter.Code}</strong></KV>
                                <KV label={t('claims.preview.link')}><span className="mono" data-testid="invites-preview-link">{preview.letter.Link}</span></KV>
                            </div>
                            <p className="panel__hint">{t('claims.preview.seen')}</p>
                        </>
                    ) : null}
                </div>
            </Panel>

            <Panel
                title={t('claims.invites.listTitle')} count={invites ? invites.invites.length : undefined}
                hint={invites?.summary
                    ? t('claims.invites.listSummary', { queued: invites.summary.Queued, pending: invites.summary.Pending, accepted: invites.summary.Accepted })
                    : undefined}
            >
                <div data-testid="invites-list">
                    <DataTable
                        columns={inviteColumns}
                        rows={invites?.invites ?? []}
                        rowKey={(i) => i.InviteID}
                        loading={invitesLoading}
                        error={invitesError}
                        emptyMessage={t('claims.invites.listNone')}
                    />
                </div>
            </Panel>
        </div>
    );
};
