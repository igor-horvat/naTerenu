import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Per-route <title> and description, and `noindex` for a token page.
 *
 * index.html carries a hand-written Croatian set for crawlers and link previews that do not
 * run JavaScript; this hook layers the translated, route-specific one on top. A token page
 * (/invite, /verifyemail, /newpassword, /u) passes { noindex: true }: PLAN §2.6 wants it
 * never indexed. Its title is generic -- never a club's, a child's or a person's name -- because a
 * shared link's preview must not show them. .htaccess sends X-Robots-Tag for the same paths.
 */
export const useSiteMeta = (
    titleKey: string,
    descriptionKey: string,
    options?: { noindex?: boolean },
): void => {
    const { t, i18n } = useTranslation();
    const noindex = options?.noindex ?? false;

    useEffect(() => {
        const title = t(titleKey);
        const description = t(descriptionKey);
        document.title = title;

        const set = (selector: string, content: string) => {
            const tag = document.querySelector(selector);
            if (tag) tag.setAttribute('content', content);
        };
        set('meta[name="description"]', description);
        set('meta[property="og:title"]', title);
        set('meta[property="og:description"]', description);
        set('meta[name="twitter:title"]', title);
        set('meta[name="twitter:description"]', description);
        // i18n.language: changing the language retitles the page.
    }, [t, i18n.language, titleKey, descriptionKey]);

    useEffect(() => {
        if (!noindex) return;
        const existing = document.querySelector('meta[name="robots"]');
        if (existing) {
            const before = existing.getAttribute('content');
            existing.setAttribute('content', 'noindex, nofollow');
            return () => { if (before !== null) existing.setAttribute('content', before); };
        }
        const tag = document.createElement('meta');
        tag.name = 'robots';
        tag.content = 'noindex, nofollow';
        document.head.appendChild(tag);
        return () => { tag.remove(); };
    }, [noindex]);
};
