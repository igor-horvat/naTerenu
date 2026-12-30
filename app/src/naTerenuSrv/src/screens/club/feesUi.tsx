import React from 'react';
import { NavLink } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { FiscalNotice } from '@/components/FiscalNotice';
import {
    chargeName, formatEur, formatReference, type Charge, type ChargeFilter, type ChargeStatus, type FeeRuleKind, type FeeRuleReason, type FeeState,
    type IncomeType, type OpeningReason, type Rhythm,
} from '@library/services/feesService';
import { Badge } from '@/components/ui';
import i18n from '@/i18n';
import { formatDay } from './membersUi';

/**
 * What the "Članarine" screens share (task 12): the words of the API spelled out as keys (so the code scan sees them),
 * the sub-navigation, the money and status cells. No rule lives here: the API decides and sends.
 */
export const INCOME_KEY: Record<IncomeType, string> = {
    membership: 'fees.income.membership', training: 'fees.income.training', camp: 'fees.income.camp', event_fee: 'fees.income.event_fee', other: 'fees.income.other',
};
/** The one-paragraph explanation under the plan form's income type (PLAN §4.3 step 1). */
export const INCOME_HELP_KEY: Record<IncomeType, string> = {
    membership: 'fees.incomeHelp.membership', training: 'fees.incomeHelp.training', camp: 'fees.incomeHelp.camp', event_fee: 'fees.incomeHelp.event_fee',
    other: 'fees.incomeHelp.other',
};
export const RHYTHM_KEY: Record<Rhythm, string> = {
    monthly: 'fees.rhythm.monthly', season: 'fees.rhythm.season', term: 'fees.rhythm.term', one_off: 'fees.rhythm.one_off',
};
export const RULE_KIND_KEY: Record<FeeRuleKind, string> = { discount: 'fees.rule.kind.discount', exempt: 'fees.rule.kind.exempt', other_plan: 'fees.rule.kind.other_plan' };
export const RULE_REASON_KEY: Record<FeeRuleReason, string> = {
    sibling: 'fees.rule.reason.sibling', social: 'fees.rule.reason.social', scholarship: 'fees.rule.reason.scholarship', other: 'fees.rule.reason.other',
};
export const STATUS_KEY: Record<ChargeStatus, string> = {
    open: 'fees.status.open', partly: 'fees.status.partly', paid: 'fees.status.paid', cancelled: 'fees.status.cancelled', written_off: 'fees.status.written_off',
};
const STATUS_TONE: Record<ChargeStatus, 'success' | 'danger' | 'warning' | 'primary' | 'neutral'> = {
    open: 'primary', partly: 'warning', paid: 'success', cancelled: 'neutral', written_off: 'neutral',
};
export const FILTER_KEY: Record<ChargeFilter | 'all', string> = {
    all: 'fees.filter.all', unpaid: 'fees.filter.unpaid', overdue: 'fees.filter.overdue', paid: 'fees.filter.paid', cancelled: 'fees.filter.cancelled',
    written_off: 'fees.filter.written_off',
};
export const FEE_STATE_KEY: Record<FeeState, string> = { ok: 'fees.state.ok', warn: 'fees.state.warn', bad: 'fees.state.bad' };
const FEE_STATE_TONE: Record<FeeState, 'success' | 'warning' | 'danger'> = { ok: 'success', warn: 'warning', bad: 'danger' };
export const OPENING_REASON_KEY: Record<Exclude<OpeningReason, ''>, string> = {
    noMember: 'fees.openings.reason.noMember', noAmount: 'fees.openings.reason.noAmount', zero: 'fees.openings.reason.zero', left: 'fees.openings.reason.left',
    hasOpening: 'fees.openings.reason.hasOpening', twice: 'fees.openings.reason.twice', tooBig: 'fees.openings.reason.tooBig',
};
export const MONTH_KEY: Record<number, string> = {
    1: 'fees.month.1', 2: 'fees.month.2', 3: 'fees.month.3', 4: 'fees.month.4', 5: 'fees.month.5', 6: 'fees.month.6', 7: 'fees.month.7', 8: 'fees.month.8',
    9: 'fees.month.9', 10: 'fees.month.10', 11: 'fees.month.11', 12: 'fees.month.12',
};
export const MIN_REASON = 3;

export const lang = (): 'hr' | 'en' => (i18n.language === 'en' ? 'en' : 'hr');
/** 3500 -> "35,00 €" in the console's language. */
export const money = (cents: number | null | undefined): string => formatEur(cents, lang());

