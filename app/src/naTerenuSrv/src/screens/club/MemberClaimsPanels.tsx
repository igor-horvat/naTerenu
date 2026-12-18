import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    INVITE_RELATIONS, useMembersService,
    type ClaimState, type InviteRelation, type MemberDetail, type MemberGetReturn, type MemberGuardian, type MemberRequestRow,
} from '@library/services/membersService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, Notice, Panel, formatDate, formatDateTime } from '@/components/ui';
import { useMembersFileService } from '@/services/membersFileService';
import {
    ClaimBadge, INVITE_RELATION_KEY, INVITE_STATUS_KEY, INVITE_STATUS_TONE, MIN_REASON, RequestsTable, isEmail, relationText,
} from './claimsUi';
import { formatDay, fullName, today } from './membersUi';

/**
 * A member's page, the part of task 10 (PLAN §3.2), for the president and the secretary:
 *   - POVEZANE OSOBE: the record's state, a live letter code's expiry (never the code), and who claimed -- each
 *     guardian with "end the link": the secretary's route on a WRITTEN REQUEST, with a reason, audited by the API.
 *     The member's own account (GuardianID 0, 'self') cannot be ended here.
 *   - POZIVNICE: the open invitations with "revoke", an invitation to another address (the second parent, a
 *     guardian, or the member's own from 16: the API refuses a younger one, 117553), and the letter with a code for
 *     this one member (a NEW code; the old letter stops working).
 *   - ZAHTJEVI: the guardians' open requests with the same accept / refuse as on Zahtjevi roditelja.
 * "Pozovite" on a contact's row is in MemberScreen's contacts table. `canAct` = may write (not a frozen club).
 */

/** What `get` adds to the member for the president and the secretary (task 10). */
export type MemberWithClaim = MemberDetail & { ClaimState?: ClaimState; ClaimCodeExpiresAt?: string | null };

const GuardianEnd: React.FC<{ memberID: number; guardian: MemberGuardian; onDone: () => void }> = ({ memberID, guardian, onDone }) => {
    const { t } = useTranslation('srv');
    const svc = useMembersService();
    const [reason, setReason] = useState('');
    const id = String(guardian.GuardianID);
    return (
        <ActionButton
            label={t('claims.member.end')}
            tone="danger"
            testid={`member-guardian-end-${id}`}
            confirm={{
                title: t('claims.member.endTitle', { name: fullName(guardian) }),
                okLabel: t('claims.member.end'),
                body: (
                    <div style={{ display: 'grid', gap: 8 }}>
                        <span>{t('claims.member.endBody')}</span>
                        <Field label={t('claims.member.endReason')} htmlFor={`g-end-${id}`}>
                            <input id={`g-end-${id}`} className="input" maxLength={200} value={reason} data-testid={`member-guardian-reason-${id}`}
                                onChange={(e) => setReason(e.target.value)} />
                        </Field>
                    </div>
                ),
            }}
            confirmBlocked={reason.trim().length < MIN_REASON ? t('claims.reasonNeeded', { n: MIN_REASON }) : null}
            run={() => svc.guardianEnd(memberID, guardian.GuardianID, reason.trim())}
            onDone={() => { setReason(''); onDone(); }}
        />
    );
};

interface Props {
    data: MemberGetReturn;
    clubSlug: string;
    /** The president or the secretary, in a club that is not closed or paused. */
    canAct: boolean;
    onChanged: () => void;
}

