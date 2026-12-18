import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { bornLabel } from '@library/services/membersService';
import { groupFitsBirth, useSignupService, type ClubSignupRequest } from '@library/services/signupService';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDateTime } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { MIN_REASON } from './claimsUi';
import { SEX_KEY, formatDay, fullName } from './membersUi';
import { SIGNUP_RELATION_KEY, SignupStatusBadge, purposeText } from './signupUi';

/**
 * One sign-up request (/club/signups/:requestID; PLAN §3.3 step 4; task 11), for the president and the secretary:
 * everything the form carried -- who is joining (the OIB is opened for these two roles), the group wanted, the
 * sender and the other guardians, the answers to the club's questions, what was signed -- and the decision:
 *   ODOBRITE into a group (the member record is made with the next number and today as the joining date, claimed,
 *   the sender as guardian, the consents as signed), POSTAVITE PITANJE (the request stays open), ODBIJTE (a reason).
 * The API decides again and tells the sender (an alert and a mail).
 */
export const SignupRequestScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const svc = useSignupService();
    const navigate = useNavigate();
    const requestID = Number(useParams().requestID ?? 0);

    const [data, setData] = useState<ClubSignupRequest | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [groupID, setGroupID] = useState(0);
    const [question, setQuestion] = useState('');
    const [reason, setReason] = useState('');
    const [done, setDone] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!requestID) return;
        setLoading(true);
        const r = await svc.requestGet(requestID);
        setLoading(false);
        if (r.success && r.data) {
            setData(r.data); setError(null);
            setGroupID((g) => g || Number(r.data?.request.GroupID ?? 0));
        } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [requestID]);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('signup.request.title'), [
        { id: 'back', label: t('signup.request.back'), icon: '‹', onClick: () => navigate('/club/signups') },
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading },
    ], [loading, t], club?.ShortName);

    if (loading && !data) return <div className="page"><Spinner /></div>;
    if (!data) return <div className="page"><Notice kind="error">{error ?? t('common.error')}</Notice></div>;

    const q = data.request;
    const name = fullName(q);
    const open = q.Status === 'open';
    const frozen = club?.Status === 'closed' || club?.Status === 'paused';
    const notActive = club?.Status !== 'active';
    const group = data.groups.find((g) => g.GroupID === groupID);
    const relation = (r: string): string => (SIGNUP_RELATION_KEY[r] ? t(SIGNUP_RELATION_KEY[r]) : r);

    return (
        <div className="page" data-testid="signup-request-screen">
            {error ? <Notice kind="error">{error}</Notice> : null}
            {done ? <Notice kind="success">{done}</Notice> : null}

            <Panel title={name} actions={<SignupStatusBadge status={q.Status} testid="signup-request-status" />}
                hint={t('signup.request.sent', { by: q.ByName, at: formatDateTime(q.CreatedAt) })}>
                {q.SameOibMemberID ? (
                    <Notice kind="warning">
                        {t('signup.request.sameOib')}{' '}
                        <Link to={`/club/members/${String(q.SameOibMemberID)}`}>{t('signup.request.openMember')}</Link>
                    </Notice>
                ) : null}
                {!q.SameOibMemberID && q.SameNameMembers > 0 ? <Notice kind="warning">{t('signup.request.sameName')}</Notice> : null}
                <div className="kv">
                    <KV label={t('signup.request.who')}>{q.Who === 'self' ? t('signup.who.self') : t('signup.who.child')}</KV>
                    <KV label={t('members.form.birthDate')}>{formatDay(q.BirthDate) || t('common.dash')}</KV>
                    <KV label={t('members.form.sex')}>{q.Sex && SEX_KEY[q.Sex] ? t(SEX_KEY[q.Sex]) : t('common.dash')}</KV>
                    <KV label={t('signup.field.oib')}><span data-testid="signup-request-oib">{q.Oib ?? t('common.dash')}</span></KV>
                    <KV label={t('signup.field.address')}>{[q.Address, [q.PostalCode, q.City].filter(Boolean).join(' ')].filter(Boolean).join(', ') || t('common.dash')}</KV>
                    <KV label={t('signup.request.wanted')}>{q.GroupName || t('signup.noGroup')}</KV>
                    {q.KnownPerson === 1 && q.Who === 'child' ? <KV label={t('signup.request.person')}>{t('signup.request.knownPerson')}</KV> : null}
                    {q.Note ? <KV label={t('signup.request.note')}>{q.Note}</KV> : null}
                    {q.MemberID ? (
                        <KV label={t('signup.request.member')}>
                            <Link to={`/club/members/${String(q.MemberID)}`} data-testid="signup-request-member">{t('signup.request.openMember')}</Link>
                        </KV>
                    ) : null}
                    {q.Status !== 'open' && q.DecidedByName ? <KV label={t('signup.request.decidedBy')}>{q.DecidedByName} · {formatDateTime(q.DecidedAt)}</KV> : null}
                    {q.DecideReason ? <KV label={t('signup.request.reason')}>{q.DecideReason}</KV> : null}
                </div>
            </Panel>

            <Panel title={t('signup.request.contacts')} count={q.Contacts.length + 1}>
                <table className="table">
                    <thead><tr><th>{t('common.name')}</th><th>{t('members.form.relation')}</th><th>{t('common.email')}</th><th>{t('members.form.phone')}</th></tr></thead>
                    <tbody>
                        <tr>
                            <td>{q.ByName} <Badge tone="primary">{t('signup.request.sender')}</Badge></td>
                            <td>{q.Who === 'self' ? relation('self') : relation(q.Relation)}</td>
                            <td>{q.ByEmail || t('common.dash')}</td>
                            <td>{q.Phone || t('common.dash')}</td>
                        </tr>
                        {q.Contacts.map((c, i) => (
                            // eslint-disable-next-line react/no-array-index-key
                            <tr key={i}><td>{c.Name}</td><td>{relation(c.Relation)}</td><td>{c.Email || t('common.dash')}</td><td>{c.Phone || t('common.dash')}</td></tr>
                        ))}
                    </tbody>
                </table>
            </Panel>

            <Panel title={t('signup.request.answers')} count={q.Answers.length}>
                {q.Answers.length === 0 ? <EmptyState>{t('signup.request.noAnswers')}</EmptyState> : (
                    <div className="kv">
                        {q.Answers.map((a) => (
                            <KV key={a.QuestionID} label={a.Label}>{a.Kind === 'yesno' ? (a.Value === 'yes' ? t('common.yes') : t('common.no')) : a.Value}</KV>
                        ))}
                    </div>
                )}
            </Panel>

            <Panel title={t('signup.request.consents')} hint={t('signup.request.consentsHint')}>
                <div className="kv" data-testid="signup-request-consents">
                    {q.Consents.map((c) => (
                        <KV key={c.Purpose} label={purposeText(t, c.Purpose)}>
                            <Badge tone={c.Given === 1 ? 'success' : 'danger'}>{c.Given === 1 ? t('consents.state.given') : t('consents.state.refused')}</Badge>
                            {c.Version ? <span className="table__muted"> · {t('consents.version', { version: c.Version })}</span> : null}
                        </KV>
                    ))}
                </div>
            </Panel>

            {q.Question ? (
                <Panel title={t('signup.request.conversation')}>
                    <div className="kv">
                        <KV label={t('signup.request.asked', { by: q.QuestionByName, at: formatDateTime(q.QuestionAt) })}>{q.Question}</KV>
                        <KV label={q.AnswerAt ? t('signup.request.answeredAt', { at: formatDateTime(q.AnswerAt) }) : t('signup.request.answer')}>
                            <span data-testid="signup-request-answer">{q.Answer || <span className="table__muted">{t('signup.request.noAnswerYet')}</span>}</span>
                        </KV>
                    </div>
                </Panel>
            ) : null}

            {open ? (
                <Panel title={t('signup.decide.title')} hint={t('signup.decide.hint')}>
                    {frozen ? <Notice kind="warning">{club?.Status === 'closed' ? t('clubCommon.closed') : t('clubCommon.paused')}</Notice> : null}
                    {!frozen && notActive ? <Notice kind="info">{t('signup.decide.notActive')}</Notice> : null}
                    <div className="formstack">
                        <Field label={t('signup.decide.group')} htmlFor="signup-group">
                            <select id="signup-group" className="input input--select" style={{ maxWidth: 360 }} value={groupID} data-testid="signup-decide-group"
                                onChange={(e) => setGroupID(Number(e.target.value))}>
                                <option value={0}>{t('signup.decide.pickGroup')}</option>
                                {data.groups.map((g) => (
                                    <option key={g.GroupID} value={g.GroupID}>
                                        {g.Name}{bornLabel(g.BornFrom, g.BornTo) ? ` (${bornLabel(g.BornFrom, g.BornTo)})` : ''}{groupFitsBirth(g, q.BirthDate) ? '' : ` · ${t('signup.decide.otherAge')}`}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <div className="actionrow">
                            <ActionButton
                                label={t('signup.decide.approve')}
                                look="btn"
                                testid="signup-approve"
                                disabled={frozen || groupID === 0}
                                confirm={{
                                    title: t('signup.decide.approveTitle', { name, group: group?.Name ?? '' }),
                                    okLabel: t('signup.decide.approve'),
                                    body: t('signup.decide.approveBody'),
                                }}
                                run={() => svc.decide(requestID, 'approve', { groupID })}
                                onDone={() => { setDone(t('signup.decide.approved', { name })); void load(); }}
                            />
                            <ActionButton
                                label={t('signup.decide.question')}
                                look="ghost"
                                testid="signup-question"
                                disabled={frozen}
                                confirm={{
                                    title: t('signup.decide.questionTitle', { name }),
                                    okLabel: t('signup.decide.questionSend'),
                                    body: (
                                        <div style={{ display: 'grid', gap: 8 }}>
                                            <span>{t('signup.decide.questionBody')}</span>
                                            <Field label={t('signup.decide.questionText')} htmlFor="signup-question-text">
                                                <textarea id="signup-question-text" className="input" rows={3} maxLength={500} value={question} data-testid="signup-question-text"
                                                    onChange={(e) => setQuestion(e.target.value)} />
                                            </Field>
                                        </div>
                                    ),
                                }}
                                confirmBlocked={question.trim().length < MIN_REASON ? t('claims.reasonNeeded', { n: MIN_REASON }) : null}
                                run={() => svc.decide(requestID, 'question', { text: question.trim() })}
                                onDone={() => { setQuestion(''); setDone(t('signup.decide.asked')); void load(); }}
                            />
                            <ActionButton
                                label={t('signup.decide.refuse')}
                                look="ghost"
                                tone="danger"
                                testid="signup-refuse"
                                disabled={frozen}
                                confirm={{
                                    title: t('signup.decide.refuseTitle', { name }),
                                    okLabel: t('signup.decide.refuse'),
                                    body: (
                                        <div style={{ display: 'grid', gap: 8 }}>
                                            <span>{t('signup.decide.refuseBody')}</span>
                                            <Field label={t('signup.decide.refuseReason')} htmlFor="signup-refuse-reason">
                                                <input id="signup-refuse-reason" className="input" maxLength={300} value={reason} data-testid="signup-refuse-reason"
                                                    onChange={(e) => setReason(e.target.value)} />
                                            </Field>
                                        </div>
                                    ),
                                }}
                                confirmBlocked={reason.trim().length < MIN_REASON ? t('claims.reasonNeeded', { n: MIN_REASON }) : null}
                                run={() => svc.decide(requestID, 'refuse', { text: reason.trim() })}
                                onDone={() => { setReason(''); setDone(t('signup.decide.refused')); void load(); }}
                            />
                        </div>
                    </div>
                </Panel>
            ) : null}
        </div>
    );
};