export const ChargeStatusBadge: React.FC<{ status: ChargeStatus; overdue?: number; testid?: string }> = ({ status, overdue, testid }) => {
    const { t } = useTranslation('srv');
    if (Number(overdue) === 1) return <span data-testid={testid}><Badge tone="danger">{t('fees.status.overdue')}</Badge></span>;
    return <span data-testid={testid}><Badge tone={STATUS_TONE[status] ?? 'neutral'}>{t(STATUS_KEY[status] ?? 'fees.status.open')}</Badge></span>;
};
export const FeeStateBadge: React.FC<{ state: FeeState | undefined; testid?: string }> = ({ state, testid }) => {
    const { t } = useTranslation('srv');
    const s: FeeState = state ?? 'ok';
    return <span data-testid={testid}><Badge tone={FEE_STATE_TONE[s]}>{t(FEE_STATE_KEY[s])}</Badge></span>;
};

/** "Trenarina U11 11/2026", "Početno stanje", "Početna pretplata". */
export const chargeTitle = (t: TFunction, c: Pick<Charge, 'Kind' | 'PlanName' | 'Period'>): string => {
    if (c.Kind === 'opening') return t('fees.kind.opening');
    if (c.Kind === 'opening_credit') return t('fees.kind.opening_credit');
    return chargeName(c.PlanName, c.Period);
};
/** A ledger line's title (EntryKind: charge | opening | opening_credit | payment -- task 14: its PlanName is the method). */
export const ledgerTitle = (t: TFunction, l: { EntryKind: string; PlanName: string; Period: string }): string => {
    if (l.EntryKind === 'opening') return t('fees.kind.opening');
    if (l.EntryKind === 'opening_credit') return t('fees.kind.opening_credit');
    if (l.EntryKind === 'payment') return l.PlanName === 'cash' ? t('fees.kind.paymentCash') : t('fees.kind.paymentBank');
    if (l.EntryKind === 'charge') return chargeName(l.PlanName, l.Period);
    return l.EntryKind;
};
export const referenceText = (c: Pick<Charge, 'Model' | 'Reference'>): string => formatReference(c.Model, c.Reference);
/** "20 %", "10,00 €", "20 % + 5,00 €". */
export const discountText = (r: { Percent: number; AmountCents: number }): string =>
    [Number(r.Percent) > 0 ? `${String(r.Percent)} %` : '', Number(r.AmountCents) > 0 ? money(r.AmountCents) : ''].filter(Boolean).join(' + ');
/** A rule in one line: "Popust 20 % (brat ili sestra)", "Oslobođenje (socijalni razlog)", "Drugi plan: Trenarina U9". */
export const ruleText = (t: TFunction, r: { Kind: FeeRuleKind; Reason: FeeRuleReason; Percent: number; AmountCents: number; OtherPlanName?: string | null }): string => {
    const reason = t(RULE_REASON_KEY[r.Reason] ?? 'fees.rule.reason.other');
    if (r.Kind === 'exempt') return t('fees.rule.exemptLine', { reason });
    if (r.Kind === 'other_plan') return t('fees.rule.otherPlanLine', { plan: r.OtherPlanName ?? '', reason });
    return t('fees.rule.discountLine', { off: discountText(r), reason });
};
export const fromTo = (t: TFunction, from: string | null, to: string | null): string => {
    if (!from && !to) return t('fees.rule.always');
    if (from && to) return t('fees.rule.fromTo', { from: formatDay(from), to: formatDay(to) });
    return from ? t('fees.rule.from', { from: formatDay(from) }) : t('fees.rule.to', { to: formatDay(to) });
};

const TABS: ReadonlyArray<{ to: string; key: string; end?: boolean; testid: string }> = [
    { to: '/club/fees', key: 'fees.nav.plans', end: true, testid: 'fees-nav-plans' },
    { to: '/club/fees/runs', key: 'fees.nav.runs', testid: 'fees-nav-runs' },
    { to: '/club/fees/charges', key: 'fees.nav.charges', testid: 'fees-nav-charges' },
    { to: '/club/fees/slips', key: 'fees.nav.slips', testid: 'fees-nav-slips' },
    { to: '/club/fees/members', key: 'fees.nav.cards', testid: 'fees-nav-cards' },
    { to: '/club/fees/rules', key: 'fees.nav.rules', testid: 'fees-nav-rules' },
    { to: '/club/fees/openings', key: 'fees.nav.openings', testid: 'fees-nav-openings' },
    // task 77
    { to: '/club/fees/instalments', key: 'fees.nav.instalments', testid: 'fees-nav-instalments' },
    { to: '/club/fees/credits', key: 'fees.nav.credits', testid: 'fees-nav-credits' },
];
/** The sub-navigation of "Članarine": Planovi · Obračun · Terećenja · Uplatnice (task 13) · Kartice članova · Popusti i oslobođenja · Početna stanja. */
export const FeesNav: React.FC = () => {
    const { t } = useTranslation('srv');
    return (
        <>
        <nav className="chips" aria-label={t('menu.fees')} style={{ marginBottom: 12 }}>
            {TABS.map((tab) => (
                <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                    className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
            ))}
        </nav>
        <FiscalNotice />
        </>
    );
};
