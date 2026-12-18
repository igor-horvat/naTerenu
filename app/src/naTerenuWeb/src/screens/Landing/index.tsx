import React from 'react';
import { Hero } from '@/screens/Landing/Hero';
import { Features } from '@/screens/Landing/Features';
import { How } from '@/screens/Landing/How';
import { Faq } from '@/screens/Landing/Faq';
import { Contact } from '@/screens/Landing/Contact';
import { useSiteMeta } from '@/components/SiteMeta';

// The landing for club boards (PLAN §2.6): what the app does for a club, how a club starts,
// the questions a board asks, and "Prijavite klub". No prices in the first version.
export const LandingScreen: React.FC = () => {
    useSiteMeta('web.meta.homeTitle', 'web.meta.homeDescription');

    return (
        <>
            <Hero />
            <Features />
            <How />
            <Faq />
            <Contact />
        </>
    );
};
