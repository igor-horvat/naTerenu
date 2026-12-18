import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import {
    useMembersService,
    type ClaimFilter, type ClaimState, type ContactRelation, type CorrectionField, type InviteRelation, type InviteSkip,
    type MemberInviteStatus, type MemberRequestRow, type RequestStatus,
} from '@library/services/membersService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, EmptyState, Field, formatDateTime } from '@/components/ui';
import { RELATION_KEY, formatDay, fullName, today } from './membersUi';

/**
 * What Članovi, Pozivnice, Zahtjevi roditelja and a member's page share (task 10; PLAN §3.2): the i18n keys of the
 * claim states, invitation statuses, relations, skip reasons and request fields -- spelled out, so the code scan sees
 * every one -- the claim badge, the guardians' names with their relation in words, and THE REQUESTS TABLE with its
 * accept / refuse controls (the requests screen and a member's page show the same one).
 */
type Tone = 'success' | 'danger' | 'warning' | 'primary' | 'indigo' | 'neutral';

export const CLAIM_STATE_KEY: Record<ClaimState, string> = {
    none: 'claims.state.none', invited: 'claims.state.invited', letter: 'claims.state.letter', claimed: 'claims.state.claimed',
};
const CLAIM_STATE_TONE: Record<ClaimState, Tone> = { none: 'neutral', invited: 'primary', letter: 'indigo', claimed: 'success' };
/** The list's filter ('' = everybody). */
export const CLAIM_FILTER_KEY: Record<ClaimFilter | '', string> = {
    '': 'claims.filter.all', none: 'claims.filter.none', invited: 'claims.filter.invited', claimed: 'claims.filter.claimed',
};
/** What an invited address is to the member (the select of "invite another address", and the lists). */
export const INVITE_RELATION_KEY: Record<InviteRelation, string> = {
    mother: 'claims.relation.mother', father: 'claims.relation.father', legal_guardian: 'claims.relation.legal_guardian',
    other: 'claims.relation.other', self: 'claims.relation.self',
};
export const INVITE_STATUS_KEY: Record<MemberInviteStatus, string> = {
    queued: 'claims.inviteStatus.queued', pending: 'claims.inviteStatus.pending', accepted: 'claims.inviteStatus.accepted',
    declined: 'claims.inviteStatus.declined', revoked: 'claims.inviteStatus.revoked', failed: 'claims.inviteStatus.failed',
    expired: 'claims.inviteStatus.expired',
};
export const INVITE_STATUS_TONE: Record<MemberInviteStatus, Tone> = {
    queued: 'indigo', pending: 'primary', accepted: 'success', declined: 'warning', revoked: 'neutral', failed: 'danger', expired: 'neutral',
};
/** Why the batch did not invite a member. */
export const SKIP_KEY: Record<Exclude<InviteSkip, ''>, string> = {
    noEmail: 'claims.skip.noEmail', left: 'claims.skip.left', noBirthDate: 'claims.skip.noBirthDate', under16: 'claims.skip.under16',
    adult: 'claims.skip.adult', claimed: 'claims.skip.claimed', tied: 'claims.skip.tied',
};
const CORRECTION_FIELD_KEY: Record<CorrectionField, string> = {
    Name: 'members.field.name', Surname: 'members.field.surname', Oib: 'members.field.oib', BirthDate: 'members.field.birthDate',
};
const REQUEST_STATUS_KEY: Record<RequestStatus, string> = {
    open: 'claims.requestStatus.open', accepted: 'claims.requestStatus.accepted', refused: 'claims.requestStatus.refused',
    withdrawn: 'claims.requestStatus.withdrawn',
};
const REQUEST_STATUS_TONE: Record<RequestStatus, Tone> = { open: 'warning', accepted: 'success', refused: 'danger', withdrawn: 'neutral' };

/** The shortest reason the API takes (ending a guardian's link; a refusal's reason is held to the same). */
export const MIN_REASON = 3;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isEmail = (v: string): boolean => EMAIL_RE.test(v.trim());

/** A contact's relation as an invitation's: a grandparent (or anything unknown) is "another parent / guardian". */
export const inviteRelationOf = (r: ContactRelation | string): InviteRelation =>
    (r === 'mother' || r === 'father' || r === 'legal_guardian' || r === 'self' ? r : 'other');

/** A relation word of the API (a guardian's, a contact's) in words; an unknown one as it came. */
export const relationText = (t: TFunction<'srv'>, relation: string): string => {
    const key = (RELATION_KEY as Record<string, string | undefined>)[relation];
    return key ? t(key) : relation;
};

