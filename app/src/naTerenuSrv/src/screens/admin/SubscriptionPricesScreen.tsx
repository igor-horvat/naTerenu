import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionButton } from '@/components/ActionButton';
import { useHeaderTools } from '@/components/AppShell';
import { euro, parseEuro } from '@/components/clubParts';
import { Badge, Field, Notice, Panel, Spinner, formatDate } from '@/components/ui';
import { dateLocale } from '@/i18n';
import { useSubscriptionsAdminService, type SubscriptionList, type SubscriptionPrices } from '@/services/subscriptionsAdminService';
import { SubscriptionsNav, zagrebDay } from './subscriptionsUi';

const text = (cents: number): string => (Number(cents) / 100).toFixed(2).replace('.', ',');
const PRICE_KEYS = ['Tier1Max', 'Tier1Cents', 'Tier2Max', 'Tier2Cents', 'Tier3Cents', 'CourtCents', 'YearMonths'] as const;
type PriceKey = (typeof PRICE_KEYS)[number];
const isMoney = (k: PriceKey): boolean => k.endsWith('Cents');
const SETTING_KEYS = ['trial_days', 'starts_on', 'grace_days', 'remind_before_days', 'remind_after_days', 'iban', 'holder', 'address'] as const;
type SettingKey = (typeof SETTING_KEYS)[number];

