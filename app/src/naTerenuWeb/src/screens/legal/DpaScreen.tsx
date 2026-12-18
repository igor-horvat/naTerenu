import React from 'react';
import { LegalPage } from '@/screens/legal/LegalPage';
import { useSiteMeta } from '@/components/SiteMeta';
import { NOTICE_VERSIONS } from '@library/legal/legalVersions';

// Obrada podataka za klubove (PLAN §2.6): THE PUBLIC SUMMARY of the data processing agreement
// (GDPR art. 28) between us and a club. A DRAFT: the agreement itself is the lawyer's (PLAN §10
// step 3 (a)) and is signed with each club before it goes active (§3.1 step 3; the signed PDF is
// on the club's contract record). This page is what a parent or a board member can read without
// the contract. A notice, never accepted in the app: its version is NOTICE_VERSIONS, which the
// API does not record.
//
// SECTIONS must match the keys under `web.dpa` in src/locales/*.json.
const SECTIONS = [
    'parties',
    'subject',
    'data',
    'instructions',
    'duties',
    'security',
    'subprocessors',
    'transfers',
    'rights',
    'breach',
    'end',
    'contact',
] as const;

export const DpaScreen: React.FC = () => {
    useSiteMeta('web.dpa.metaTitle', 'web.dpa.metaDescription');
    return <LegalPage prefix="web.dpa" sections={SECTIONS} updated={NOTICE_VERSIONS.dpa} draft />;
};
