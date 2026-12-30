import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useHeaderTools } from '@/components/AppShell';
import { Badge, Notice, Panel, Spinner } from '@/components/ui';
import { APP_VERSION } from '@/environment';

// Translation coverage — `bin/CheckI18nKeys.sh` as a screen (ported from busLineSrv).
//
// The script has always existed and takes a second to run. What it needs is a
// terminal and the repo, which is exactly what the person asking "is Hungarian
// finished?" usually does not have. It also only prints counts and names; here the
// missing key sits next to the English it is missing a translation OF, which is the
// thing you actually need in order to go and write one.
//
// THREE SETS, and none is a subset of another -- the same split the script makes:
//   * the shared strings (src/assets/i18n), with the `errorcode.*` block every client reads
//   * the `help` namespace: only the app's help screen reads it
//   * the `srv` namespace: this console's own screens (kept out of the phone bundle)
// Na Terenu is hr + en everywhere (PLAN §5.1); the app's own sets join in task 05, the
// site's in task 04.
// The language count is whatever the bundles below hold -- never a number written here.
//
// THIS IS A BUILD-TIME SNAPSHOT, and the screen says so. The files are compiled into
// this console, so it reports the repo as of the commit this console was built from.
// The console's one lazy route, so the locale files are not in every screen's chunk.

import sharedEN from '@assets/i18n/EN.json';
import sharedHR from '@assets/i18n/HR.json';
import helpEN from '@assets/i18n/help/EN.json';
import helpHR from '@assets/i18n/help/HR.json';
import srvEN from '@assets/i18n/srv/EN.json';
import srvHR from '@assets/i18n/srv/HR.json';

type Bundle = Record<string, unknown>;

/** A set's title and note are keys under `i18n.set.<id>` (title, note), read at render. */
type SetID = 'shared' | 'help' | 'srv';

interface LocaleSet {
    id: SetID;
    reference: string;
    bundles: Record<string, Bundle>;
}

const loadShared = async (): Promise<LocaleSet> => ({
    id: 'shared',
    reference: 'EN',
    bundles: { EN: sharedEN, HR: sharedHR },
});

const SETS: LocaleSet[] = [
    {
        id: 'help',
        reference: 'EN',
        bundles: { EN: helpEN, HR: helpHR },
    },
    {
        id: 'srv',
        reference: 'EN',
        bundles: { EN: srvEN as Bundle, HR: srvHR as Bundle },
    },
];

/**
 * Every language any set has, so the header counts what is really bundled. A function, not a module-level value (task
 * 75): a top-level `new Set(...)` is kept by the bundler even where nothing uses this screen, and with it every text file
 * above -- it put the whole srv and help texts into the klub build.
 */
const langCount = (): number => new Set(SETS.flatMap((s) => Object.keys(s.bundles))).size;

/**
 * Every leaf key, dotted.
 *
 * An ARRAY counts as one leaf, exactly as the script treats it: a list may
 * legitimately have a different number of bullets per language, and walking into it
 * would report a shorter German list as eleven missing keys.
 */
const leaves = (value: unknown, prefix = '', out: string[] = []): string[] => {
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
        for (const [k, v] of Object.entries(value as Bundle)) {
            leaves(v, prefix ? `${prefix}.${k}` : k, out);
        }
    } else {
        out.push(prefix);
    }
    return out;
};

/** The reference text for a key, so a missing translation can be acted on here. A list is a number of items. */
const textAt = (bundle: Bundle, key: string): string | { items: number } => {
    let node: unknown = bundle;
    for (const part of key.split('.')) {
        if (node === null || typeof node !== 'object') return '';
        node = (node as Bundle)[part];
    }
    if (typeof node === 'string') return node;
    return Array.isArray(node) ? { items: node.length } : '';
};