/** Pretplate › Cijene i postavke (our admin; task 84): the price list as data (a new one from tomorrow at the earliest), the free days, the slip's account. */
export const SubscriptionPricesScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const svc = useSubscriptionsAdminService();
    const [data, setData] = useState<SubscriptionList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [from, setFrom] = useState(zagrebDay(1));
    const [price, setPrice] = useState<Record<PriceKey, string> | null>(null);
    const [setting, setSetting] = useState<Record<SettingKey, string> | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const r = await svc.list();
        setLoading(false);
        if (!r.success || !r.data) { setError(r.error ?? t('common.error')); return; }
        const d = r.data;
        setData(d); setError(null);
        const last = [...d.prices].sort((a, b) => a.ValidFrom.localeCompare(b.ValidFrom)).pop();
        if (last) setPrice(Object.fromEntries(PRICE_KEYS.map((k) => [k, isMoney(k) ? text(last[k]) : String(last[k])])) as Record<PriceKey, string>);
        setSetting(Object.fromEntries(SETTING_KEYS.map((k) => [k, d.settings[`subscription_${k}`] ?? ''])) as Record<SettingKey, string>);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);
    useHeaderTools(t('staffMenu.subscriptions'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); }, disabled: loading }], [loading, load, t]);

    if (!data || !price || !setting) return <div className="page"><SubscriptionsNav />{error ? <Notice kind="error">{error}</Notice> : <Spinner />}</div>;
    const money = (c: number) => euro(c, dateLocale());
    const numbers = Object.fromEntries(PRICE_KEYS.map((k) => [k, isMoney(k) ? (price[k].trim() === '' ? null : parseEuro(price[k])) : (/^\d+$/.test(price[k].trim()) ? Number(price[k]) : null)])) as Record<PriceKey, number | null>;
    const priceBad = PRICE_KEYS.some((k) => numbers[k] === null || Number(numbers[k]) < 0) || Number(numbers.Tier2Max) <= Number(numbers.Tier1Max) || from < zagrebDay(1);
    const settingBad = (['trial_days', 'grace_days', 'remind_before_days', 'remind_after_days'] as const).some((k) => !/^\d+$/.test(setting[k].trim())) || !setting.starts_on;
    const today = data.Today;
    const now = [...data.prices].filter((p) => p.ValidFrom <= today).sort((a, b) => a.ValidFrom.localeCompare(b.ValidFrom)).pop()?.ValidFrom;

    return (
        <div className="page" data-testid="admin-subscription-prices">
            <SubscriptionsNav />
            {error ? <Notice kind="error">{error}</Notice> : null}
            <Panel title={t('subscriptionsAdmin.prices.title')} hint={t('subscriptionsAdmin.prices.hint')}>
                <div className="tablewrap">
                    <table className="table" data-testid="subs-prices">
                        <thead><tr><th>{t('subscriptionsAdmin.prices.from')}</th><th>{t('plans.uprava')}</th><th>{t('subscriptionsAdmin.courts')}</th><th>{t('subscriptionsAdmin.prices.year')}</th></tr></thead>
                        <tbody>
                            {[...data.prices].sort((a, b) => b.ValidFrom.localeCompare(a.ValidFrom)).map((p) => (
                                <tr key={p.ValidFrom}>
                                    <td>{formatDate(p.ValidFrom)}{p.ValidFrom === now ? <> <Badge tone="success">{t('subscriptionsAdmin.prices.now')}</Badge></> : null}</td>
                                    <td>{t('subscriptionsAdmin.prices.tiers', { a: p.Tier1Max, pa: money(p.Tier1Cents), b: p.Tier2Max, pb: money(p.Tier2Cents), pc: money(p.Tier3Cents) })}</td>
                                    <td>{t('subscriptionsAdmin.prices.perCourt', { price: money(p.CourtCents) })}</td><td>{t('subscriptionsAdmin.prices.months', { n: p.YearMonths })}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <h3>{t('subscriptionsAdmin.prices.new')}</h3>
                <div className="formgrid">
                    <Field label={t('subscriptionsAdmin.prices.from')} htmlFor="pr-from"><input id="pr-from" type="date" className="input" min={zagrebDay(1)} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                    {PRICE_KEYS.map((k) => (
                        <Field key={k} label={t(`subscriptionsAdmin.prices.${k}`)} htmlFor={`pr-${k}`}>
                            <input id={`pr-${k}`} className="input" inputMode="decimal" value={price[k]} onChange={(e) => setPrice({ ...price, [k]: e.target.value })} />
                        </Field>
                    ))}
                </div>
                <div className="actionrow">
                    <ActionButton label={t('subscriptionsAdmin.prices.save')} look="btn" reauth disabled={priceBad} disabledReason={t('subscriptionsAdmin.prices.bad')} testid="prices-save"
                        confirm={{ title: t('subscriptionsAdmin.prices.saveTitle', { day: formatDate(from) }), body: t('subscriptionsAdmin.prices.saveBody') }}
                        run={(_w, proof) => svc.pricesSet({ ValidFrom: from, ...numbers } as SubscriptionPrices, proof)} onDone={() => { void load(); }} />
                </div>
            </Panel>
            <Panel title={t('subscriptionsAdmin.settings.title')} hint={t('subscriptionsAdmin.settings.hint')}>
                <div className="formgrid">
                    {SETTING_KEYS.map((k) => (
                        <Field key={k} label={t(`subscriptionsAdmin.settings.${k}`)} htmlFor={`set-${k}`}>
                            <input id={`set-${k}`} type={k === 'starts_on' ? 'date' : 'text'} className="input" value={setting[k]} onChange={(e) => setSetting({ ...setting, [k]: e.target.value })} />
                        </Field>
                    ))}
                </div>
                <div className="actionrow">
                    <ActionButton label={t('common.save')} look="btn" reauth disabled={settingBad} disabledReason={t('subscriptionsAdmin.settings.bad')} testid="settings-save"
                        confirm={{ title: t('subscriptionsAdmin.settings.saveTitle'), body: t('subscriptionsAdmin.settings.saveBody') }}
                        run={(_w, proof) => svc.settingsSet({
                            TrialDays: Number(setting.trial_days), StartsOn: setting.starts_on, GraceDays: Number(setting.grace_days), RemindBeforeDays: Number(setting.remind_before_days),
                            RemindAfterDays: Number(setting.remind_after_days), Iban: setting.iban.trim(), Holder: setting.holder.trim(), Address: setting.address.trim(),
                        }, proof)} onDone={() => { void load(); }} />
                </div>
            </Panel>
        </div>
    );
};
