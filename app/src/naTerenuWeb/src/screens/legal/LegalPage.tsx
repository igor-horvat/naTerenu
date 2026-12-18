import React from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '@/i18n';

/**
 * The layout of the four legal texts (terms, privacy, cookies, the DPA summary). They differ only
 * in their key prefix and their section list.
 *
 * Each section is `<prefix>.<id>` with a `.h` heading, an optional `.body` paragraph and an
 * optional `.points` array. Lists are read with returnObjects so a language can have more or
 * fewer bullets without a code change.
 *
 * `draft`: the text is OUR DRAFT, not the lawyer's (PLAN §10 step 3). The page says "Nacrt" at
 * the top, in every language, until the reviewed text replaces it; then drop the prop (and
 * bump the version, app/bin/CheckLegalVersions.sh).
 */

interface LegalPageProps {
    prefix: string;
    sections: readonly string[];
    /** ISO date this text last changed (the shared legalVersions.ts). Shown; it matters legally. */
    updated: string;
    draft?: boolean;
}

export const LegalPage: React.FC<LegalPageProps> = ({ prefix, sections, updated, draft }) => {
    const { t, i18n } = useTranslation();

    const points = (key: string): string[] => {
        const value = t(key, { returnObjects: true, defaultValue: [] });
        return Array.isArray(value) ? (value as string[]) : [];
    };

    const formattedDate = (() => {
        const d = new Date(`${updated}T12:00:00Z`);
        if (Number.isNaN(d.getTime())) return updated;
        return d.toLocaleDateString(dateLocale(), { year: 'numeric', month: 'long', day: 'numeric' });
    })();

    return (
        <article className="prose" lang={i18n.language}>
            <h1>{t(`${prefix}.title`)}</h1>
            {draft ? (
                <p className="draftmark" role="note" data-testid="draft-mark">
                    <strong>{t('web.legal.draft')}</strong>{t('web.legal.draftBody')}
                </p>
            ) : null}
            <p className="prose__updated">{t('web.legal.updated')}: {formattedDate}</p>
            <p>{t(`${prefix}.intro`)}</p>

            <nav className="prose__toc" aria-label={t('web.legal.contents')}>
                <strong>{t('web.legal.contents')}</strong>
                {sections.map((id) => (
                    <a key={id} href={`#${prefix}-${id}`}>{t(`${prefix}.${id}.h`)}</a>
                ))}
            </nav>

            {sections.map((id) => {
                const bullets = points(`${prefix}.${id}.points`);
                const body = t(`${prefix}.${id}.body`, { defaultValue: '' });
                return (
                    <section key={id}>
                        <h2 id={`${prefix}-${id}`}>{t(`${prefix}.${id}.h`)}</h2>
                        {body ? <p>{body}</p> : null}
                        {bullets.length ? (
                            <ul>
                                {bullets.map((line, index) => <li key={index}>{line}</li>)}
                            </ul>
                        ) : null}
                    </section>
                );
            })}
        </article>
    );
};
