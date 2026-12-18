import React from 'react';
import { NavLink } from 'react-router-dom';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { EntryKind, EntrySource, TreasuryAccount, TreasuryEntry, TreasuryType } from '@library/services/treasuryService';
import { FiscalNotice } from '@/components/FiscalNotice';
import { Badge } from '@/components/ui';
import { ibanSpaced } from './statementsUi';

/**
 * What the Blagajna screens share (task 22): the API's words spelled out as keys (so the code scan sees them), the
 * sub-navigation (Unosi · Računi i zaključavanje · Knjige, task 23), the fiscal notice, an account's name, a type's name, the
 * entry's badges. No rule lives here: the API decides every action again (who, the closed month, storno, the numbers).
 */
export const KIND_KEY: Record<EntryKind, string> = { in: 'treasury.kind.in', out: 'treasury.kind.out', transfer: 'treasury.kind.transfer' };
export const SOURCE_KEY: Record<EntrySource, string> = { hand: 'treasury.source.hand', payment: 'treasury.source.payment', bank_line: 'treasury.source.bank_line' };

/** "Blagajna" | "HR29 2360 … (Banka)" */
export const accountLabel = (t: TFunction, a: { Kind: TreasuryAccount['Kind'] | string; Iban?: string | null; BankName?: string | null } | null | undefined): string => {
    if (!a) return '';
    if (a.Kind === 'cash') return t('treasury.cashBox');
    return `${ibanSpaced(a.Iban ?? '')}${a.BankName ? ` (${a.BankName})` : ''}`;
};

/** The type's name in the reader's language; a transfer and an untyped suggestion have none. */
export const typeLabel = (types: TreasuryType[], kind: string, code: string, lang: string): string => {
    if (!code || kind === 'transfer') return '';
    const x = types.find((y) => y.Direction === (kind === 'in' ? 'in' : 'out') && y.Code === code);
    return x ? (lang.startsWith('en') ? x.NameEn : x.NameHr) : code;
};

/** The entry's marks: suggested, storno, storno'd, locked (a closed month), attachments. */
export const EntryBadges: React.FC<{ e: Pick<TreasuryEntry, 'EntryID' | 'Status' | 'StornoOfEntryID' | 'StornoByEntryID' | 'Locked' | 'Files'> }> = ({ e }) => {
    const { t } = useTranslation('srv');
    return (
        <span className="chips" style={{ display: 'inline-flex', gap: 4 }}>
            {e.Status === 'suggested' ? <span data-testid={`treasury-suggested-${String(e.EntryID)}`}><Badge tone="warning">{t('treasury.badge.suggested')}</Badge></span> : null}
            {e.StornoOfEntryID ? <Badge tone="danger">{t('treasury.badge.storno')}</Badge> : null}
            {e.StornoByEntryID ? <Badge tone="neutral">{t('treasury.badge.stornoed')}</Badge> : null}
            {e.Locked ? <span title={t('treasury.badge.lockedHint')}><Badge tone="neutral">🔒 {t('treasury.badge.locked')}</Badge></span> : null}
            {e.Files ? <Badge tone="primary">📎 {e.Files}</Badge> : null}
        </span>
    );
};

const TABS: ReadonlyArray<{ to: string; key: string; end?: boolean; testid: string }> = [
    { to: '/club/treasury', key: 'treasury.nav.entries', end: true, testid: 'treasury-nav-entries' },
    { to: '/club/treasury/accounts', key: 'treasury.nav.accounts', testid: 'treasury-nav-accounts' },
    { to: '/club/treasury/books', key: 'treasury.nav.books', testid: 'treasury-nav-books' },
];
/** Unosi · Računi, zaključavanje i izvoz · Knjige (task 23) -- and the fiscal notice under it. */
export const TreasuryNav: React.FC<{ fiscalNotice?: number | null }> = ({ fiscalNotice }) => {
    const { t } = useTranslation('srv');
    return (
        <>
            <nav className="chips" aria-label={t('menu.treasury')} style={{ marginBottom: 12 }}>
                {TABS.map((tab) => (
                    <NavLink key={tab.to} to={tab.to} end={tab.end} data-testid={tab.testid}
                        className={({ isActive }) => `chip${isActive ? ' chip--on' : ''}`} style={{ textDecoration: 'none' }}>{t(tab.key)}</NavLink>
                ))}
            </nav>
            <FiscalNotice fiscalNotice={fiscalNotice} />
        </>
    );
};

/** "10/2026" from 'YYYYMM' */
export const monthText = (m: string | null | undefined): string => (m && m.length === 6 ? `${m.slice(4)}/${m.slice(0, 4)}` : '');

/** Zagreb's today as 'YYYY-MM-DD'. */
export const todayDay = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
