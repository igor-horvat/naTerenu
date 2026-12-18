import React from 'react';
import { LegalPage } from '@/screens/legal/LegalPage';
import { useSiteMeta } from '@/components/SiteMeta';
import { LEGAL_VERSIONS } from '@library/legal/legalVersions';

// Uvjeti korištenja (PLAN §2.6): a DRAFT, for everybody with an account (a board member, a
// coach, a parent or guardian, a member from 16). The club decides about its members, fees and
// records; we run the platform. What the first version does NOT do is said plainly: no payments
// through the app, no fiscalized receipts or e-invoices (PLAN §3.1 step 2, §4.3). Consumer-law
// points in the form of naRedu's LEGAL-naRedu.md §1 (reasons to block an account, reasons to
// change the terms). NOT reviewed by a lawyer (PLAN §10 step 3 (c)). A club's own contract with
// us (the plan, the DPA) is separate: /dpa is its public summary.
//
// SECTIONS must match the keys under `web.terms` in src/locales/*.json.
const SECTIONS = [
    'who',
    'what',
    'account',
    'children',
    'club',
    'money',
    'chat',
    'conduct',
    'liability',
    'changes',
    'law',
    'contact',
] as const;

export const TermsScreen: React.FC = () => {
    useSiteMeta('web.terms.metaTitle', 'web.terms.metaDescription');
    return <LegalPage prefix="web.terms" sections={SECTIONS} updated={LEGAL_VERSIONS.terms} draft />;
};
