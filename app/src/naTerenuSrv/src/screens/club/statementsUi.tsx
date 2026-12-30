import React from 'react';
import { NavLink } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { FiscalNotice } from '@/components/FiscalNotice';
import { chargeName, periodLabel } from '@library/services/feesService';
import type { CsvField, LineAllocation, LineStatus, NotFeeType, SuggestWhy } from '@library/services/statementsService';
import { Badge } from '@/components/ui';

/**
 * What the "Izvadci i uplate" screens share (task 14): the API's words spelled out as keys (so the code scan sees them),
 * the sub-navigation, the status badge. No rule lives here: the API matched the lines and decides every action again.
 */
export const LINE_STATUS_KEY: Record<LineStatus, string> = {
    matched: 'statements.status.matched', suggested: 'statements.status.suggested', unmatched: 'statements.status.unmatched',
    not_fee: 'statements.status.not_fee', ignored: 'statements.status.ignored', outgoing: 'statements.status.outgoing',
};
const LINE_STATUS_TONE: Record<LineStatus, 'success' | 'warning' | 'danger' | 'neutral' | 'primary'> = {
    matched: 'success', suggested: 'warning', unmatched: 'danger', not_fee: 'primary', ignored: 'neutral', outgoing: 'neutral',
};
export const WHY_KEY: Record<SuggestWhy, string> = {
    amountDiffers: 'statements.why.amountDiffers', chargePaid: 'statements.why.chargePaid', chargeClosed: 'statements.why.chargeClosed',
    manualOnly: 'statements.why.manualOnly', wrongDigit: 'statements.why.wrongDigit', noCharge: 'statements.why.noCharge', hintIban: 'statements.why.hintIban',
    hintName: 'statements.why.hintName', nameInText: 'statements.why.nameInText', payerContact: 'statements.why.payerContact', several: 'statements.why.several',
    // task 77: a family slip's reference with an amount that is not exact, or a charge on it changed since
    familyShort: 'statements.why.familyShort', familyOver: 'statements.why.familyOver', familyChanged: 'statements.why.familyChanged',
};
export const MATCH_KEY: Record<string, string> = {
    exact: 'statements.match.exact', member: 'statements.match.member', hint: 'statements.match.hint', name: 'statements.match.name', manual: 'statements.match.manual',
    family: 'statements.match.family',
};
export const NOT_FEE_KEY: Record<NotFeeType, string> = {
    ticket: 'statements.notFee.ticket', bar: 'statements.notFee.bar', rental: 'statements.notFee.rental', sponsorship: 'statements.notFee.sponsorship',
    donation: 'statements.notFee.donation', grant: 'statements.notFee.grant', other: 'statements.notFee.other', transfer: 'statements.notFee.transfer',
};
export const CSV_FIELD_KEY: Record<CsvField, string> = {
    date: 'statements.field.date', valueDate: 'statements.field.valueDate', amount: 'statements.field.amount', credit: 'statements.field.credit',
    debit: 'statements.field.debit', partyName: 'statements.field.partyName', partyIban: 'statements.field.partyIban', model: 'statements.field.model',
    reference: 'statements.field.reference', description: 'statements.field.description', bankRef: 'statements.field.bankRef', currency: 'statements.field.currency',
};
export const METHOD_KEY: Record<'bank' | 'cash', string> = { bank: 'statements.method.bank', cash: 'statements.method.cash' };

export const LineStatusBadge: React.FC<{ status: LineStatus; testid?: string }> = ({ status, testid }) => {
    const { t } = useTranslation('srv');
    return <span data-testid={testid}><Badge tone={LINE_STATUS_TONE[status] ?? 'neutral'}>{t(LINE_STATUS_KEY[status] ?? 'statements.status.unmatched')}</Badge></span>;
};

/** "Trenarina U11 11/2026" / "Početno stanje 10/2026" */
export const allocationTitle = (t: TFunction, a: Pick<LineAllocation, 'Kind' | 'PlanName' | 'Period'>): string =>
    (a.Kind === 'opening' ? `${t('fees.kind.opening')} ${periodLabel(a.Period)}` : chargeName(a.PlanName, a.Period)).trim();

/** "HR29 2360 0001 1023 4567 8" */
export const ibanSpaced = (iban: string): string => iban.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();

const TABS: ReadonlyArray<{ to: string; key: string; end?: boolean; testid: string }> = [
    { to: '/club/statements', key: 'statements.nav.statements', end: true, testid: 'statements-nav-statements' },
    { to: '/club/statements/payments', key: 'statements.nav.payments', testid: 'statements-nav-payments' },
];
/** Izvadci · Uplate */
export const StatementsNav: React.FC = () => {
    const { t } = useTranslation('srv');
    return (
        <>
        <nav className="chips" aria-label={t('menu.statements')} style={{ marginBottom: 12 }}>
            {TABS.map((tab) => (
                <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                    className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
            ))}
        </nav>
        <FiscalNotice />
        </>
    );
};
