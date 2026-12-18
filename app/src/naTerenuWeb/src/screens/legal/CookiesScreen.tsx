import React from 'react';
import { LegalPage } from '@/screens/legal/LegalPage';
import { useSiteMeta } from '@/components/SiteMeta';
import { NOTICE_VERSIONS } from '@library/legal/legalVersions';

// Kolačići (PLAN §2.6): a DRAFT notice. What the site and the app's web build keep in the
// browser today: only what they need to work (the language, the theme, a signed-in session),
// no analytics and no advertising, so no consent banner. If that ever changes, this page and a
// consent banner come first. NOT reviewed by a lawyer (PLAN §10 step 3). A notice, never
// accepted: its version is NOTICE_VERSIONS, which the API does not record.
//
// SECTIONS must match the keys under `web.cookies` in src/locales/*.json.
const SECTIONS = [
    'what',
    'site',
    'app',
    'none',
    'control',
    'changes',
] as const;

export const CookiesScreen: React.FC = () => {
    useSiteMeta('web.cookies.metaTitle', 'web.cookies.metaDescription');
    return <LegalPage prefix="web.cookies" sections={SECTIONS} updated={NOTICE_VERSIONS.cookies} draft />;
};
