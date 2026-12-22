import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { bornLabel } from '@library/services/membersService';
import { clubPublicLogoPath, useSignupService, type ClubPublicPage } from '@library/services/signupService';
import { config } from '@/environment';
import { ensureErrorCodes } from '@/i18n';
import { appWebLink } from '@/links';
import { useSiteMeta } from '@/components/SiteMeta';
import { Notice } from '@/components/ui';

// /k/<slug>: A CLUB'S PUBLIC PAGE (PLAN §1.5, §2.6, §5.12; task 11). No login, so it shows ONLY
// WHAT THE CLUB SWITCHED ON -- the name always; the logo, the sports, the groups that take new
// members and the contact each by the club's own switch -- and "Upiši se", which opens the club's
// sign-up form in the app's web build (<app>/k/<slug>/upis; the app itself when it is installed).
// NEVER A MEMBER'S, A COACH'S OR A PARENT'S NAME: the API's route carries none.
//
// The page is OFF BY DEFAULT. Off, not active and "no such club" are the same answer from the
// API (404, 117561) and the same "not found" here, so nobody learns which clubs are in.
// A found page is public and indexed in production (the sitemap is a fixed list: club pages are
// reached by their links); "not found" is noindex.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NOT_FOUND = ['117561', '42109'];

type State =
    | { kind: 'loading' }
    | { kind: 'notFound' }
    | { kind: 'failed'; message: string }
    | { kind: 'ok'; page: ClubPublicPage };

export const ClubPageScreen: React.FC = () => {
    const { t, i18n } = useTranslation();
    const slug = (useParams().slug ?? '').toLowerCase();
    const svc = useSignupService();
    const [state, setState] = useState<State>({ kind: 'loading' });
    const [logoOk, setLogoOk] = useState(true);

    useSiteMeta('web.clubPage.metaTitle', 'web.clubPage.metaDescription', { noindex: state.kind !== 'ok' });

    useEffect(() => {
        let alive = true;
        if (!SLUG_RE.test(slug) || slug.length > 60) { setState({ kind: 'notFound' }); return undefined; }
        setState({ kind: 'loading' });
        void (async () => {
            await ensureErrorCodes();
            const r = await svc.publicPage(slug);
            if (!alive) return;
            if (r.success && r.data?.club) setState({ kind: 'ok', page: r.data });
            else if (NOT_FOUND.includes(String(r.errorCode ?? ''))) setState({ kind: 'notFound' });
            else setState({ kind: 'failed', message: r.error ?? t('web.clubPage.failed') });
        })();
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slug]);

    // The club's own name in the tab once it is known (a public page, not a token page).
    useEffect(() => {
        if (state.kind === 'ok') document.title = t('web.clubPage.titleOf', { club: state.page.club.ShortName });
    }, [state, t, i18n.language]);

    if (state.kind === 'loading') {
        return <div className="clubpage" data-testid="club-page-loading"><div className="spinner" role="status" aria-label={t('web.clubPage.loading')} /></div>;
    }
    if (state.kind === 'notFound') {
        return (
            <div className="soon" data-testid="club-page-not-found">
                <span className="soon__icon" aria-hidden="true">🏟️</span>
                <h1 className="soon__title">{t('web.clubPage.notFoundTitle')}</h1>
                <p className="soon__body">{t('web.clubPage.notFoundBody')}</p>
                <Link className="btn btn--ghost" to="/">{t('web.auth.backToSite')}</Link>
            </div>
        );
    }
    if (state.kind === 'failed') {
        return <div className="clubpage" data-testid="club-page-failed"><Notice kind="error">{state.message}</Notice></div>;
    }

    const { club, sports, groups } = state.page;
    // Task 69: a sport in the reader's language (the API sends both names; Ostalo's typed one is the same in both).
    const en = (i18n.language ?? '').startsWith('en');
    const sportShown = (hr: string): string => (en ? sports.find((s) => s.Sport === hr)?.NameEn || hr : hr);
    const address = [club.Address, [club.PostalCode, club.City].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const website = club.Website && /^https?:\/\//i.test(club.Website) ? club.Website : club.Website ? `https://${club.Website}` : '';
    const hasContact = club.ShowContact === 1 && Boolean(address || club.ContactEmail || club.ContactPhone || website);

    return (
        <article className="clubpage" data-testid="club-page">
            <header className="clubpage__head">
                {club.HasLogo === 1 && logoOk ? (
                    <img className="clubpage__logo" src={`${config.api.baseUrl}${clubPublicLogoPath(club.Slug)}`} alt={t('web.clubPage.logoAlt', { club: club.ShortName })}
                        onError={() => setLogoOk(false)} data-testid="club-page-logo" />
                ) : null}
                <div>
                    <h1 className="clubpage__name" data-testid="club-page-name">{club.ShortName}</h1>
                    <p className="clubpage__legal">{[club.LegalName !== club.ShortName ? club.LegalName : '', club.City].filter(Boolean).join(' · ')}</p>
                </div>
            </header>

            <section className="clubpage__cta">
                {club.FormOpen === 1 ? (
                    <>
                        <a className="btn btn--lg" href={appWebLink(`k/${club.Slug}/upis`)} data-testid="club-page-signup">{t('web.clubPage.signup')}</a>
                        <p className="clubpage__hint">{t('web.clubPage.signupHint')}</p>
                    </>
                ) : <p className="clubpage__hint" data-testid="club-page-closed">{t('web.clubPage.formClosed')}</p>}
            </section>

            {club.ShowSports === 1 && sports.length > 0 ? (
                <section className="clubpage__block" data-testid="club-page-sports">
                    <h2 className="clubpage__title">{t('web.clubPage.sports')}</h2>
                    <ul className="clubpage__chips">{sports.map((s) => <li key={s.Sport}>{sportShown(s.Sport)}</li>)}</ul>
                </section>
            ) : null}

            {club.ShowGroups === 1 && groups.length > 0 ? (
                <section className="clubpage__block" data-testid="club-page-groups">
                    <h2 className="clubpage__title">{t('web.clubPage.groups')}</h2>
                    <ul className="clubpage__list">
                        {groups.map((g) => (
                            <li key={`${g.Sport}-${g.Name}`}>
                                <span className="clubpage__group">{g.Name}</span>
                                <span className="clubpage__meta">
                                    {[sports.length !== 1 ? sportShown(g.Sport) : '', bornLabel(g.BornFrom, g.BornTo) ? t('web.clubPage.born', { years: bornLabel(g.BornFrom, g.BornTo) }) : '']
                                        .filter(Boolean).join(' · ')}
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            ) : null}

            {hasContact ? (
                <section className="clubpage__block" data-testid="club-page-contact">
                    <h2 className="clubpage__title">{t('web.clubPage.contact')}</h2>
                    <ul className="clubpage__list clubpage__list--plain">
                        {address ? <li>{address}</li> : null}
                        {club.ContactEmail ? <li><a href={`mailto:${club.ContactEmail}`}>{club.ContactEmail}</a></li> : null}
                        {club.ContactPhone ? <li><a href={`tel:${club.ContactPhone.replace(/[^+\d]/g, '')}`}>{club.ContactPhone}</a></li> : null}
                        {website ? <li><a href={website} rel="noopener noreferrer nofollow" target="_blank">{club.Website}</a></li> : null}
                    </ul>
                </section>
            ) : null}

            <p className="clubpage__foot">{t('web.clubPage.foot')}</p>
        </article>
    );
};