/** 'Ana Horvat (mother), Marko Horvat (father)' with the API's relation keys in words. */
export const guardiansText = (t: TFunction<'srv'>, guardians: string | null | undefined): string =>
    (guardians ?? '').replace(/\(([a-z_]+)\)/g, (whole, key: string) => {
        const k = (RELATION_KEY as Record<string, string | undefined>)[key];
        return k ? `(${t(k).toLowerCase()})` : whole;
    });

/** not invited / invited / a letter with a code / claimed. Nothing for a role that got no state. */
export const ClaimBadge: React.FC<{ state: ClaimState | undefined; testid?: string }> = ({ state, testid }) => {
    const { t } = useTranslation('srv');
    if (!state || !CLAIM_STATE_KEY[state]) return null;
    return <span data-testid={testid} data-state={state}><Badge tone={CLAIM_STATE_TONE[state]}>{t(CLAIM_STATE_KEY[state])}</Badge></span>;
};

/** A request's value as it is shown: a birth date as a day, an OIB in digits, nothing as a dash. */
const requestValue = (field: CorrectionField | '', v: string | null | undefined): React.ReactNode => {
    if (v === null || v === undefined || v === '') return '—';
    if (field === 'BirthDate') return formatDay(v);
    if (field === 'Oib') return <span className="mono">{v}</span>;
    return v;
};

/**
 * Accept / refuse for one open request. Refusing takes a reason (the parent reads it); accepting a "leave" takes the
 * end date (today by default) and an optional reason; accepting a correction is a confirmation: the API writes the
 * new value into the record and its log.
 */
const RequestDecide: React.FC<{ request: MemberRequestRow; name: string; onDone: () => void }> = ({ request, name, onDone }) => {
    const { t } = useTranslation('srv');
    const svc = useMembersService();
    const [leftDate, setLeftDate] = useState(today);
    const [acceptReason, setAcceptReason] = useState('');
    const [refuseReason, setRefuseReason] = useState('');
    const id = String(request.RequestID);
    const isLeave = request.Kind === 'leave';
    const field = request.Field && CORRECTION_FIELD_KEY[request.Field] ? t(CORRECTION_FIELD_KEY[request.Field]) : request.Field;

    return (
        <div className="actionrow actionrow--tight">
            <ActionButton
                label={t('claims.requests.accept')}
                look="btn"
                testid={`requests-accept-${id}`}
                confirm={{
                    title: isLeave ? t('claims.requests.acceptLeaveTitle', { name }) : t('claims.requests.acceptCorrectionTitle', { name, field }),
                    okLabel: t('claims.requests.accept'),
                    body: isLeave ? (
                        <div style={{ display: 'grid', gap: 8 }}>
                            <span>{t('claims.requests.acceptLeaveBody')}</span>
                            <Field label={t('members.page.leftDate')} htmlFor={`rq-date-${id}`}>
                                <input id={`rq-date-${id}`} className="input" type="date" max={today()} value={leftDate}
                                    data-testid={`requests-left-date-${id}`} onChange={(e) => setLeftDate(e.target.value)} />
                            </Field>
                            <Field label={t('members.page.leftReason')} htmlFor={`rq-areason-${id}`}>
                                <input id={`rq-areason-${id}`} className="input" maxLength={200} value={acceptReason} onChange={(e) => setAcceptReason(e.target.value)} />
                            </Field>
                        </div>
                    ) : t('claims.requests.acceptCorrectionBody'),
                }}
                confirmBlocked={isLeave && (!leftDate || leftDate > today()) ? t('members.page.leftBadDate') : null}
                run={() => (isLeave
                    ? svc.requestDecide(request.RequestID, true, acceptReason.trim(), leftDate)
                    : svc.requestDecide(request.RequestID, true))}
                onDone={onDone}
            />
            <ActionButton
                label={t('claims.requests.refuse')}
                look="ghost"
                tone="danger"
                testid={`requests-refuse-${id}`}
                confirm={{
                    title: t('claims.requests.refuseTitle', { name }),
                    okLabel: t('claims.requests.refuse'),
                    body: (
                        <div style={{ display: 'grid', gap: 8 }}>
                            <span>{t('claims.requests.refuseBody')}</span>
                            <Field label={t('claims.requests.refuseReason')} htmlFor={`rq-reason-${id}`}>
                                <input id={`rq-reason-${id}`} className="input" maxLength={200} value={refuseReason}
                                    data-testid={`requests-refuse-reason-${id}`} onChange={(e) => setRefuseReason(e.target.value)} />
                            </Field>
                        </div>
                    ),
                }}
                confirmBlocked={refuseReason.trim().length < MIN_REASON ? t('claims.reasonNeeded', { n: MIN_REASON }) : null}
                run={() => svc.requestDecide(request.RequestID, false, refuseReason.trim())}
                onDone={onDone}
            />
        </div>
    );
};

