import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// Name a filter you keep coming back to (ported from busLineSrv).
//
// A filter that lives in the URL already pastes into a ticket. What is missing is the
// other half: the three or four views YOU open every week, which you would otherwise
// retype.
//
// Deliberately per-browser, in localStorage, and the panel says so. These are
// shortcuts, not shared state: putting them on the server would mean a table, an
// endpoint, a screen to manage them and a question about whose they are — to hold a
// query string somebody can also just bookmark. A bookmark is in fact the closer
// analogue, and this is a bookmark bar scoped to one screen.
//
// Presets are scoped to the PATH they were saved on. A "deletion requests only"
// filter means something on /audit and nothing at all on /users, and offering it
// there would be offering a broken link.

const KEY = 'naterenusrv_saved_filters';

interface Preset {
    name: string;
    path: string;
    search: string;
}

const read = (): Preset[] => {
    try {
        const raw = window.localStorage.getItem(KEY);
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? (parsed as Preset[]).filter((p) => p && p.name && p.path) : [];
    } catch {
        // A hand-edited or corrupt entry must not take the screen down with it.
        return [];
    }
};

const write = (presets: Preset[]): void => {
    try {
        window.localStorage.setItem(KEY, JSON.stringify(presets));
    } catch { /* private mode, quota — the feature simply does not persist */ }
};

export const SavedFilters: React.FC = () => {
    const { t } = useTranslation('srv');
    const location = useLocation();
    const navigate = useNavigate();
    const [presets, setPresets] = useState<Preset[]>(read);
    const [naming, setNaming] = useState(false);
    const [draft, setDraft] = useState('');

    // Another tab saving a preset should not leave this one showing a stale list.
    useEffect(() => {
        const onStorage = (e: StorageEvent) => { if (e.key === KEY) setPresets(read()); };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, []);

    const mine = presets.filter((p) => p.path === location.pathname);
    const current = location.search;
    // Saving the unfiltered view would create a preset that does nothing.
    const canSave = current.length > 1;
    const alreadySaved = mine.some((p) => p.search === current);

    const save = useCallback(() => {
        const name = draft.trim();
        if (!name) return;
        // Same name on the same screen replaces, rather than quietly making a second
        // entry that looks identical in the list.
        const next = [
            ...presets.filter((p) => !(p.path === location.pathname && p.name === name)),
            { name, path: location.pathname, search: current },
        ];
        setPresets(next);
        write(next);
        setDraft('');
        setNaming(false);
    }, [draft, presets, location.pathname, current]);

    const remove = (p: Preset) => {
        const next = presets.filter((x) => !(x.path === p.path && x.name === p.name));
        setPresets(next);
        write(next);
    };

    if (mine.length === 0 && !canSave) return null;

    return (
        <div className="savedfilters">
            {mine.map((p) => {
                const active = p.search === current;
                return (
                    <span key={p.name} className={`savedfilters__item${active ? ' savedfilters__item--active' : ''}`}>
                        <button
                            type="button"
                            className="savedfilters__apply"
                            onClick={() => navigate(`${p.path}${p.search}`)}
                            title={`${p.path}${p.search}`}
                        >
                            {p.name}
                        </button>
                        <button
                            type="button"
                            className="savedfilters__del"
                            onClick={() => remove(p)}
                            aria-label={t('savedFilters.forgetAria', { name: p.name })}
                            title={t('savedFilters.forgetTitle')}
                        >
                            ×
                        </button>
                    </span>
                );
            })}

            {naming ? (
                <span className="savedfilters__item">
                    <input
                        className="input savedfilters__name"
                        value={draft}
                        placeholder={t('savedFilters.namePlaceholder')}
                        autoFocus
                        maxLength={30}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') save();
                            if (e.key === 'Escape') { setNaming(false); setDraft(''); }
                        }}
                        aria-label={t('savedFilters.nameAria')}
                    />
                    <button type="button" className="savedfilters__apply" onClick={save} disabled={!draft.trim()}>
                        {t('common.save')}
                    </button>
                </span>
            ) : canSave && !alreadySaved ? (
                <button type="button" className="linkbtn savedfilters__add" onClick={() => setNaming(true)}>
                    + {t('savedFilters.add')}
                </button>
            ) : null}
        </div>
    );
};
