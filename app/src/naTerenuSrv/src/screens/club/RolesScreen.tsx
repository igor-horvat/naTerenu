import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    CLUB_ROLES, canGiveRole, needsGroups, parseIds, roleNeedsPassword, useClubsService,
    type ClubGroup, type ClubPendingInvite, type ClubRole, type ClubRolePerson, type ClubRoles, type RoleInviteResult,
} from '@library/services/clubsService';
import type { ApiResponse } from '@library/types';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { EmptyState, Field, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { useAuth } from '@/providers/AuthProvider';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { groupNames, personLabel, useClubDetail } from './clubUi';

/**
 * Uloge (PLAN §2.1, §2.5, §3.1 step 5): the club's people with a club role and their pending invitations. Invite by
 * e-mail with a role (a verified account gets it at once, otherwise the site's /invite/<token> link is mailed) and,
 * for a coach or a team manager, the groups; change the groups or the role; take a role away; revoke an invitation.
 *
 * Who may what is the API's (ClubRoleInvite, ClubRoleGroupsSet, ClubRoleRemove, InviteRevoke): the PRESIDENT any role;
 * the SECRETARY a coach's or a team manager's, per group; the treasurer none (and has no Uloge in the menu). The screen
 * offers only what the person may do, so nobody meets a refusal by clicking.
 *
 * CHANGING THE PRESIDENT NEEDS THE PASSWORD (PLAN §2.5): giving the president's role, and taking one away, go through
 * ActionButton's `reauth` (POST /user/reauth -> X-Reauth-Proof). So does GIVING THE TREASURER'S OR THE SECRETARY'S role
 * (task 32, roleNeedsPassword): the club's money, its sensitive data. A coach's and a team manager's never ask.
 *
 * "Change the role" is two calls -- the new role by e-mail (an account with a verified e-mail gets it at once), then
 * the old one taken away. If the second fails the person simply shows with both, and the list says so.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Group chips: the groups a coach's or a team manager's role covers. */
const GroupChips: React.FC<{
    groups: ClubGroup[]; value: number[]; onChange: (ids: number[]) => void; disabled?: boolean; label: string; testid?: string;
}> = ({ groups, value, onChange, disabled, label, testid }) => (
    <div className="chips" role="group" aria-label={label} data-testid={testid}>
        {groups.map((g) => {
            const on = value.includes(g.GroupID);
            return (
                <button
                    key={g.GroupID}
                    type="button"
                    className={`chip${on ? ' chip--on' : ''}`}
                    aria-pressed={on}
                    disabled={disabled}
                    onClick={() => onChange(on ? value.filter((id) => id !== g.GroupID) : [...value, g.GroupID])}
                >
                    {g.Name}
                </button>
            );
        })}
    </div>
);

export const RolesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { user } = useAuth();
    const { club, isPresident, isSecretary, reload: reloadClubs } = useClub();
    const svc = useClubsService();
    const clubID = club?.ClubID ?? 0;
    const detail = useClubDetail(clubID || null);
    const [data, setData] = useState<ClubRoles | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    // The invitation form.
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [role, setRole] = useState<ClubRole>('coach');
    const [groupIDs, setGroupIDs] = useState<number[]>([]);
    const [inviteNote, setInviteNote] = useState<string | null>(null);

    // "Change the role" of one row: the screen owns what the confirmation's body edits.
    const [change, setChange] = useState<{ id: number; role: ClubRole; groups: number[] } | null>(null);

    const who = { isPresident, isSecretary };
    const frozen = club?.Status === 'closed' || club?.Status === 'paused';
    const offerable = useMemo(() => CLUB_ROLES.filter((r) => canGiveRole(who, r)),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [isPresident, isSecretary]);
    // The groups a role may name, and the ones a role is shown with: the CURRENT season's active ones (GET /clubs/:id
    // lists every season's; a role's GroupIDs may still hold a past season's group, which is not named here).
    const groups = useMemo(() => (detail.data?.groups ?? []).filter((g) => Number(g.IsCurrent) === 1 && Number(g.Active) === 1), [detail.data]);

    /** A role's groups among the offered ones (an id of a past season's group is not sent back). */
    const offeredIds = (raw: unknown): number[] => parseIds(raw).filter((id) => groups.some((g) => g.GroupID === id));

    useEffect(() => { if (!offerable.includes(role) && offerable.length) setRole(offerable[offerable.length > 3 ? 3 : 0]); }, [offerable, role]);

    const reload = useCallback(async () => {
        if (!clubID) return;
        setLoading(true);
        const r = await svc.roles(clubID);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? null); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID]);
    useEffect(() => { void reload(); }, [reload]);

    useHeaderTools(t('menu.roles'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(); void detail.reload(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    const mayTouch = (r: { Role: ClubRole }): boolean => !frozen && canGiveRole(who, r.Role);
    const isMe = (p: ClubRolePerson): boolean => p.UserID === user?.userID;

    const emailOk = EMAIL_RE.test(email.trim());
    const inviteBlocked = !emailOk ? t('roles.invite.needEmail')
        : needsGroups(role) && groupIDs.length === 0 ? t('roles.invite.needGroup') : null;

    const invite = async (proof: string): Promise<ApiResponse<unknown>> => {
        setInviteNote(null);
        const sent = email.trim();
        const r = await svc.roleInvite(clubID, {
            Email: sent, Name: name.trim() || undefined, Role: role, GroupIDs: needsGroups(role) ? groupIDs : undefined,
        }, proof || undefined);
        if (r.success && r.data) {
            const res = r.data as RoleInviteResult;
            setInviteNote(res.Result === 'added'
                ? t(res.AlreadyHad ? 'roles.invite.alreadyHad' : 'roles.invite.added', { email: sent, role: t(`roles.role.${role}`) })
                : t('roles.invite.invited', { email: sent, role: t(`roles.role.${role}`) }));
            setEmail('');
            setName('');
            setGroupIDs([]);
        }
        return r;
    };

    const saveGroups = async (p: ClubRolePerson, ids: number[]) => {
        if (isReadOnly() || ids.length === 0) return;
        const r = await svc.roleGroups(p.ClubRoleID, ids);
        if (!r.success) setError(r.error ?? t('common.error'));
        void reload();
    };

    /** The new role by e-mail, then the old one away. */
    const changeRole = async (p: ClubRolePerson, to: { role: ClubRole; groups: number[] }, proof: string): Promise<ApiResponse<unknown>> => {
        const given = await svc.roleInvite(clubID, {
            Email: p.Email, Role: to.role, GroupIDs: needsGroups(to.role) ? to.groups : undefined,
        }, proof || undefined);
        if (!given.success) return given;
        const taken = await svc.roleRemove(p.ClubRoleID, proof || undefined);
        if (!taken.success) return { ...taken, error: t('roles.change.half', { error: taken.error ?? '' }) };
        return taken;
    };

    const afterChange = () => { setChange(null); void reload(); void reloadClubs(); };

    const columns: Array<Column<ClubRolePerson>> = [
        { key: 'person', header: t('roles.col.person'), sortValue: (p) => `${p.Surname} ${p.Name}`, render: (p) => personLabel(p) },
        {
            key: 'role', header: t('common.role'), sortValue: (p) => CLUB_ROLES.indexOf(p.Role), csvValue: (p) => t(`roles.role.${p.Role}`),
            render: (p) => t(`roles.role.${p.Role}`),
        },
        {
            key: 'groups', header: t('roles.col.groups'), csvValue: (p) => groupNames(p.GroupIDs, groups),
            render: (p) => {
                if (!needsGroups(p.Role)) return null;
                const mine = offeredIds(p.GroupIDs);
                if (!mayTouch(p) || groups.length === 0) return groupNames(p.GroupIDs, groups) || '—';
                return (
                    <GroupChips
                        groups={groups} value={mine} disabled={isReadOnly()} testid={`groups-${String(p.ClubRoleID)}`}
                        label={t('roles.groupsOf', { person: personLabel(p) })}
                        onChange={(ids) => { void saveGroups(p, ids); }}
                    />
                );
            },
        },
        { key: 'from', header: t('roles.col.from'), sortValue: (p) => String(p.FromDate ?? ''), render: (p) => formatDate(p.FromDate) },
        {
            key: 'actions', header: '',
            render: (p) => {
                const touch = mayTouch(p);
                // Anybody may leave their own role; the last president is refused by the API (117015).
                const mayRemove = touch || (isMe(p) && !frozen);
                if (!mayRemove) return null;
                const targets = offerable.filter((r) => r !== p.Role);
                const cur = change && change.id === p.ClubRoleID ? change : null;
                const pick = cur ?? { id: p.ClubRoleID, role: targets[0], groups: offeredIds(p.GroupIDs) };
                const president = p.Role === 'president';
                return (
                    <div className="actionrow actionrow--tight">
                        {touch && !isMe(p) && targets.length > 0 ? (
                            <ActionButton
                                label={t('roles.change.button')}
                                look="ghost"
                                reauth={president || roleNeedsPassword(pick.role)}
                                confirm={{
                                    title: t('roles.change.title', { person: personLabel(p) }),
                                    okLabel: t('roles.change.ok'),
                                    body: (
                                        <div style={{ display: 'grid', gap: 8 }}>
                                            <span>{t('roles.change.body', { role: t(`roles.role.${p.Role}`) })}</span>
                                            <select
                                                className="input input--select" value={pick.role} aria-label={t('roles.change.newRole')}
                                                data-testid={`change-role-${String(p.ClubRoleID)}`}
                                                onChange={(e) => setChange({ ...pick, role: e.target.value as ClubRole })}
                                            >
                                                {targets.map((r) => <option key={r} value={r}>{t(`roles.role.${r}`)}</option>)}
                                            </select>
                                            {needsGroups(pick.role) ? (
                                                <GroupChips
                                                    groups={groups} value={pick.groups} label={t('roles.col.groups')}
                                                    onChange={(ids) => setChange({ ...pick, groups: ids })}
                                                />
                                            ) : null}
                                            {president || pick.role === 'president' ? <Notice kind="warning">{t('roles.presidentPassword')}</Notice>
                                                : roleNeedsPassword(pick.role) ? <Notice kind="warning">{t('roles.boardPassword')}</Notice> : null}
                                        </div>
                                    ),
                                }}
                                confirmBlocked={needsGroups(pick.role) && pick.groups.length === 0 ? t('roles.invite.needGroup') : null}
                                run={(_w, proof) => changeRole(p, pick, proof)}
                                onDone={afterChange}
                            />
                        ) : null}
                        <ActionButton
                            label={isMe(p) ? t('roles.leave') : t('roles.remove')}
                            look="ghost"
                            tone="danger"
                            reauth={president}
                            confirm={{
                                title: isMe(p) ? t('roles.leaveTitle') : t('roles.removeTitle'),
                                body: (
                                    <>
                                        {t(isMe(p) ? 'roles.leaveBody' : 'roles.removeBody', { person: personLabel(p), role: t(`roles.role.${p.Role}`) })}
                                        {president ? <Notice kind="warning">{t('roles.presidentPassword')}</Notice> : null}
                                    </>
                                ),
                                okLabel: isMe(p) ? t('roles.leave') : t('roles.remove'),
                            }}
                            run={(_w, proof) => svc.roleRemove(p.ClubRoleID, proof || undefined)}
                            onDone={afterChange}
                        />
                    </div>
                );
            },
        },
    ];

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    if (loading && !data) return <Spinner />;

    const invites: ClubPendingInvite[] = data?.invites ?? [];

    return (
        <div className="page" data-testid="roles-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {club.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {club.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {club.Status === 'setup' ? <Notice kind="info">{t('roles.setupNote')}</Notice> : null}

            {!frozen ? (
                <Panel title={t('roles.invite.title')} hint={isPresident ? t('roles.invite.hintPresident') : t('roles.invite.hintSecretary')}>
                    {inviteNote ? <Notice kind="success">{inviteNote}</Notice> : null}
                    <div className="formgrid">
                        <Field label={t('common.email')} htmlFor="inv-email">
                            <input id="inv-email" className="input" type="email" maxLength={100} value={email}
                                onChange={(e) => setEmail(e.target.value)} placeholder="ime@primjer.hr" />
                        </Field>
                        <Field label={t('roles.invite.name')} htmlFor="inv-name">
                            <input id="inv-name" className="input" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                        </Field>
                        <Field label={t('common.role')} htmlFor="inv-role">
                            <select id="inv-role" className="input input--select" value={role} onChange={(e) => setRole(e.target.value as ClubRole)}>
                                {offerable.map((r) => <option key={r} value={r}>{t(`roles.role.${r}`)}</option>)}
                            </select>
                        </Field>
                    </div>
                    {needsGroups(role) ? (
                        <Field label={t('roles.invite.groups')} htmlFor="inv-groups">
                            {groups.length === 0 ? <Notice kind="warning">{t('roles.invite.noGroups')}</Notice> : (
                                <GroupChips groups={groups} value={groupIDs} onChange={setGroupIDs} label={t('roles.invite.groups')} testid="inv-groups" />
                            )}
                        </Field>
                    ) : null}
                    <p className="panel__hint">{t(`roles.what.${role}`)}</p>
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
                            disabled={Boolean(inviteBlocked)}
                            disabledReason={inviteBlocked ?? undefined}
                            run={(_w, proof) => invite(proof)}
                            onDone={() => { void reload(); }}
                        />
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('roles.listTitle')} count={data?.roles.length ?? 0} hint={t('roles.listHint')}>
                <DataTable
                    columns={columns}
                    rows={data?.roles ?? []}
                    rowKey={(p) => p.ClubRoleID}
                    loading={loading}
                    emptyMessage={t('roles.none')}
                    csvName={`uloge-${club.Slug}.csv`}
                />
            </Panel>

            <Panel title={t('roles.invitesTitle')} count={invites.length} hint={t('roles.invitesHint')}>
                {invites.length === 0 ? <EmptyState>{t('roles.noInvites')}</EmptyState> : (
                    <table className="table" data-testid="invites-table">
                        <thead>
                            <tr>
                                <th>{t('common.email')}</th><th>{t('common.role')}</th><th>{t('roles.col.groups')}</th>
                                <th>{t('roles.col.invitedBy')}</th><th>{t('roles.col.expires')}</th><th />
                            </tr>
                        </thead>
                        <tbody>
                            {invites.map((i) => (
                                <tr key={i.InviteID}>
                                    <td>{i.Name ? `${i.Name} <${i.Email}>` : i.Email}</td>
                                    <td>{t(`roles.role.${i.Role}`)}</td>
                                    <td>{groupNames(i.GroupIDs, groups) || '—'}</td>
                                    <td>{i.InviterName || '—'}</td>
                                    <td>{formatDate(i.ExpiresAt)}</td>
                                    <td>
                                        {mayTouch(i) ? (
                                            <ActionButton
                                                label={t('roles.revoke')}
                                                look="ghost"
                                                tone="danger"
                                                confirm={{ title: t('roles.revokeTitle'), body: t('roles.revokeBody', { email: i.Email }), okLabel: t('roles.revoke') }}
                                                run={() => svc.inviteRevoke(i.InviteID)}
                                                onDone={() => { void reload(); }}
                                            />
                                        ) : null}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>
        </div>
    );
};
