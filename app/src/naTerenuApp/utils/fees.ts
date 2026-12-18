import type { TFunction } from 'i18next';
import { formatEur, periodLabel, type ChargeStatus } from '@library/services/feesService';
import i18n from '../i18n/i18n';

/**
 * The words of the fees API as keys (task 12), with their namespace so the code scan sees them; and the money in the
 * app's language. No rule lives here: the API decides and sends.
 */
export const CHARGE_STATUS_KEY: Record<ChargeStatus, string> = {
    open: 'app:fees.status.open', partly: 'app:fees.status.partly', paid: 'app:fees.status.paid', cancelled: 'app:fees.status.cancelled',
    written_off: 'app:fees.status.written_off',
};

export const feesLang = (): 'hr' | 'en' => (i18n.language === 'en' ? 'en' : 'hr');
/** 3500 -> "35,00 €" (hr) / "35.00 €" (en). */
export const money = (cents: number | null | undefined): string => formatEur(cents, feesLang());
/** "Trenarina U11 11/2026", "Početno stanje", "Pretplata iz početnog stanja". */
export const chargeTitle = (t: TFunction, c: { Kind?: string; EntryKind?: string; PlanName: string; Period: string }): string => {
    const kind = c.Kind ?? c.EntryKind ?? '';
    if (kind === 'opening') return t('app:fees.opening');
    if (kind === 'opening_credit') return t('app:fees.openingCredit');
    // task 14: a payment line of the card (its PlanName is the method)
    if (kind === 'payment') return c.PlanName === 'cash' ? t('app:fees.paymentCash') : t('app:fees.paymentBank');
    return `${c.PlanName} ${periodLabel(c.Period)}`.trim();
};
