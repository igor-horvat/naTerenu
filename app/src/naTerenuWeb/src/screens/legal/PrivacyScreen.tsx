import React from 'react';
import { LegalPage } from '@/screens/legal/LegalPage';
import { useSiteMeta } from '@/components/SiteMeta';
import { LEGAL_VERSIONS } from '@library/legal/legalVersions';

// Pravila privatnosti (PLAN §2.6), the URL both stores require. A DRAFT written against what
// the first version does (PLAN §3-§5) and the GDPR art. 13 list (the form of naRedu's
// LEGAL-naRedu.md §1): two roles -- we are the controller for accounts and the platform, the
// CLUB is the controller of its members' data (the members list, fees, attendance, the dates of
// medical and criminal-record certificates, chat) and we process that for it (the DPA, /dpa).
// Children: a child's data is entered by the club and by a guardian; an own account only from
// 16. NOT reviewed by a lawyer (PLAN §10 step 3 (c)). The company's details are placeholders
// until the company form is decided (PLAN §10 step 7).
//
// SECTIONS must match the keys under `web.privacy` in src/locales/*.json.
const SECTIONS = [
    'controller',
    'roles',
    'collect',
    'children',
    'special',
    'purposes',
    'sharing',
    'transfers',
    'retention',
    'rights',
    'security',
    'changes',
    'contact',
] as const;

export const PrivacyScreen: React.FC = () => {
    useSiteMeta('web.privacy.metaTitle', 'web.privacy.metaDescription');
    // The date from the shared constant, so this page and a consent row cannot disagree.
    return <LegalPage prefix="web.privacy" sections={SECTIONS} updated={LEGAL_VERSIONS.privacy} draft />;
};
