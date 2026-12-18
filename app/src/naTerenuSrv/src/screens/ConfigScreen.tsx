import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminConfigRow } from '@/services/adminService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Card, Notice, Spinner, formatDateTime } from '@/components/ui';
import { APP_VERSION } from '@/environment';

// Release & configuration (2026-10-13; busLineSrv's Configuration + Release screens,
// cut down to Na Terenu's AppConfig). The version gate is the reason it exists: POST /login
// and GET /check/version compare the client's version against
// `min_required_version_<app>`, and bumping that row was a hand-typed UPDATE.
//
// The apps (api/src/common/misc/appVersion.ts APP_NAMES): `naterenu` (the app for parents,
// players, coaches and the board, on a phone and as its web build), `srv` (this console), `web` (the site and
// the mailed links). Only `naterenu` is in the stores (STORE_APP_NAMES), so only it has
// store links and the "announce in 1 hour" hold.
//
// The rules the API enforces (configKeys.ts), stated on the screen as well:
//   * a minimum can never be above the RELEASED version of the same app (115207) -- a
//     phone floor above what is on the store shelf bricks every install;
//   * every minimum wants the password; the released version and the dates do not;
//   * the unsuffixed rows answer only for clients too old to send an AppName.
//
// The switch (maintenance) is on System, not here.
//
// ANNOUNCING (DB 53, busLineSrv's "Announce in 1 hour", 2026-10-22). The phone app's
// released version is also its ANNOUNCEMENT: GET /check/version hands it out as
// `latestVersion`, and every install below it shows "New version available" on Home.
// Google Play shows a rolled-out release about an hour later, so an announcement made
// at roll-out sends Android to a store page with no update yet. "Save, announce in 1
// hour" first writes `announce_from_<app>` (now + 1 h), then the version; the API holds
// `latestVersion` back until then. If the second write fails the hold is cleared at
// once. A plain Save of the released version also ends a hold, and "Announce now"
// clears one by hand.

type AppSuffix = '' | '_naterenu' | '_srv' | '_web';

interface AppDef {
    suffix: AppSuffix;
    /** config.app.<id>.title / .note */
    id: 'naterenu' | 'srv' | 'web' | 'fallback';
    /** A phone app with its own store listings: store links and the "announce in 1 hour" hold. */
    phone?: true;
}

const APPS: AppDef[] = [
    { suffix: '_naterenu', id: 'naterenu', phone: true },
    { suffix: '_srv', id: 'srv' },
    { suffix: '_web', id: 'web' },
    { suffix: '', id: 'fallback' },
];

/** A phone app's store links: `store_url_ios_<app>` / `store_url_android_<app>`. */
const storeKeysOf = (suffix: AppSuffix) => [
    { key: `store_url_ios${suffix}`, titleKey: 'config.storeIos' },
    { key: `store_url_android${suffix}`, titleKey: 'config.storeAndroid' },
];

/** A phone app's announcement hold: `announce_from_<app>`. */
const announceKeyOf = (suffix: AppSuffix): string => `announce_from${suffix}`;

const ANNOUNCE_DELAY_MS = 60 * 60 * 1000;

/** The instant an announcement is held until, when it is still in the future. */
const heldUntil = (row: AdminConfigRow | undefined, now = Date.now()): Date | null => {
    const raw = (row?.ConfigValue ?? '').trim();
    if (!raw) return null;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) && ms > now ? new Date(ms) : null;
};

