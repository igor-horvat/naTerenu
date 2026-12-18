import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    useAdminService, type AdminAnnouncementRow, type AdminAnnouncementText, type AnnouncementLinkTarget,
} from '@/services/adminService';
import type { ApiResponse } from '@library/types';
import { useHeaderTools } from '@/components/AppShell';
import { ActionButton } from '@/components/ActionButton';
import { DataTable, type Column } from '@/components/DataTable';
import { Badge, Card, Field, Notice, formatDateTime } from '@/components/ui';

// The Home card every app build shows (ported from weAndMe's DB 25): how something
// unexpected is told to people on builds that know nothing about it. One card is shown
// at a time -- the newest live one -- in the person's language, else in English (the
// API's AnnouncementCurrentGet). Every save is audited (announcement.save). Nothing is
// deleted: an announcement is switched off.

/**
 * Languages' codes, Croatian first (the default). Na Terenu's active languages (the
 * API's common/misc/languages.ts): hr and en. EN is REQUIRED --
 * the API refuses an announcement without it (115673): every other language falls back to it.
 */
const LANGS = ['HR', 'EN'] as const;
type Lang = typeof LANGS[number];
type Texts = Record<Lang, { Title: string; Body: string }>;
const REQUIRED_LANG: Lang = 'EN';

const LINK_TARGETS: readonly AnnouncementLinkTarget[] = ['none', 'clubs'];

const emptyTexts = (): Texts =>
    Object.fromEntries(LANGS.map((l) => [l, { Title: '', Body: '' }])) as Texts;

