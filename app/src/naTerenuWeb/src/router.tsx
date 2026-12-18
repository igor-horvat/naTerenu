import React, { Suspense, lazy } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';

import { SiteLayout } from '@/components/SiteLayout';
import { Spinner } from '@/components/ui';
import { LandingScreen } from '@/screens/Landing';

// Browser history, not hashes: the mailed links are plain paths built by the API (fixLinks,
// api/src/configs/hosts.ts), and public/.htaccess rewrites anything that is not a real file to
// index.html so every route below resolves on a cold load.
//
// The landing is bundled eagerly. The legal texts (long, rarely opened) and the link pages
// (which also pull in the shared errorcode section) are split off.
const PrivacyScreen = lazy(() => import('@/screens/legal/PrivacyScreen').then((m) => ({ default: m.PrivacyScreen })));
const TermsScreen = lazy(() => import('@/screens/legal/TermsScreen').then((m) => ({ default: m.TermsScreen })));
const CookiesScreen = lazy(() => import('@/screens/legal/CookiesScreen').then((m) => ({ default: m.CookiesScreen })));
const VerifyEmailScreen = lazy(() => import('@/screens/auth/VerifyEmailScreen').then((m) => ({ default: m.VerifyEmailScreen })));
const NewPasswordScreen = lazy(() => import('@/screens/auth/NewPasswordScreen').then((m) => ({ default: m.NewPasswordScreen })));
const InviteScreen = lazy(() => import('@/screens/auth/InviteScreen').then((m) => ({ default: m.InviteScreen })));
const DpaScreen = lazy(() => import('@/screens/legal/DpaScreen').then((m) => ({ default: m.DpaScreen })));
const ClubPageScreen = lazy(() => import('@/screens/club/ClubPageScreen').then((m) => ({ default: m.ClubPageScreen })));
const SlipScreen = lazy(() => import('@/screens/slip/SlipScreen').then((m) => ({ default: m.SlipScreen })));

const deferred = (node: React.ReactNode): React.ReactElement => (
    <Suspense fallback={<Spinner />}>{node}</Suspense>
);

const routes: RouteObject[] = [
    {
        element: <SiteLayout />,
        children: [
            // The landing for club boards (PLAN §2.6).
            { index: true, element: <LandingScreen /> },

            // The legal texts, drafts until the lawyer's (PLAN §10 step 3).
            { path: '/terms', element: deferred(<TermsScreen />) },
            { path: '/privacy', element: deferred(<PrivacyScreen />) },
            { path: '/cookies', element: deferred(<CookiesScreen />) },
            // The public summary of the data processing agreement between us and a club.
            { path: '/dpa', element: deferred(<DpaScreen />) },

            // The mailed links (PLAN §1.5). Token pages: noindex.
            { path: '/verifyemail/:uuid', element: deferred(<VerifyEmailScreen />) },
            { path: '/newpassword/:uuid', element: deferred(<NewPasswordScreen />) },
            { path: '/invite/:token', element: deferred(<InviteScreen />) },

            // A club's public page (PLAN §1.5, §2.6; task 11).
            { path: '/k/:slug', element: deferred(<ClubPageScreen />) },

            // The slip by link (PLAN §4.4; task 13): no account; the barcode, the copy buttons, the PDF. A token page
            // (noindex, a generic title); a dead link says why.
            { path: '/u/:token', element: deferred(<SlipScreen />) },

            // Unknown path: nothing a 404 could offer that the landing does not.
            { path: '*', element: <Navigate to="/" replace /> },
        ],
    },
];

export const router = createBrowserRouter(routes);