/** One editable row: the value, a draft, and a Save that knows whether it needs the password. */
const ConfigField: React.FC<{
    row: AdminConfigRow | undefined;
    configKey: string;
    label: string;
    placeholder?: string;
    floor?: boolean;
    /** A phone app's released version: offer "announce in 1 hour" (that app's announce_from_<app> row). */
    announceRow?: AdminConfigRow;
    onSaved: () => void;
}> = ({ row, configKey, label, placeholder, floor, announceRow, onSaved }) => {
    const { t } = useTranslation('srv');
    const { configSet } = useAdminService();
    const current = row?.ConfigValue ?? '';
    const [draft, setDraft] = useState(current);
    // A reload (after another field saved) must not leave a stale draft behind.
    useEffect(() => { setDraft(current); }, [current]);
    const changed = draft.trim() !== current;
    const announceKey = announceRow?.ConfigKey ?? '';

    if (!row) return <div className="configrow"><span className="configrow__key">{label}</span><span className="table__muted">{t('config.noRow')}</span></div>;

    return (
        <div className="configrow">
            <span className="configrow__key" title={configKey}>
                {label}
                <span className="configrow__when">{t('config.changedAt', { when: formatDateTime(row.DateLC) })}</span>
            </span>
            <input
                className="input configrow__input"
                value={draft}
                placeholder={placeholder}
                onChange={(e) => setDraft(e.target.value)}
                aria-label={label}
                spellCheck={false}
                disabled={!row.Writable}
            />
            <ActionButton
                label={t('common.save')}
                pendingLabel={t('config.saving')}
                disabled={!changed || !row.Writable}
                disabledReason={row.Writable ? t('config.unchanged') : t('config.notWritable')}
                reauth={floor}
                confirm={floor ? {
                    title: t('config.floorConfirmTitle', { key: configKey, value: draft.trim() }),
                    body: t('config.floorConfirmBody'),
                    okLabel: t('config.floorConfirmOk'),
                } : undefined}
                run={async (_w, proof) => {
                    // Saving a new released version announces it NOW: a hold still
                    // pending from an earlier "in 1 hour" is ended first.
                    if (announceRow && heldUntil(announceRow)) {
                        const cleared = await configSet(announceKey, '');
                        if (!cleared.success) return cleared;
                    }
                    return configSet(configKey, draft.trim(), proof);
                }}
                onDone={onSaved}
            />
            {announceRow ? (
                <ActionButton
                    label={t('config.saveAnnounceLater')}
                    pendingLabel={t('config.saving')}
                    disabled={!changed || !row.Writable || !announceRow.Writable}
                    disabledReason={!changed ? t('config.unchanged') : t('config.notWritable')}
                    confirm={{
                        title: t('config.announceConfirmTitle', { version: draft.trim() }),
                        body: t('config.announceConfirmBody'),
                        okLabel: t('config.announceConfirmOk'),
                    }}
                    run={async () => {
                        const hold = await configSet(announceKey, new Date(Date.now() + ANNOUNCE_DELAY_MS).toISOString());
                        if (!hold.success) return hold;
                        const saved = await configSet(configKey, draft.trim());
                        // The version did not go in: drop the hold at once, so it cannot
                        // keep the PREVIOUS announcement off the phones for an hour.
                        if (!saved.success) await configSet(announceKey, '');
                        return saved;
                    }}
                    onDone={onSaved}
                />
            ) : null}
        </div>
    );
};

/** While an announcement is held back: until when, and "Announce now". */
const AnnounceHold: React.FC<{ configKey: string; row: AdminConfigRow | undefined; onSaved: () => void }> = ({ configKey, row, onSaved }) => {
    const { t } = useTranslation('srv');
    const { configSet } = useAdminService();
    const [now, setNow] = useState(Date.now());
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(timer);
    }, []);
    const until = heldUntil(row, now);
    if (!until) return null;
    const minutes = Math.max(1, Math.round((until.getTime() - now) / 60_000));
    return (
        <Notice kind="info">
            {t('config.holdNotice', { when: formatDateTime(until.toISOString()), minutes })}{' '}
            <ActionButton
                label={t('config.announceNow')}
                look="btn"
                run={() => configSet(configKey, '')}
                onDone={onSaved}
            />
        </Notice>
    );
};