export const MemberClaimsPanels: React.FC<Props> = ({ data, clubSlug, canAct, onChanged }) => {
    const { t } = useTranslation('srv');
    const svc = useMembersService();
    const files = useMembersFileService();
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [relation, setRelation] = useState<InviteRelation>('mother');
    const [note, setNote] = useState<string | null>(null);

    const member = data.member as MemberWithClaim | null;
    if (!member) return null;
    const guardians = data.guardians ?? [];
    const invites = data.invites ?? [];
    const hasLeft = Boolean(member.LeftDate);
    const mayInvite = canAct && !hasLeft;
    const memberName = fullName(member);
    // The page's rows carry no old value and no status: the record on this page has the first, and they are all open.
    const current: Record<string, string | null | undefined> = { Name: member.Name, Surname: member.Surname, Oib: member.Oib, BirthDate: member.BirthDate };
    const requests: MemberRequestRow[] = (data.requests ?? []).map((r) => ({
        ...r,
        Status: r.Status ?? 'open',
        OldValue: r.OldValue !== undefined || r.Kind !== 'correction' || !r.Field ? r.OldValue : (current[r.Field] ?? null),
    }));
    const state: ClaimState | undefined = member.ClaimState ?? (member.Claimed === undefined ? undefined : Number(member.Claimed) === 1 ? 'claimed' : 'none');

    return (
        <>
            <Panel title={t('claims.member.linked')} count={guardians.length} hint={t('claims.member.linkedHint')}>
                <div className="formstack" data-testid="member-guardians">
                    <div>
                        <ClaimBadge state={state} testid="member-guardian-state" />
                        {member.ClaimCodeExpiresAt ? (
                            <span className="table__muted" data-testid="member-guardian-letter"> {t('claims.member.letterUntil', { date: formatDate(member.ClaimCodeExpiresAt) })}</span>
                        ) : null}
                    </div>
                    {guardians.length === 0 ? <EmptyState>{t('claims.member.linkedNone')}</EmptyState> : (
                        <table className="table">
                            <thead>
                                <tr><th>{t('members.form.contactName')}</th><th>{t('members.form.relation')}</th><th>{t('claims.member.since')}</th><th /><th /></tr>
                            </thead>
                            <tbody>
                                {guardians.map((g, i) => (
                                    <tr key={g.GuardianID || `self-${String(i)}`} data-testid={`member-guardian-${String(g.GuardianID)}`}>
                                        <td>{fullName(g) || '—'}</td>
                                        <td>{g.Relation === 'self' ? t('claims.member.ownAccount') : relationText(t, g.Relation)}</td>
                                        <td>{formatDay(g.Since)}</td>
                                        <td>{Number(g.IsPayer) === 1 ? <Badge tone="primary">{t('claims.member.payer')}</Badge> : null}</td>
                                        <td>
                                            {canAct && Number(g.GuardianID) > 0
                                                ? <GuardianEnd memberID={member.MemberID} guardian={g} onDone={onChanged} />
                                                : null}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </Panel>

            <Panel title={t('claims.member.invites')} count={invites.length} hint={t('claims.member.invitesHint')}>
                <div className="formstack" data-testid="member-invites">
                    {note ? <Notice kind="success">{note}</Notice> : null}
                    {invites.length === 0 ? <EmptyState>{t('claims.member.invitesNone')}</EmptyState> : (
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>{t('common.email')}</th><th>{t('members.form.relation')}</th><th>{t('common.status')}</th>
                                    <th>{t('claims.invites.col.sent')}</th><th>{t('claims.invites.col.expires')}</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                {invites.map((i) => (
                                    <tr key={i.InviteID} data-testid={`member-invite-${String(i.InviteID)}`}>
                                        <td>{i.Email}{i.Name ? <div className="table__muted">{i.Name}</div> : null}</td>
                                        <td>{INVITE_RELATION_KEY[i.Relation] ? t(INVITE_RELATION_KEY[i.Relation]) : i.Relation}</td>
                                        <td><Badge tone={INVITE_STATUS_TONE[i.Status] ?? 'neutral'}>{INVITE_STATUS_KEY[i.Status] ? t(INVITE_STATUS_KEY[i.Status]) : i.Status}</Badge></td>
                                        <td>{formatDateTime(i.SentAt)}</td>
                                        <td>{formatDate(i.ExpiresAt)}</td>
                                        <td>
                                            {canAct && (i.Status === 'queued' || i.Status === 'pending') ? (
                                                <ActionButton
                                                    label={t('claims.revoke')}
                                                    tone="danger"
                                                    testid={`member-invite-revoke-${String(i.InviteID)}`}
                                                    confirm={{ title: t('claims.revokeTitle', { email: i.Email }), body: t('claims.revokeBody'), okLabel: t('claims.revoke') }}
                                                    run={() => svc.inviteRevoke(i.InviteID)}
                                                    onDone={onChanged}
                                                />
                                            ) : null}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}

                    {hasLeft && canAct ? <p className="panel__hint">{t('claims.member.leftNoInvite')}</p> : null}
                    {mayInvite ? (
                        <>
                            <h3 className="panel__subtitle">{t('claims.member.inviteOther')}</h3>
                            <div className="formgrid">
                                <Field label={t('common.email')} htmlFor="mi-email">
                                    <input id="mi-email" className="input" type="email" maxLength={200} value={email} autoComplete="off"
                                        data-testid="member-invite-email" onChange={(e) => setEmail(e.target.value)} />
                                </Field>
                                <Field label={t('claims.member.inviteName')} htmlFor="mi-name">
                                    <input id="mi-name" className="input" maxLength={100} value={name} autoComplete="off"
                                        data-testid="member-invite-name" onChange={(e) => setName(e.target.value)} />
                                </Field>
                                <Field label={t('claims.member.inviteRelation')} htmlFor="mi-relation">
                                    <select id="mi-relation" className="input input--select" value={relation} data-testid="member-invite-relation"
                                        onChange={(e) => setRelation(e.target.value as InviteRelation)}>
                                        {INVITE_RELATIONS.map((r) => <option key={r} value={r}>{t(INVITE_RELATION_KEY[r])}</option>)}
                                    </select>
                                </Field>
                            </div>
                            <div className="actionrow">
                                <ActionButton
                                    label={t('claims.member.invite')}
                                    look="btn"
                                    testid="member-invite-send"
                                    disabled={!isEmail(email)}
                                    disabledReason={t('claims.member.emailNeeded')}
                                    confirm={{
                                        title: t('claims.member.inviteTitle', { email: email.trim(), name: memberName }),
                                        body: relation === 'self' ? t('claims.member.inviteBodySelf') : t('claims.member.inviteBody'),
                                        okLabel: t('claims.member.invite'),
                                    }}
                                    run={async () => {
                                        const r = await svc.inviteOne(member.MemberID, { Email: email.trim(), Name: name.trim() || undefined, Relation: relation });
                                        if (r.success) setNote(Number(r.data?.Prepared ?? 0) === 1 ? t('claims.member.invitePrepared') : t('claims.member.inviteQueued'));
                                        return r;
                                    }}
                                    onDone={() => { setEmail(''); setName(''); onChanged(); }}
                                />
                                <ActionButton
                                    label={t('claims.member.letter')}
                                    look="ghost"
                                    testid="member-invite-letter"
                                    confirm={{ title: t('claims.member.letterTitle', { name: memberName }), body: t('claims.lettersBody'), okLabel: t('claims.member.letter') }}
                                    run={async () => {
                                        const r = await files.claimLetters(member.ClubID, [member.MemberID], `pismo-s-kodom-${clubSlug}-${String(member.MemberNo)}-${today()}.pdf`);
                                        if (r.success) setNote(t('claims.lettersDone', { file: r.data?.FileName ?? '' }));
                                        return r;
                                    }}
                                    onDone={onChanged}
                                />
                            </div>
                        </>
                    ) : null}
                </div>
            </Panel>

            <Panel title={t('claims.member.requests')} count={requests.length} hint={t('claims.member.requestsHint')}>
                <div data-testid="member-requests">
                    <RequestsTable rows={requests} memberName={memberName} canDecide={canAct} emptyMessage={t('claims.requests.noneOpen')} onDone={onChanged} />
                </div>
            </Panel>
        </>
    );
};