interface RequestsTableProps {
    rows: MemberRequestRow[];
    /** The club's list names the member (a link to the page); a member's own page does not. */
    showMember?: boolean;
    /** The member's name, where the rows carry none (a member's page). */
    memberName?: string;
    /** Accept / refuse are offered (the president or the secretary, in a club that is not frozen). */
    canDecide: boolean;
    emptyMessage: string;
    onDone: () => void;
}

/**
 * The guardians' requests (a correction of a statutory field, or leaving the club): who is it about, what is asked,
 * who asked and when; an open one with Prihvatite / Odbijte, a decided one with its status, who decided and why.
 */
export const RequestsTable: React.FC<RequestsTableProps> = ({ rows, showMember, memberName, canDecide, emptyMessage, onDone }) => {
    const { t } = useTranslation('srv');
    if (rows.length === 0) return <EmptyState>{emptyMessage}</EmptyState>;
    return (
        <table className="table" data-testid="requests-table">
            <thead>
                <tr>
                    {showMember ? <th>{t('claims.col.member')}</th> : null}
                    <th>{t('claims.requests.col.what')}</th>
                    <th>{t('claims.requests.col.by')}</th>
                    <th>{t('claims.requests.col.decision')}</th>
                </tr>
            </thead>
            <tbody>
                {rows.map((r) => {
                    const status: RequestStatus = r.Status ?? 'open';
                    const name = showMember ? fullName({ Name: r.MemberName, Surname: r.MemberSurname }) : (memberName ?? '');
                    return (
                        <tr key={r.RequestID} data-testid={`requests-row-${String(r.RequestID)}`} data-status={status}>
                            {showMember ? (
                                <td>
                                    {r.MemberID
                                        ? <Link to={`/club/members/${String(r.MemberID)}`} className="table__link">{name || '—'}</Link>
                                        : (name || '—')}
                                    {r.MemberNo ? <div className="table__muted">{t('claims.memberNo', { no: r.MemberNo })}</div> : null}
                                </td>
                            ) : null}
                            <td style={{ whiteSpace: 'normal' }}>
                                {r.Kind === 'leave' ? (
                                    <>
                                        <strong>{t('claims.requests.leave')}</strong>
                                        {r.Note ? <div className="table__muted">{t('claims.requests.note', { note: r.Note })}</div> : null}
                                    </>
                                ) : (
                                    <>
                                        <strong>
                                            {t('claims.requests.correction', {
                                                field: r.Field && CORRECTION_FIELD_KEY[r.Field] ? t(CORRECTION_FIELD_KEY[r.Field]) : r.Field,
                                            })}
                                        </strong>
                                        <div>
                                            {r.OldValue !== undefined ? <>{requestValue(r.Field, r.OldValue)} <span aria-hidden="true">→</span> </> : null}
                                            <strong>{requestValue(r.Field, r.NewValue)}</strong>
                                        </div>
                                        {r.Note ? <div className="table__muted">{t('claims.requests.note', { note: r.Note })}</div> : null}
                                    </>
                                )}
                            </td>
                            <td>
                                {r.ByName || '—'}
                                <div className="table__muted">{formatDateTime(r.CreatedAt)}</div>
                            </td>
                            <td style={{ whiteSpace: 'normal' }}>
                                {status === 'open' && canDecide ? <RequestDecide request={r} name={name} onDone={onDone} /> : (
                                    <>
                                        <Badge tone={REQUEST_STATUS_TONE[status] ?? 'neutral'}>{REQUEST_STATUS_KEY[status] ? t(REQUEST_STATUS_KEY[status]) : status}</Badge>
                                        {status !== 'open' && (r.DecidedByName || r.DecidedAt) ? (
                                            <div className="table__muted">{[r.DecidedByName, r.DecidedAt ? formatDateTime(r.DecidedAt) : ''].filter(Boolean).join(' · ')}</div>
                                        ) : null}
                                        {status !== 'open' && r.DecideReason ? <div className="table__muted">{t('claims.requests.reason', { reason: r.DecideReason })}</div> : null}
                                    </>
                                )}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
};
