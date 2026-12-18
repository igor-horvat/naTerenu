import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminRefData } from '@/services/adminService';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { Badge, Notice, Panel, Spinner } from '@/components/ui';
import { dateLocale } from '@/i18n';

// The small lookup tables (busLineSrv's ReferenceScreen without trophies, 2026-10-13):
// languages and themes (GET /admin/ref-data, AdminRefData).
//
// Each row shows how many people depend on it, because the question before editing a
// lookup value is never "what does it say" — it is "how many am I about to affect".
//
// What is deliberately NOT editable here, and why:
//   * Whether a language is active (hr, en, de, it: the API's common/misc/languages.ts) --
//     a release, with its locale files.
//   * A language's ID or ISO, or adding one — a Languages row is half a language; the
//     other half is a locale file bundled into each app.
//   * A theme's ID — the apps read it positionally (0 System, 1 Dark, 2 Light).

const NameEditor: React.FC<{ kind: 'language' | 'theme'; id: number; name: string; users: number; onSaved: () => void }> = ({
    kind, id, name, users, onSaved,
}) => {
    const { t } = useTranslation('srv');
    const { refRename } = useAdminService();
    const [draft, setDraft] = useState(name);
    useEffect(() => { setDraft(name); }, [name]);
    const changed = draft.trim() !== name && draft.trim() !== '';
    return (
        <div className="actionrow actionrow--tight">
            <input
                className="input"
                value={draft}
                maxLength={50}
                onChange={(e) => setDraft(e.target.value)}
                aria-label={t(kind === 'language' ? 'reference.nameAriaLanguage' : 'reference.nameAriaTheme', { id })}
            />
            <ActionButton
                label={t('common.save')}
                pendingLabel={t('reference.saving')}
                disabled={!changed}
                disabledReason={t('reference.unchanged')}
                confirm={users > 0 ? {
                    title: t('reference.renameTitle', { n: users.toLocaleString(dateLocale()) }),
                    body: t('reference.renameBody'),
                    okLabel: t('reference.renameOk'),
                } : undefined}
                run={() => refRename(kind, id, draft.trim())}
                onDone={onSaved}
            />
        </div>
    );
};

export const ReferenceScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { refData } = useAdminService();
    const [data, setData] = useState<AdminRefData | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await refData();
        if (res.success && res.data) { setData(res.data); setError(null); } else setError(res.error ?? t('reference.loadError'));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(t('reference.title'), [{ id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } }],
        [load, i18n.language], t('reference.subtitle'));

    if (!data) return error ? <div className="page"><Notice kind="error">{error}</Notice></div> : <Spinner label={t('common.loading')} />;
    const reload = () => { void load(); };

    return (
        <div className="page">
            <Panel title={t('reference.languages')} count={data.languages.length} hint={t('reference.languagesHint')}>
                <table className="table">
                    <thead>
                        <tr>
                            <th className="table__num">ID</th>
                            <th>ISO</th>
                            <th>{t('reference.col.name')}</th>
                            <th>{t('reference.col.active')}</th>
                            <th className="table__num">{t('reference.col.accounts')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.languages.map((l) => (
                            <tr key={l.LangID}>
                                <td className="table__num">{l.LangID}</td>
                                <td className="mono">{l.LangISO}</td>
                                <td><NameEditor kind="language" id={l.LangID} name={l.LangName} users={Number(l.Users)} onSaved={reload} /></td>
                                <td>
                                    {Number(l.Active) === 1
                                        ? <Badge tone="success">{t('common.yes')}</Badge>
                                        : <span className="table__muted">{t('common.no')}</span>}
                                </td>
                                <td className="table__num">{Number(l.Users).toLocaleString(dateLocale())}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Panel>

            <Panel title={t('reference.themes')} count={data.themes.length} hint={t('reference.themesHint')}>
                <table className="table">
                    <thead>
                        <tr>
                            <th className="table__num">ID</th>
                            <th>{t('reference.col.name')}</th>
                            <th className="table__num">{t('reference.col.accounts')}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {data.themes.map((th) => (
                            <tr key={th.ThemeID}>
                                <td className="table__num">{th.ThemeID}</td>
                                <td><NameEditor kind="theme" id={th.ThemeID} name={th.ThemeName} users={Number(th.Users)} onSaved={reload} /></td>
                                <td className="table__num">{Number(th.Users).toLocaleString(dateLocale())}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Panel>
        </div>
    );
};
