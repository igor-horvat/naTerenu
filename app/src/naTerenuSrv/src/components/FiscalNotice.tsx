import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useClubsService } from '@library/services/clubsService';
import { Notice } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';

/**
 * THE FISCAL NOTICE ON EVERY MONEY SCREEN (PLAN §3.1 step 2; task 07's switch, shown by task 22): a club outside the plain case
 * (in VAT, a profit-tax payer, or not an udruga) reads "Na Terenu ne izdaje fiskalizirane račune ni eRačune" on Članarine,
 * Izvadci i uplate, Dužnici i opomene and Blagajna (their sub-navigations carry this). The API's `tax.FiscalNotice`
 * (ClubTaxSwitchesGet) decides; it is read once per club and kept for the session.
 */
const seen = new Map<number, boolean>();

export const FiscalNotice: React.FC<{ fiscalNotice?: number | boolean | null }> = ({ fiscalNotice }) => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const clubs = useClubsService();
    const clubID = club?.ClubID ?? 0;
    const [show, setShow] = useState<boolean>(fiscalNotice != null ? Boolean(fiscalNotice) : (seen.get(clubID) ?? false));
    useEffect(() => {
        if (fiscalNotice != null) { setShow(Boolean(fiscalNotice)); return; }
        if (!clubID) return;
        if (seen.has(clubID)) { setShow(Boolean(seen.get(clubID))); return; }
        let alive = true;
        void clubs.get(clubID).then((r) => {
            const on = Boolean(r.success && Number(r.data?.tax?.FiscalNotice ?? 0) === 1);
            if (r.success) seen.set(clubID, on);
            if (alive) setShow(on);
        });
        return () => { alive = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clubID, fiscalNotice]);
    if (!show) return null;
    return <Notice kind="warning"><span data-testid="fiscal-notice">{t('clubSettings.tax.fiscalNotice')}</span></Notice>;
};