/** ISO from the API -> the value a datetime-local input takes (the browser's own zone). */
const toLocalInput = (iso: string | null): string => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** datetime-local -> ISO 8601 (UTC), which the API's DTO takes. '' -> null. */
const fromLocalInput = (value: string): string | null => {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

interface Draft {
    AnnouncementID: number;
    LinkTarget: AnnouncementLinkTarget;
    StartsAt: string;
    EndsAt: string;
    IsActive: boolean;
    texts: Texts;
}

const newDraft = (): Draft => ({
    AnnouncementID: 0,
    LinkTarget: 'none',
    StartsAt: toLocalInput(new Date().toISOString()),
    EndsAt: '',
    IsActive: true,
    texts: emptyTexts(),
});

export const AnnouncementsScreen: React.FC = () => {
    const { t, i18n } = useTranslation('srv');
    const { announcements, saveAnnouncement } = useAdminService();

    const [rows, setRows] = useState<AdminAnnouncementRow[]>([]);
    const [texts, setTexts] = useState<AdminAnnouncementText[]>([]);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        const res = await announcements();
        setLoading(false);
        if (res.success && res.data) {
            setRows(res.data.announcements);
            setTexts(res.data.texts);
        } else {
            setNotice({ kind: 'error', text: res.error ?? t('announcements.loadError') });
        }
        // One-shot loader plus Refresh (the service hook is a fresh object each render).
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    useEffect(() => { void load(); }, [load]);

    useHeaderTools(
        t('announcements.title'),
        [
            { id: 'new', label: t('announcements.new'), icon: '+', onClick: () => { setNotice(null); setDraft(newDraft()); } },
            { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => { void load(); } },
        ],
        [load, i18n.language],
        t('announcements.subtitle'),
    );

    /** "hrvatski (HR)" -- the language's name in the console's language, with its code. */
    const langLabel = (lang: Lang) => `${t(`announcements.langName.${lang}`)} (${lang})`;
    const linkLabel = (target: string) =>
        ((LINK_TARGETS as readonly string[]).includes(target) ? t(`announcements.link.${target}`) : target);

    const edit = (row: AdminAnnouncementRow) => {
        const next = emptyTexts();
        for (const x of texts.filter((x) => x.AnnouncementID === row.AnnouncementID)) {
            if ((LANGS as readonly string[]).includes(x.LangISO)) next[x.LangISO as Lang] = { Title: x.Title, Body: x.Body };
        }
        setNotice(null);
        setDraft({
            AnnouncementID: row.AnnouncementID,
            LinkTarget: row.LinkTarget,
            StartsAt: toLocalInput(row.StartsAt),
            EndsAt: toLocalInput(row.EndsAt),
            IsActive: Number(row.IsActive) === 1,
            texts: next,
        });
    };

    // ActionButton's `run`: a refusal (ours or the API's) is shown next to the button.
    const save = async (): Promise<ApiResponse<unknown>> => {
        if (!draft) return { success: false, error: t('announcements.nothingToSave') };
        const startsAt = fromLocalInput(draft.StartsAt);
        const endsAt = fromLocalInput(draft.EndsAt);
        const filled = LANGS.filter((l) => draft.texts[l].Title.trim() !== '' || draft.texts[l].Body.trim() !== '');
        // The same rules the API applies (115673), said here before the round trip.
        if (!startsAt) return { success: false, error: t('announcements.needStart') };
        if (endsAt && endsAt <= startsAt) return { success: false, error: t('announcements.endBeforeStart') };
        if (!draft.texts[REQUIRED_LANG].Title.trim()) return { success: false, error: t('announcements.needEnglishTitle') };
        const untitled = filled.find((l) => draft.texts[l].Title.trim() === '');
        if (untitled) return { success: false, error: t('announcements.untitled', { lang: langLabel(untitled) }) };
        setNotice(null);
        const res = await saveAnnouncement({
            AnnouncementID: draft.AnnouncementID || undefined,
            LinkTarget: draft.LinkTarget,
            StartsAt: startsAt,
            EndsAt: endsAt,
            IsActive: draft.IsActive ? 1 : 0,
            Texts: filled.map((l) => ({ LangISO: l, Title: draft.texts[l].Title.trim(), Body: draft.texts[l].Body.trim() })),
        });
        if (res.success && res.data) {
            setNotice({ kind: 'success', text: t('announcements.saved', { id: res.data.AnnouncementID }) });
            setDraft(null);
            void load();
        }
        return res;
    };

    const langsOf = (id: number) => texts.filter((x) => x.AnnouncementID === id).map((x) => x.LangISO).join(' ');
    // The title in the console's language when the announcement has one, else the English one.
    const titleOf = (id: number) => {
        const mine = i18n.language === 'en' ? 'EN' : 'HR';
        const own = texts.filter((x) => x.AnnouncementID === id);
        return (own.find((x) => x.LangISO === mine) ?? own.find((x) => x.LangISO === REQUIRED_LANG))?.Title ?? t('common.dash');
    };

    const columns: Array<Column<AdminAnnouncementRow>> = [
        { key: 'id', header: '#', sortValue: (r) => r.AnnouncementID, render: (r) => String(r.AnnouncementID) },
        {
            key: 'state', header: t('announcements.col.state'), sortValue: (r) => Number(r.IsLive) * 2 + Number(r.IsActive),
            render: (r) => (Number(r.IsLive) === 1
                ? <Badge tone="success">{t('announcements.state.live')}</Badge>
                : Number(r.IsActive) === 1
                    ? <Badge tone="neutral">{t('announcements.state.scheduled')}</Badge>
                    : <Badge tone="danger">{t('announcements.state.off')}</Badge>),
        },
        { key: 'title', header: t('announcements.col.title'), render: (r) => titleOf(r.AnnouncementID) },
        { key: 'from', header: t('common.from'), sortValue: (r) => r.StartsAt, render: (r) => formatDateTime(r.StartsAt) },
        { key: 'to', header: t('common.to'), render: (r) => (r.EndsAt ? formatDateTime(r.EndsAt) : t('announcements.untilOff')) },
        { key: 'link', header: t('announcements.col.button'), render: (r) => linkLabel(r.LinkTarget) },
        { key: 'langs', header: t('announcements.col.languages'), render: (r) => <code>{langsOf(r.AnnouncementID)}</code> },
        {
            key: 'edit', header: '',
            render: (r) => <button type="button" className="btn btn--ghost" onClick={() => edit(r)}>{t('common.edit')}</button>,
        },
    ];

    const setText = (lang: Lang, field: 'Title' | 'Body', value: string) =>
        setDraft((d) => (d ? { ...d, texts: { ...d.texts, [lang]: { ...d.texts[lang], [field]: value } } } : d));

    return (
        <div className="page">
            {notice ? <Notice kind={notice.kind}>{notice.text}</Notice> : null}

            {draft ? (
                <Card title={draft.AnnouncementID
                    ? t('announcements.editTitle', { id: draft.AnnouncementID })
                    : t('announcements.newTitle')}
                >
                    <p className="table__muted">{t('announcements.help')}</p>
                    <div className="tablebar" style={{ flexWrap: 'wrap', gap: 12 }}>
                        <Field label={t('announcements.starts')} htmlFor="ann-start">
                            <input id="ann-start" type="datetime-local" className="input" value={draft.StartsAt}
                                onChange={(e) => setDraft({ ...draft, StartsAt: e.target.value })} />
                        </Field>
                        <Field label={t('announcements.ends')} htmlFor="ann-end">
                            <input id="ann-end" type="datetime-local" className="input" value={draft.EndsAt}
                                onChange={(e) => setDraft({ ...draft, EndsAt: e.target.value })} />
                        </Field>
                        <Field label={t('announcements.col.button')} htmlFor="ann-link">
                            <select id="ann-link" className="input" value={draft.LinkTarget}
                                onChange={(e) => setDraft({ ...draft, LinkTarget: e.target.value as AnnouncementLinkTarget })}>
                                {LINK_TARGETS.map((target) => <option key={target} value={target}>{linkLabel(target)}</option>)}
                            </select>
                        </Field>
                        <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                            <input type="checkbox" checked={draft.IsActive} onChange={(e) => setDraft({ ...draft, IsActive: e.target.checked })} />
                            {t('announcements.active')}
                        </label>
                    </div>
                    {LANGS.map((lang) => (
                        <div key={lang} style={{ marginTop: 12 }}>
                            <Field
                                label={t(lang === REQUIRED_LANG ? 'announcements.titleLabelRequired' : 'announcements.titleLabel', { lang: langLabel(lang) })}
                                htmlFor={`ann-${lang}-t`}
                            >
                                <input id={`ann-${lang}-t`} className="input" maxLength={80} value={draft.texts[lang].Title}
                                    onChange={(e) => setText(lang, 'Title', e.target.value)} />
                            </Field>
                            <Field label={t('announcements.bodyLabel', { lang: langLabel(lang) })} htmlFor={`ann-${lang}-b`}>
                                <textarea id={`ann-${lang}-b`} className="input" rows={3} maxLength={500} value={draft.texts[lang].Body}
                                    onChange={(e) => setText(lang, 'Body', e.target.value)} />
                            </Field>
                        </div>
                    ))}
                    <div className="actionrow" style={{ marginTop: 12 }}>
                        {/* Saving a live announcement puts it on every Home screen at once;
                            a draft that is off or starts later asks nothing. */}
                        <ActionButton
                            look="btn"
                            label={t('common.save')}
                            pendingLabel={t('announcements.saving')}
                            confirm={draft.IsActive && (fromLocalInput(draft.StartsAt) ?? '') <= new Date().toISOString()
                                ? {
                                    title: t('announcements.publishTitle'),
                                    body: t('announcements.publishBody'),
                                    okLabel: t('announcements.publishOk'),
                                }
                                : undefined}
                            run={save}
                        />
                        <button type="button" className="btn btn--ghost" onClick={() => setDraft(null)}>{t('common.cancel')}</button>
                    </div>
                </Card>
            ) : null}

            <Card title={t('announcements.title')}>
                <DataTable
                    columns={columns}
                    rows={rows}
                    rowKey={(r) => r.AnnouncementID}
                    loading={loading}
                    error={null}
                    emptyMessage={t('announcements.empty')}
                />
            </Card>
        </div>
    );
};
