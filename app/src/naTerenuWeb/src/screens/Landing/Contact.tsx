import React from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/ui';
import { CONTACT_EMAIL } from '@/site';
import { clubRequestIsMail, clubRequestLink } from '@/links';

// "Prijavite klub" (PLAN §2.6): a link to the club request in the app's web build (§3.1 step 1).
// Task 07 built that route (CLUB_REQUEST_PATH in src/site.ts; were it null the button would be
// a mailto); the e-mail stays beside it, for a board that wants to ask first. A mailto,
// not a form: a form would need an API route, spam handling and a place for what it collects.
// CONTACT_EMAIL is a PLACEHOLDER (src/site.ts).
export const Contact: React.FC = () => {
    const { t } = useTranslation();
    const byMail = clubRequestIsMail();

    return (
        <Section id="contact">
            <div className="contact">
                <div>
                    <h2 className="section__title" style={{ fontSize: 24 }}>{t('web.contact.title')}</h2>
                    <p className="section__sub">{t(byMail ? 'web.contact.subMail' : 'web.contact.sub')}</p>
                    {byMail ? null : (
                        <p className="section__sub">
                            {t('web.contact.questions')} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                        </p>
                    )}
                </div>
                <a className="btn btn--lg" href={clubRequestLink()}>
                    {byMail ? t('web.contact.ctaMail', { email: CONTACT_EMAIL }) : t('web.contact.cta')}
                </a>
            </div>
        </Section>
    );
};
