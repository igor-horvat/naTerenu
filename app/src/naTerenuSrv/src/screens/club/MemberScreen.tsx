import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    parseGroupIds, useMembersService,
    type MemberCategory, type MemberChange, type MemberGetReturn,
} from '@library/services/membersService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { isReadOnly } from '@/utils/readOnly';
import { dayOf, useClubDetail } from './clubUi';
import { inviteRelationOf } from './claimsUi';
import { MemberClaimsPanels } from './MemberClaimsPanels';
import { MemberCardsPanel } from './MemberCardsPanel';
import { MemberConsentsPanel } from './MemberConsentsPanel';
import { MemberFeesPanel } from './MemberFeesPanel';
import { MemberMedicalPanel } from './medicalUi';
import { MemberForm } from './MemberForm';
import { CATEGORY_KEY, CHANGE_FIELD_KEY, RELATION_KEY, SEX_KEY, formatDay, fullName, today } from './membersUi';

/**
 * A member's page (/club/members/<id>; PLAN §4.1 step 7, §4.2; task 08), for the president and the secretary: the
 * record with "edit"; the groups, with MOVING BETWEEN GROUPS (the current season's active groups as chips; the stays
 * are kept as history with their from / to days); the contacts; MARK AS LEFT (a day and a reason; the row stays) and
 * "back in the club"; and the log of changes of the statutory fields (field, old -> new, who, when). Task 10 added
 * "Pozovite" on a contact with an e-mail and, in MemberClaimsPanels, who is tied to the record, the invitations and the
 * guardians' requests.
 *
 * The API decides what this caller gets (the OIB only for the president and the secretary) and may refuse any write;
 * the screen shows its sentence.
 */
const DAY_RE = /^\d{4}-\d{2}-\d{2}/;

