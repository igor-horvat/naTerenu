import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAdminService } from '@/services/adminService';
import { useClubsAdminService } from '@/services/clubsAdminService';
import { useClub } from '@/providers/ClubProvider';
import { visibleMenu } from '@/navigation/menu';

// The header search box, and the command palette — deliberately the same control
// (ported from busLineSrv by way of weAndMe).
//
// Commands are the menu entries this person can see (navigation/menu.ts), matched on the
// label and on `srv:menu.keywords.<key>` in the console's language. The data half asks
// the list endpoints that already search, five rows each: users (Role <= 1) and
// clubs (our admin, Role 0). A club's board gets the commands only.
//
// `/` focuses it from anywhere; the listener ignores the keypress while a field already
// has focus, otherwise typing a slash into a search would steal it.

interface Hit {
    kind: 'user' | 'club';
    key: string;
    title: string;
    subtitle: string;
    note: string;
    path: string;
}

const DEBOUNCE_MS = 250;
const HITS_PER_KIND = 5;

export const GlobalSearch: React.FC = () => {
    const { t } = useTranslation('srv');
    const { users } = useAdminService();
    const { clubs } = useClubsAdminService();
    const { access } = useClub();
    const navigate = useNavigate();

    const matchCommands = (value: string) => {
        const needle = value.trim().toLowerCase();
        if (!needle) return [];
        return visibleMenu(access)
            .map((e) => ({ label: t(`menu.${e.key}`), path: e.path, keywords: t(`menu.keywords.${e.key}`).toLowerCase() }))
            .filter((c) => c.label.toLowerCase().includes(needle) || c.keywords.includes(needle))
            .slice(0, 5);
    };

    const [term, setTerm] = useState('');
    const [hits, setHits] = useState<Hit[]>([]);
    // Resolved locally, so they are on screen before the request even leaves.
    const commands = matchCommands(term);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const [loading, setLoading] = useState(false);

    const inputRef = useRef<HTMLInputElement>(null);
    const boxRef = useRef<HTMLDivElement>(null);
    // Guards against a slow earlier query landing after a newer one.
    const seqRef = useRef(0);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== '/') return;
            const el = document.activeElement;
            const typing = el instanceof HTMLInputElement
                || el instanceof HTMLTextAreaElement
                || el instanceof HTMLSelectElement;
            if (typing) return;
            event.preventDefault();
            inputRef.current?.focus();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Close when the click lands outside — a dropdown that stays open over the screen
    // you just navigated to is worse than no dropdown.
    useEffect(() => {
        const onClick = (event: MouseEvent) => {
            if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', onClick);
        return () => document.removeEventListener('mousedown', onClick);
    }, []);

    useEffect(() => {
        const value = term.trim();
        if (!value) { setHits([]); setOpen(false); return; }
        // A command match alone is enough to open the dropdown, so the palette responds
        // before the search round trip finishes.
        setOpen(true);
        setActive(0);

        const timer = window.setTimeout(() => {
            const seq = ++seqRef.current;
            setLoading(true);
            const none = Promise.resolve(null);
            void Promise.all([
                access.platform ? users({ q: value, limit: HITS_PER_KIND }) : none,
                access.ourAdmin ? clubs({ q: value }) : none,
            ])
                .then(([u, b]) => {
                    if (seq !== seqRef.current) return;
                    const next: Hit[] = [];
                    for (const r of u?.success ? (u.data?.rows ?? []) : []) {
                        next.push({
                            kind: 'user',
                            key: `u${r.UserID}`,
                            title: r.Email,
                            subtitle: [r.Name, r.Surname].filter(Boolean).join(' '),
                            note: `#${r.UserID}`,
                            path: `/users/${r.UserID}`,
                        });
                    }
                    for (const r of (b?.success ? (b.data?.rows ?? []) : []).slice(0, HITS_PER_KIND)) {
                        next.push({
                            kind: 'club',
                            key: `c${r.ClubID}`,
                            title: r.ShortName,
                            subtitle: [r.LegalName, r.City].filter(Boolean).join(' · '),
                            note: `OIB ${r.Oib}`,
                            path: `/admin/clubs/${r.ClubID}`,
                        });
                    }
                    setHits(next);
                    setActive(0);
                    setOpen(true);
                })
                .finally(() => { if (seq === seqRef.current) setLoading(false); });
        }, DEBOUNCE_MS);

        return () => window.clearTimeout(timer);
        // The service functions come from a hook that returns a fresh object each render.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [term]);

    const goPath = (path: string) => {
        setOpen(false);
        setTerm('');
        inputRef.current?.blur();
        navigate(path);
    };

    // One flat keyboard list over commands then hits, so ↑/↓ walks the whole dropdown
    // rather than stopping at a section boundary.
    const total = commands.length + hits.length;
    const activate = (index: number) => {
        if (index < commands.length) goPath(commands[index].path);
        else goPath(hits[index - commands.length].path);
    };

    const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Escape') { setOpen(false); inputRef.current?.blur(); return; }
        if (!open || total === 0) return;
        if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => (i + 1) % total); }
        if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => (i - 1 + total) % total); }
        if (event.key === 'Enter') { event.preventDefault(); activate(active); }
    };

    return (
        <div className="gsearch" ref={boxRef}>
            <input
                ref={inputRef}
                type="search"
                className="input gsearch__input"
                placeholder={t('shell.search.placeholder')}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                onFocus={() => { if (hits.length) setOpen(true); }}
                onKeyDown={onKeyDown}
                aria-label={t('shell.search.aria')}
                autoComplete="off"
                spellCheck={false}
            />

            {open ? (
                <div className="gsearch__drop" role="listbox">
                    {commands.map((command, index) => (
                        <button
                            type="button"
                            key={command.path}
                            className={`gsearch__hit${index === active ? ' gsearch__hit--active' : ''}`}
                            onMouseEnter={() => setActive(index)}
                            onClick={() => goPath(command.path)}
                            role="option"
                            aria-selected={index === active}
                        >
                            <span className="gsearch__kind">{t('shell.search.goTo')}</span>
                            <span className="gsearch__body">
                                <span className="gsearch__title">{command.label}</span>
                            </span>
                            <span className="gsearch__note">{command.path}</span>
                        </button>
                    ))}

                    {total === 0 ? (
                        <div className="gsearch__empty">
                            {loading ? t('shell.search.searching') : t('shell.search.nothing', { term: term.trim() })}
                        </div>
                    ) : hits.map((hit, i) => {
                        const index = commands.length + i;
                        return (
                            <button
                                type="button"
                                key={hit.key}
                                className={`gsearch__hit${index === active ? ' gsearch__hit--active' : ''}`}
                                onMouseEnter={() => setActive(index)}
                                onClick={() => goPath(hit.path)}
                                role="option"
                                aria-selected={index === active}
                            >
                                <span className="gsearch__kind">{t(`shell.search.kind.${hit.kind}`)}</span>
                                <span className="gsearch__body">
                                    <span className="gsearch__title">{hit.title}</span>
                                    {hit.subtitle ? <span className="gsearch__sub">{hit.subtitle}</span> : null}
                                </span>
                                <span className="gsearch__note">{hit.note}</span>
                            </button>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
};
