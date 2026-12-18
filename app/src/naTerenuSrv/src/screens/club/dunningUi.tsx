import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiscalNotice } from '@/components/FiscalNotice';
import {
    useDunningService, type CandidateStatus, type DunningState, type DunningStepKey, type MessageState,
} from '@library/services/dunningService';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Field, Notice } from '@/components/ui';
import { formatDay } from './membersUi';

/**
 * What the "Dužnici i opomene" screens share (task 15): the API's words as keys (so the code scan sees them), the
 * sub-navigation, THE STOP (why nothing goes: the statement too old, none yet, the club not active -- with the way to
 * Izvadci i uplate), and the pause button. No rule lives here: the API decides who gets what and checks every action.
 */
export const STEP_KEY: Record<DunningStepKey, string> = {
    before: 'dunning.step.before', after: 'dunning.step.after', warning: 'dunning.step.warning', monthly: 'dunning.step.monthly',
};
export const STEP_HINT_KEY: Record<DunningStepKey, string> = {
    before: 'dunning.stepHint.before', after: 'dunning.stepHint.after', warning: 'dunning.stepHint.warning', monthly: 'dunning.stepHint.monthly',
};
export const CANDIDATE_KEY: Record<CandidateStatus, string> = {
    due: 'dunning.status.due', sent: 'dunning.status.sent', stopped: 'dunning.status.stopped', paused: 'dunning.status.paused',
    paidToday: 'dunning.status.paidToday', noPayer: 'dunning.status.noPayer',
};
const CANDIDATE_TONE: Record<CandidateStatus, 'success' | 'warning' | 'danger' | 'neutral' | 'primary'> = {
    due: 'primary', sent: 'success', stopped: 'danger', paused: 'neutral', paidToday: 'success', noPayer: 'warning',
};
export const STATE_KEY: Record<MessageState, string> = {
    queued: 'dunning.state.queued', sending: 'dunning.state.sending', sent: 'dunning.state.sent', alerted: 'dunning.state.alerted',
    noEmail: 'dunning.state.noEmail', failed: 'dunning.state.failed', dropped: 'dunning.state.dropped',
};
export const DROP_KEY: Record<string, string> = {
    paid: 'dunning.drop.paid', cancelled: 'dunning.drop.cancelled', written_off: 'dunning.drop.written_off', paused: 'dunning.drop.paused',
    notActive: 'dunning.drop.notActive', payerGone: 'dunning.drop.payerGone',
};

export const CandidateBadge: React.FC<{ status: CandidateStatus; testid?: string }> = ({ status, testid }) => {
    const { t } = useTranslation('srv');
    return <span data-testid={testid}><Badge tone={CANDIDATE_TONE[status] ?? 'neutral'}>{t(CANDIDATE_KEY[status] ?? 'dunning.status.due')}</Badge></span>;
};

/** "3 dana prije dospijeća" / "7 dana nakon" / "svakih 30 dana" */
export const stepWhen = (t: (k: string, o?: Record<string, unknown>) => string, step: DunningStepKey, days: number): string =>
    (step === 'before' ? t('dunning.when.before', { n: Math.abs(days) }) : step === 'monthly' ? t('dunning.when.monthly', { n: days }) : t('dunning.when.after', { n: days }));

/** WHY NOTHING GOES TODAY (the API's Stop), with the way to fix it. Nothing when the club may send. */
export const StopNotice: React.FC<{ state: DunningState | null | undefined }> = ({ state }) => {
    const { t } = useTranslation('srv');
    if (!state || !state.Stop) return null;
    if (state.Stop === 'notActive') return <div data-testid="dunning-stop-notActive"><Notice kind="warning">{t('dunning.stop.notActive')}</Notice></div>;
    return (
        <div data-testid={`dunning-stop-${state.Stop}`}>
            <Notice kind="error">
                <strong>{t('dunning.stop.title')}</strong>{' '}
                {state.Stop === 'noStatement'
                    ? t('dunning.stop.noStatement')
                    : t('dunning.stop.statementOld', { day: formatDay(String(state.LastImportAt ?? '').slice(0, 10)), n: state.ImportAgeDays ?? 0, max: state.MaxAgeDays })}{' '}
                <Link to="/club/statements" data-testid="dunning-stop-import">{t('dunning.stop.import')}</Link>
            </Notice>
        </div>
    );
};

const TABS: ReadonlyArray<{ to: string; key: string; end?: boolean; testid: string }> = [
    { to: '/club/debtors', key: 'dunning.nav.debtors', end: true, testid: 'dunning-nav-debtors' },
    { to: '/club/debtors/today', key: 'dunning.nav.today', testid: 'dunning-nav-today' },
    { to: '/club/debtors/sent', key: 'dunning.nav.sent', testid: 'dunning-nav-sent' },
    { to: '/club/debtors/settings', key: 'dunning.nav.settings', testid: 'dunning-nav-settings' },
];
/** Dužnici · Danas · Poslano · Koraci i tekstovi */
export const DebtorsNav: React.FC = () => {
    const { t } = useTranslation('srv');
    return (
        <>
        <nav className="chips" aria-label={t('menu.debtors')} style={{ marginBottom: 12 }}>
            {TABS.map((tab) => (
                <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                    className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
            ))}
        </nav>
        <FiscalNotice />
        </>
    );
};

const addDays = (n: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * PAUSE A MEMBER'S REMINDERS (the treasurer, the president): an end day (after today, at most a year ahead) and a reason
 * (seen by these two roles only), asked in the confirmation; or END the pause that holds.
 */
export const PauseButtons: React.FC<{ memberID: number; pauseID?: number | null; until?: string | null; onDone: () => void; testid: string }> = ({ memberID, pauseID, until, onDone, testid }) => {
    const { t } = useTranslation('srv');
    const svc = useDunningService();
    const [day, setDay] = useState(addDays(30));
    const [reason, setReason] = useState('');
    const bad = !/^\d{4}-\d{2}-\d{2}$/.test(day) || day <= addDays(0) || day > addDays(366) ? t('dunning.pause.badDay')
        : reason.trim().length < 3 ? t('dunning.pause.needReason') : null;
    if (pauseID) {
        return (
            <ActionButton label={t('dunning.pause.end')} look="ghost" testid={`${testid}-end`}
                confirm={{ title: t('dunning.pause.endTitle'), body: t('dunning.pause.endBody', { day: formatDay(until ?? '') }) }}
                run={() => svc.pauseEnd(pauseID)} onDone={onDone} />
        );
    }
    return (
        <ActionButton label={t('dunning.pause.set')} look="ghost" testid={testid} confirmBlocked={bad}
            confirm={{
                title: t('dunning.pause.title'),
                okLabel: t('dunning.pause.ok'),
                body: (
                    <div className="formstack">
                        <p>{t('dunning.pause.body')}</p>
                        <Field label={t('dunning.pause.until')} htmlFor={`${testid}-until`}>
                            <input id={`${testid}-until`} type="date" className="input" value={day} min={addDays(1)} max={addDays(366)} data-testid={`${testid}-until`} onChange={(e) => setDay(e.target.value)} />
                        </Field>
                        <Field label={t('dunning.pause.reason')} htmlFor={`${testid}-reason`}>
                            <input id={`${testid}-reason`} className="input" value={reason} maxLength={300} data-testid={`${testid}-reason`} onChange={(e) => setReason(e.target.value)} />
                        </Field>
                        <p className="panel__hint">{t('dunning.pause.who')}</p>
                    </div>
                ),
            }}
            run={() => svc.pauseSet(memberID, day, reason.trim())} onDone={() => { setReason(''); onDone(); }} />
    );
};