export const MemberScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { memberID: raw } = useParams();
    const memberID = Number(raw) || 0;
    const navigate = useNavigate();
    const { club, clubs } = useClub();
    const svc = useMembersService();

    const [data, setData] = useState<MemberGetReturn | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
    const [editing, setEditing] = useState(false);
    const [picks, setPicks] = useState<number[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [leftDate, setLeftDate] = useState(today);
    const [leftReason, setLeftReason] = useState('');

    const reload = useCallback(async () => {
        if (!memberID) { setError(t('members.page.notFound')); return; }
        setLoading(true);
        const r = await svc.get(memberID);
        setLoading(false);
        if (r.success && r.data?.member) { setData(r.data); setError(null); setPicks(null); } else { setData(null); setError(r.error ?? t('members.page.notFound')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [memberID]);
    useEffect(() => { void reload(); }, [reload]);

    const member = data?.member ?? null;
    // The member's own club (the header's pick may be another one of mine).
    const memberClub = clubs.find((c) => c.ClubID === member?.ClubID) ?? club;
    const detail = useClubDetail(member?.ClubID ?? null);
    const groups = useMemo(() => (detail.data?.groups ?? []).filter((g) => Number(g.IsCurrent) === 1 && Number(g.Active) === 1), [detail.data]);

    const title = member ? fullName(member) || t('menu.members') : t('menu.members');
    useHeaderTools(title, [
        { id: 'back', label: t('members.page.back'), icon: '‹', onClick: () => navigate('/club/members') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void reload(); }, disabled: loading },
    ], [loading, t, title], memberClub?.ShortName);

    if (loading && !data) return <Spinner />;
    if (!member || !data) {
        return (
            <div className="page" data-testid="member-page">
                <Notice kind="error">{error ?? t('members.page.notFound')}</Notice>
                <p><Link to="/club/members">{t('members.page.back')}</Link></p>
            </div>
        );
    }

    const frozen = memberClub?.Status === 'closed' || memberClub?.Status === 'paused';
    const canEdit = !frozen && Number(data.my?.CanEdit ?? 0) === 1;
    const hasLeft = Boolean(member.LeftDate);
    // An invitation goes to a contact's e-mail (task 10): the keepers of the members, for a current member.
    const canInvite = canEdit && !hasLeft;
    const now = data.groups.filter((g) => g.ToDate === null);
    const nowIDs = now.map((g) => g.GroupID);
    const chosen = picks ?? nowIDs;
    const changed = picks !== null && (picks.length !== nowIDs.length || picks.some((id) => !nowIDs.includes(id)));
    // A group the member is in that is no longer offered (switched off) still shows, so it can be left.
    const offered = [
        ...groups.map((g) => ({ GroupID: g.GroupID, Name: g.Name })),
        ...now.filter((g) => !groups.some((o) => o.GroupID === g.GroupID)).map((g) => ({ GroupID: g.GroupID, Name: g.Name })),
    ];

    const saveGroups = async () => {
        if (!changed || busy || isReadOnly()) return;
        setBusy(true);
        const r = await svc.groupsSet(member.MemberID, chosen);
        setBusy(false);
        if (r.success) {
            const ids = parseGroupIds(r.data?.GroupIDs);
            setNote({ kind: 'success', text: ids.length ? t('members.page.groupsSaved') : t('members.page.groupsNone') });
            void reload();
        } else setNote({ kind: 'error', text: r.error ?? t('common.error') });
    };

    const changeValue = (c: MemberChange, v: string | null): string => {
        if (v === null || v === '') return '—';
        if (c.Field === 'Category') return CATEGORY_KEY[v as MemberCategory] ? t(CATEGORY_KEY[v as MemberCategory]) : v;
        if (DAY_RE.test(v)) return formatDay(v);
        return v;
    };

    const oibCell = Number(member.OibUnreadable ?? 0) === 1
        ? <Badge tone="warning">{t('members.page.oibUnreadable')}</Badge>
        : member.Oib ? <span className="mono">{member.Oib}</span>
            : member.Oib === undefined && Number(member.HasOib ?? 0) === 1 ? t('members.page.oibHidden')
                : <span className="table__muted">{t('members.page.oibNone')}</span>;

    return (
        <div className="page" data-testid="member-page">
            {memberClub?.Status === 'closed' ? <Notice kind="warning">{t('clubCommon.closed')}</Notice> : null}
            {memberClub?.Status === 'paused' ? <Notice kind="warning">{t('clubCommon.paused')}</Notice> : null}
            {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
            {hasLeft ? (
                <Notice kind="warning">
                    {t('members.page.formerNote', { date: formatDay(member.LeftDate) })}
                    {member.LeftReason ? ` ${t('members.page.formerReason', { reason: member.LeftReason })}` : ''}
                </Notice>
            ) : null}

            <Panel
                title={t('members.page.record')}
                actions={canEdit && !editing ? (
                    <button type="button" className="btn btn--ghost" data-testid="member-edit" disabled={isReadOnly()} onClick={() => { setNote(null); setEditing(true); }}>
                        {t('common.edit')}
                    </button>
                ) : undefined}
            >
                {editing ? (
                    <MemberForm
                        member={member}
                        contacts={data.contacts}
                        save={(input) => svc.update(member.MemberID, input)}
                        onCancel={() => setEditing(false)}
                        onSaved={() => { setEditing(false); setNote({ kind: 'success', text: t('common.saved') }); void reload(); }}
                    />
                ) : (
                    <div className="kv kv--wide" data-testid="member-record">
                        <KV label={t('members.col.no')}><strong>{member.MemberNo}</strong></KV>
                        <KV label={t('members.form.name')}>{member.Name || '—'}</KV>
                        <KV label={t('members.form.surname')}>{member.Surname || '—'}</KV>
                        <KV label="OIB"><span data-testid="member-oib">{oibCell}</span></KV>
                        <KV label={t('members.form.birthDate')}>
                            {formatDay(member.BirthDate)}
                            {Number(member.IsMinor ?? 0) === 1 ? <> <Badge tone="indigo">{t('members.minor')}</Badge></> : null}
                        </KV>
                        <KV label={t('members.form.sex')}>{member.Sex && SEX_KEY[member.Sex] ? t(SEX_KEY[member.Sex]) : '—'}</KV>
                        <KV label={t('members.form.category')}>{member.Category ? t(CATEGORY_KEY[member.Category]) : '—'}</KV>
                        <KV label={t('members.form.joinedDate')}>{formatDay(member.JoinedDate)}</KV>
                        <KV label={t('members.form.address')}>{member.Address || '—'}</KV>
                        <KV label={t('members.form.postalCode')}>{member.PostalCode || '—'}</KV>
                        <KV label={t('members.form.city')}>{member.City || '—'}</KV>
                        <KV label={t('common.status')}>
                            {hasLeft ? <Badge tone="neutral">{t('members.former')}</Badge> : <Badge tone="success">{t('members.current')}</Badge>}
                        </KV>
                        <KV label={t('members.page.account')}>{Number(member.Claimed ?? 0) === 1 ? t('members.page.claimed') : t('members.page.notClaimed')}</KV>
                        <KV label={t('members.form.note')}>{member.Note || '—'}</KV>
                    </div>
                )}
            </Panel>

            <Panel title={t('members.page.groups')} count={now.length} hint={t('members.page.groupsHint')}>
                <div data-testid="member-groups">
                    {offered.length === 0 ? <EmptyState>{t('members.form.noGroups')}</EmptyState> : (
                        <div className="chips" role="group" aria-label={t('members.page.groups')}>
                            {offered.map((g) => {
                                const on = chosen.includes(g.GroupID);
                                return (
                                    <button
                                        key={g.GroupID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on}
                                        disabled={!canEdit || hasLeft || busy} data-testid={`member-group-${String(g.GroupID)}`}
                                        onClick={() => setPicks(on ? chosen.filter((id) => id !== g.GroupID) : [...chosen, g.GroupID])}
                                    >
                                        {g.Name}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {hasLeft ? <p className="panel__hint">{t('members.page.groupsLeft')}</p> : null}
                    {changed ? (
                        <div className="actionrow">
                            <button type="button" className="btn" data-testid="member-groups-save" disabled={busy || isReadOnly()} onClick={() => { void saveGroups(); }}>
                                {busy ? t('common.loading') : t('members.page.groupsSave')}
                            </button>
                            <button type="button" className="btn btn--ghost" onClick={() => setPicks(null)}>{t('common.cancel')}</button>
                        </div>
                    ) : null}
                </div>

                <h3 className="panel__subtitle">{t('members.page.history')}</h3>
                {data.groups.length === 0 ? <EmptyState>{t('members.page.historyNone')}</EmptyState> : (
                    <table className="table" data-testid="member-group-history">
                        <thead><tr><th>{t('members.page.col.group')}</th><th>{t('members.page.col.season')}</th><th>{t('common.from')}</th><th>{t('common.to')}</th></tr></thead>
                        <tbody>
                            {data.groups.map((g) => (
                                <tr key={g.MemberGroupID}>
                                    <td>{g.ToDate === null ? <strong>{g.Name}</strong> : g.Name}</td>
                                    <td>{g.SeasonName}{Number(g.IsCurrent) === 1 ? <> <Badge tone="success">{t('groupsScreen.season.current')}</Badge></> : null}</td>
                                    <td>{formatDay(g.FromDate)}</td>
                                    <td>{g.ToDate === null ? <Badge tone="primary">{t('members.page.now')}</Badge> : formatDay(g.ToDate)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>

            <Panel title={t('members.form.contacts')} count={data.contacts.length} hint={canEdit ? t('members.page.contactsHint') : undefined}>
                {data.contacts.length === 0 ? <EmptyState>{t('members.page.contactsNone')}</EmptyState> : (
                    <table className="table" data-testid="member-contacts">
                        <thead>
                            <tr>
                                <th>{t('members.form.contactName')}</th><th>{t('members.form.relation')}</th><th>{t('common.email')}</th>
                                <th>{t('members.form.phone')}</th><th>{t('members.form.payer')}</th>
                                {canInvite ? <th /> : null}
                            </tr>
                        </thead>
                        <tbody>
                            {data.contacts.map((c, i) => (
                                <tr key={c.ContactID ?? i}>
                                    <td>{c.Name}</td>
                                    <td>{RELATION_KEY[c.Relation] ? t(RELATION_KEY[c.Relation]) : c.Relation}</td>
                                    <td>{c.Email || '—'}</td>
                                    <td>{c.Phone || '—'}</td>
                                    <td>{Number(c.IsPayer ?? 0) === 1 ? <Badge tone="primary">{t('common.yes')}</Badge> : t('common.no')}</td>
                                    {canInvite ? (
                                        <td>
                                            {c.Email ? (
                                                <ActionButton
                                                    label={t('claims.member.inviteContact')}
                                                    testid={`member-contact-invite-${String(c.ContactID ?? i)}`}
                                                    confirm={{
                                                        title: t('claims.member.inviteTitle', { email: c.Email, name: fullName(member) }),
                                                        body: c.Relation === 'self' ? t('claims.member.inviteBodySelf') : t('claims.member.inviteBody'),
                                                        okLabel: t('claims.member.invite'),
                                                    }}
                                                    run={async () => {
                                                        const r = await svc.inviteOne(member.MemberID, { Email: c.Email, Name: c.Name || undefined, Relation: inviteRelationOf(c.Relation) });
                                                        if (r.success) setNote({ kind: 'success', text: Number(r.data?.Prepared ?? 0) === 1 ? t('claims.member.invitePrepared') : t('claims.member.inviteQueued') });
                                                        return r;
                                                    }}
                                                    onDone={() => { void reload(); }}
                                                />
                                            ) : null}
                                        </td>
                                    ) : null}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>

            {Number(data.my?.CanEdit ?? 0) === 1 ? (
                <MemberClaimsPanels data={data} clubSlug={memberClub?.Slug ?? ''} canAct={canEdit} onChanged={() => { void reload(); }} />
            ) : null}

            {/* Task 11: every consent row of the member (the president and the secretary; the API refuses anybody else). */}
            {Number(data.my?.CanEdit ?? 0) === 1 ? <MemberConsentsPanel memberID={memberID} reloadKey={data} /> : null}

            {/* Task 12: the fees, as far as my role may know them (the secretary: owes / doesn't; the president: the balance and the card). */}
            <MemberFeesPanel memberID={memberID} />

            {/* Task 20: the medical certificate -- closed until "Prikaži" (opening it is a look the API logs). */}
            {Number(data.my?.CanEdit ?? 0) === 1 ? <MemberMedicalPanel memberID={memberID} closed /> : null}

            {/* Task 78: the membership card -- the app card's state, the printed ones, print and cancel (the president and the secretary). */}
            {Number(data.my?.CanEdit ?? 0) === 1 ? <MemberCardsPanel memberID={memberID} reloadKey={data} /> : null}

            {canEdit ? (
                <Panel title={t('members.page.membership')} hint={hasLeft ? t('members.page.backHint') : t('members.page.leftHint')}>
                    <div className="actionrow" data-testid="member-left">
                        {hasLeft ? (
                            <ActionButton
                                label={t('members.page.back2club')}
                                look="btn"
                                testid="member-back"
                                confirm={{
                                    title: t('members.page.backTitle', { name: fullName(member) }),
                                    body: t('members.page.backBody'),
                                    okLabel: t('members.page.back2club'),
                                }}
                                run={() => svc.leftSet(member.MemberID, null)}
                                onDone={() => { setNote({ kind: 'success', text: t('members.page.backDone') }); void reload(); }}
                            />
                        ) : (
                            <ActionButton
                                label={t('members.page.left')}
                                look="ghost"
                                tone="danger"
                                testid="member-left-button"
                                confirm={{
                                    title: t('members.page.leftTitle', { name: fullName(member) }),
                                    okLabel: t('members.page.left'),
                                    body: (
                                        <div style={{ display: 'grid', gap: 8 }}>
                                            <span>{t('members.page.leftBody')}</span>
                                            <Field label={t('members.page.leftDate')} htmlFor="left-date">
                                                <input id="left-date" className="input" type="date" max={today()} min={dayOf(member.JoinedDate) || undefined}
                                                    value={leftDate} onChange={(e) => setLeftDate(e.target.value)} />
                                            </Field>
                                            <Field label={t('members.page.leftReason')} htmlFor="left-reason">
                                                <input id="left-reason" className="input" maxLength={200} value={leftReason} onChange={(e) => setLeftReason(e.target.value)} />
                                            </Field>
                                        </div>
                                    ),
                                }}
                                confirmBlocked={!leftDate || leftDate > today() ? t('members.page.leftBadDate') : null}
                                run={() => svc.leftSet(member.MemberID, leftDate, leftReason.trim())}
                                onDone={() => { setNote({ kind: 'success', text: t('members.page.leftDone') }); setLeftReason(''); void reload(); }}
                            />
                        )}
                    </div>
                </Panel>
            ) : null}

            <Panel title={t('members.page.changes')} count={data.changes.length} hint={t('members.page.changesHint')}>
                {data.changes.length === 0 ? <EmptyState>{t('members.page.changesNone')}</EmptyState> : (
                    <table className="table" data-testid="member-changes">
                        <thead>
                            <tr>
                                <th>{t('members.page.col.when')}</th><th>{t('members.page.col.field')}</th><th>{t('members.page.col.old')}</th>
                                <th /><th>{t('members.page.col.new')}</th><th>{t('members.page.col.who')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.changes.map((c) => (
                                <tr key={c.ChangeID}>
                                    <td>{formatDateTime(c.At)}</td>
                                    <td>{CHANGE_FIELD_KEY[c.Field] ? t(CHANGE_FIELD_KEY[c.Field]) : c.Field}</td>
                                    <td>{changeValue(c, c.OldValue)}</td>
                                    <td aria-hidden="true">→</td>
                                    <td>{changeValue(c, c.NewValue)}</td>
                                    <td>{c.ByName || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Panel>
        </div>
    );
};