export const ConfigScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { configList } = useAdminService();
    const [rows, setRows] = useState<AdminConfigRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await configList();
        if (res.success && res.data) { setRows(res.data.rows); setError(null); } else setError(res.error ?? t('config.loadError'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('config.title'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } }], [load, t],
        t('config.subtitle'));

    const byKey = useMemo(() => new Map((rows ?? []).map((r) => [r.ConfigKey, r])), [rows]);
    const shown = new Set<string>(APPS.flatMap((a) => [
        `app_version${a.suffix}`, `min_required_version${a.suffix}`, `min_required_version_expire${a.suffix}`,
        ...(a.phone ? [announceKeyOf(a.suffix), ...storeKeysOf(a.suffix).map((k) => k.key)] : []),
    ]));
    const others = (rows ?? []).filter((r) => !shown.has(r.ConfigKey));

    if (!rows) return error ? <div className="page"><Notice kind="error">{error}</Notice></div> : <Spinner label={t('config.loading')} />;

    const reload = () => { void load(); };

    return (
        <div className="page">
            <Notice kind="info">{t('config.intro')}</Notice>

            {APPS.map((app) => {
                const released = byKey.get(`app_version${app.suffix}`)?.ConfigValue;
                const floor = byKey.get(`min_required_version${app.suffix}`)?.ConfigValue;
                const announceKey = announceKeyOf(app.suffix);
                return (
                    <Card key={app.suffix || 'fallback'} title={t(`config.app.${app.id}.title`)}>
                        <p className="table__muted">{t(`config.app.${app.id}.note`, { version: APP_VERSION })}</p>
                        <p>
                            <Badge tone="neutral">{t('config.releasedBadge', { version: released ?? t('common.dash') })}</Badge>{' '}
                            <Badge tone={floor && floor !== '0.0.1' ? 'warning' : 'neutral'}>{t('config.minimumBadge', { version: floor ?? t('common.dash') })}</Badge>
                        </p>
                        {app.phone ? <p className="table__muted">{t('config.announceNote')}</p> : null}
                        {app.phone ? <AnnounceHold configKey={announceKey} row={byKey.get(announceKey)} onSaved={reload} /> : null}
                        <div className="configlist">
                            <ConfigField
                                row={byKey.get(`app_version${app.suffix}`)}
                                configKey={`app_version${app.suffix}`}
                                label={t('config.released')}
                                placeholder="1.2.0"
                                announceRow={app.phone ? byKey.get(announceKey) : undefined}
                                onSaved={reload}
                            />
                            <ConfigField row={byKey.get(`min_required_version${app.suffix}`)} configKey={`min_required_version${app.suffix}`} label={t('config.minimum')} placeholder="1.0.0" floor onSaved={reload} />
                            <ConfigField row={byKey.get(`min_required_version_expire${app.suffix}`)} configKey={`min_required_version_expire${app.suffix}`} label={t('config.expire')} placeholder="2099-12-31" onSaved={reload} />
                        </div>
                        {app.phone ? (
                            <>
                                <h3 className="card__title" style={{ marginTop: 18 }}>{t('config.storeTitle')}</h3>
                                <p className="table__muted">{t('config.storeNote')}</p>
                                <div className="configlist">
                                    {storeKeysOf(app.suffix).map((k) => (
                                        <ConfigField key={k.key} row={byKey.get(k.key)} configKey={k.key} label={t(k.titleKey)} placeholder="https://…" onSaved={reload} />
                                    ))}
                                </div>
                            </>
                        ) : null}
                    </Card>
                );
            })}

            <Card title={t('config.othersTitle')}>
                <p className="table__muted">{t('config.othersNote')}</p>
                <table className="table">
                    <tbody>
                        {others.map((r) => (
                            <tr key={r.ConfigKey}>
                                <td className="mono">{r.ConfigKey}</td>
                                <td>{r.ConfigValue === '' ? <span className="table__muted">{t('config.empty')}</span> : r.ConfigValue}</td>
                                <td className="table__muted">{formatDateTime(r.DateLC)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
        </div>
    );
};
