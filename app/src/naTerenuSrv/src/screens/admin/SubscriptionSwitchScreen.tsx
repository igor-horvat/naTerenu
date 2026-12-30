import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { Badge, EmptyState, Field, KV, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { useSubscriptionsAdminService, type PlanLoss } from '@/services/subscriptionsAdminService';
import { SubscriptionsNav, zagrebDay } from './subscriptionsUi';

/** A club must be told this many days before (the API's TOLD_BEFORE_DAYS). */
const TOLD_BEFORE = 30;

/**
 * Pretplate › Kraj uvodnog razdoblja (our admin; task 84, PLAN §4.29): before `beta_all_free` goes off, which clubs would lose what on the planned
 * day, and telling them at least 30 days before. The API refuses the switch until every one of them was told (117405).
 */
export const SubscriptionSwitchScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useSubscriptionsAdminService();
    const [day, setDay] = useState(zagrebDay(TOLD_BEFORE));
    const [data, setData] = useState<PlanLoss | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [note, setNote] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [toldOn, setToldOn] = useState(zagrebDay());
    const [how, setHow] = useState('');

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.planLoss(day);
        setLoading(false);
        if (r.success && r.data) { setData(r.data); setError(null); } else { setData(null); setError(r.error ?? t('common.error')); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [day]);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('staffMenu.subscriptions'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading }], [loading, load, t]);

    const sw = data?.switch ?? null;
    const beta = Number(sw?.BetaAllFree ?? 1) === 1;
    const toTell = (data?.loss ?? []).filter((r) => Number(r.IsTold) !== 1);
    const mailOk = day >= zagrebDay(TOLD_BEFORE);
    const uses = (raw: string | null) => (raw ?? '').split(',').filter(Boolean).map((f) => t(`clubPlan.feature.${f}`)).join(', ');
    const told = (r: { data?: { clubs: number; mails: number; failed: number } }) => { if (r.data) setNote(t('subscriptionsAdmin.switch.told', { ...r.data })); };

    return (
        <div className="page" data-testid="admin-subscription-switch">
            <SubscriptionsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            {note ? <Notice kind="success">{note}</Notice> : null}
            <Panel title={t('subscriptionsAdmin.switch.title')} hint={t('subscriptionsAdmin.switch.hint')}>
                <div className="kv">
                    <KV label={t('subscriptionsAdmin.switch.beta')}><span data-testid="beta-state"><Badge tone={beta ? 'success' : 'neutral'}>{t(beta ? 'common.on' : 'common.off')}</Badge></span></KV>
                </div>
                <Field label={t('subscriptionsAdmin.switch.day')} htmlFor="sw-day">
                    <input id="sw-day" type="date" className="input" min={zagrebDay()} value={day} onChange={(e) => { if (e.target.value) setDay(e.target.value); }} />
                </Field>
                {!data ? (loading ? <Spinner /> : null) : data.loss.length === 0 ? <EmptyState>{t('subscriptionsAdmin.switch.nobody', { day: formatDate(sw?.Day) })}</EmptyState> : (
                    <div className="tablewrap">
                        <table className="table" data-testid="plan-loss">
                            <thead><tr><th>{t('adminClubs.col.club')}</th><th>{t('subscriptionsAdmin.switch.loses')}</th><th>{t('subscriptionsAdmin.switch.uses')}</th><th>{t('subscriptionsAdmin.switch.toldCol')}</th></tr></thead>
                            <tbody>
                                {data.loss.map((r) => (
                                    <tr key={r.ClubID}>
                                        <td><Link to={`/admin/subscriptions/${String(r.ClubID)}`} className="table__link">{r.ShortName}</Link></td>
                                        <td>{[Number(r.LosesUprava) === 1 ? t('plans.uprava') : '', Number(r.LosesCourts) === 1 ? t('subscriptionsAdmin.courts') : ''].filter(Boolean).join(' + ')}</td>
                                        <td style={{ whiteSpace: 'normal' }}>{uses(r.Uses) || '—'}</td>
                                        <td>{Number(r.IsTold) === 1 ? <Badge tone="success">{t('subscriptionsAdmin.switch.toldOn', { day: formatDate(r.ToldOn) })}</Badge>
                                            : <Badge tone="danger">{r.ToldOn ? t('subscriptionsAdmin.switch.toldLate', { day: formatDate(r.ToldOn) }) : t('subscriptionsAdmin.switch.notTold')}</Badge>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Panel>
            {toTell.length > 0 ? (
                <Panel title={t('subscriptionsAdmin.switch.tellTitle', { n: toTell.length })} hint={t('subscriptionsAdmin.switch.tellHint', { day: formatDate(day) })}>
                    <div className="actionrow">
                        <ActionButton label={t('subscriptionsAdmin.switch.mail')} look="btn" reauth disabled={!mailOk} disabledReason={t('subscriptionsAdmin.switch.mailLate')} testid="tell-mail"
                            confirm={{ title: t('subscriptionsAdmin.switch.mailTitle', { n: toTell.length }), body: t('subscriptionsAdmin.switch.mailBody', { day: formatDate(day) }) }}
                            run={async (_w, proof) => { const r = await svc.planNotice({ ClubIDs: toTell.map((x) => x.ClubID), FromDay: day, How: 'mail' }, proof); told(r); return r; }}
                            onDone={() => { void load(); }} />
                    </div>
                    <div className="formgrid">
                        <Field label={t('subscriptionsAdmin.switch.otherOn')} htmlFor="sw-told"><input id="sw-told" type="date" className="input" max={zagrebDay()} value={toldOn} onChange={(e) => setToldOn(e.target.value)} /></Field>
                        <Field label={t('subscriptionsAdmin.switch.otherHow')} htmlFor="sw-how"><input id="sw-how" className="input" maxLength={300} value={how} onChange={(e) => setHow(e.target.value)} /></Field>
                    </div>
                    <div className="actionrow">
                        <ActionButton label={t('subscriptionsAdmin.switch.other')} look="ghost" reauth disabled={how.trim().length < 3 || !toldOn} disabledReason={t('subscriptionsAdmin.switch.otherFirst')} testid="tell-other"
                            confirm={{ title: t('subscriptionsAdmin.switch.otherTitle', { n: toTell.length }), body: toTell.map((x) => x.ShortName).join(', ') }}
                            run={async (_w, proof) => { const r = await svc.planNotice({ ClubIDs: toTell.map((x) => x.ClubID), FromDay: day, How: 'other', ToldOn: toldOn, Note: how.trim() }, proof); told(r); return r; }}
                            onDone={() => { void load(); }} />
                    </div>
                </Panel>
            ) : null}
            <Panel title={t('subscriptionsAdmin.switch.flipTitle')} hint={t('subscriptionsAdmin.switch.flipHint')}>
                <div className="actionrow">
                    {beta ? (
                        <ActionButton label={t('subscriptionsAdmin.switch.off')} look="ghost" tone="danger" reauth testid="beta-off"
                            confirm={{ title: t('subscriptionsAdmin.switch.offTitle'), body: t('subscriptionsAdmin.switch.offBody') }}
                            run={(_w, proof) => svc.betaSet(false, proof)} onDone={() => { void load(); }} />
                    ) : (
                        <ActionButton label={t('subscriptionsAdmin.switch.on')} look="ghost" testid="beta-on" run={() => svc.betaSet(true)} onDone={() => { void load(); }} />
                    )}
                </div>
            </Panel>
        </div>
    );
};