const SetPanel: React.FC<{ set: LocaleSet }> = ({ set }) => {
    const { t } = useTranslation('srv');
    const [open, setOpen] = useState<string | null>(null);
    const refText = (key: string): string => {
        const v = textAt(set.bundles[set.reference], key);
        return typeof v === 'string' ? v : t('i18n.listItems', { n: v.items });
    };

    const report = useMemo(() => {
        const ref = leaves(set.bundles[set.reference]);
        const refSet = new Set(ref);
        return {
            refCount: ref.length,
            rows: Object.entries(set.bundles)
                .filter(([lang]) => lang !== set.reference)
                .map(([lang, bundle]) => {
                    const keys = leaves(bundle);
                    const has = new Set(keys);
                    return {
                        lang,
                        count: keys.length,
                        missing: ref.filter((k) => !has.has(k)),
                        extra: keys.filter((k) => !refSet.has(k)),
                    };
                }),
        };
    }, [set]);

    const worst = report.rows.reduce((m, r) => Math.max(m, r.missing.length + r.extra.length), 0);

    return (
        <Panel
            title={t(`i18n.set.${set.id}.title`)}
            count={report.refCount}
            hint={t(`i18n.set.${set.id}.note`)}
            actions={worst === 0
                ? <Badge tone="success">{t('i18n.inStep')}</Badge>
                : <Badge tone="danger">{t('i18n.keysOut', { n: worst })}</Badge>}
        >
            <table className="table">
                <thead>
                    <tr>
                        <th>{t('i18n.col.language')}</th>
                        <th className="table__num">{t('i18n.col.keys')}</th>
                        <th className="table__num">{t('i18n.col.missing')}</th>
                        <th className="table__num">{t('i18n.col.extra')}</th>
                        <th />
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td><strong>{set.reference}</strong> <span className="table__muted">· {t('i18n.reference')}</span></td>
                        <td className="table__num">{report.refCount}</td>
                        <td className="table__num">—</td>
                        <td className="table__num">—</td>
                        <td />
                    </tr>
                    {report.rows.map((r) => {
                        const id = `${set.id}-${r.lang}`;
                        const off = r.missing.length + r.extra.length;
                        return (
                            <React.Fragment key={r.lang}>
                                <tr>
                                    <td>{r.lang}</td>
                                    <td className="table__num">{r.count}</td>
                                    <td className="table__num">
                                        {r.missing.length
                                            ? <Badge tone="danger">{r.missing.length}</Badge>
                                            : <span className="table__muted">0</span>}
                                    </td>
                                    <td className="table__num">
                                        {/* Extra is not harmless: a key no other language
                                            has is usually a rename that only landed here,
                                            so the OTHER languages are showing the raw key. */}
                                        {r.extra.length
                                            ? <Badge tone="warning">{r.extra.length}</Badge>
                                            : <span className="table__muted">0</span>}
                                    </td>
                                    <td>
                                        {off ? (
                                            <button type="button" className="linkbtn" onClick={() => setOpen(open === id ? null : id)}>
                                                {open === id ? t('i18n.hide') : t('i18n.showWhich')}
                                            </button>
                                        ) : null}
                                    </td>
                                </tr>
                                {open === id ? (
                                    <tr>
                                        <td colSpan={5}>
                                            {r.missing.length ? (
                                                <>
                                                    <div className="panel__hint">
                                                        {t('i18n.missingIn', { lang: r.lang, ref: set.reference })}
                                                    </div>
                                                    <div className="chart__table">
                                                        <table className="table">
                                                            <tbody>
                                                                {r.missing.map((k) => (
                                                                    <tr key={k}>
                                                                        <td className="mono">{k}</td>
                                                                        <td>{refText(k)}</td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </>
                                            ) : null}
                                            {r.extra.length ? (
                                                <>
                                                    <div className="panel__hint">
                                                        {t('i18n.extraIn', { lang: r.lang })}
                                                    </div>
                                                    <ul>
                                                        {r.extra.map((k) => <li key={k} className="mono">{k}</li>)}
                                                    </ul>
                                                </>
                                            ) : null}
                                        </td>
                                    </tr>
                                ) : null}
                            </React.Fragment>
                        );
                    })}
                </tbody>
            </table>
        </Panel>
    );
};

export const I18nScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    useHeaderTools(t('i18n.title'), [], [], t('i18n.subtitle', { sets: SETS.length + 1, langs: langCount() }));

    const [shared, setShared] = useState<LocaleSet | null>(null);
    const [sharedError, setSharedError] = useState<string | null>(null);
    useEffect(() => {
        let cancelled = false;
        loadShared()
            .then((set) => { if (!cancelled) setShared(set); })
            .catch((err: unknown) => { if (!cancelled) setSharedError(String(err)); });
        return () => { cancelled = true; };
    }, []);

    return (
        <div className="page">
            <Notice kind="info">
                {t('i18n.snapshotFrom')} <strong>{t('i18n.snapshotBuild', { version: APP_VERSION })}</strong>
                {t('i18n.snapshotRest')}{' '}
                <code className="mono">bin/CheckI18nKeys.sh --all</code> {t('i18n.snapshotLive')}
            </Notice>

            {shared
                ? <SetPanel set={shared} />
                : sharedError
                    ? <Notice kind="error">{t('i18n.sharedError', { error: sharedError })}</Notice>
                    : <Spinner label={t('i18n.sharedLoading')} />}
            {SETS.map((set) => <SetPanel key={set.id} set={set} />)}

            <Panel title={t('i18n.whyTitle')} hint={t('i18n.whyHint')}>
                <ul>
                    <li>{t('i18n.whyConsole')}</li>
                    <li>{t('i18n.whyArray')}</li>
                    <li>{t('i18n.whyExtra')}</li>
                </ul>
            </Panel>
        </div>
    );
};
