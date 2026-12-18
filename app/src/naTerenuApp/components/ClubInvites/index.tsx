import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CLAIM_RELATIONS, useMembersService, type ClaimRelation } from '@library/services/membersService';

import { Ask } from '../Ask';
import { BottomButton } from '../BottomButton';
import { Choice } from '../Choice';
import { Page } from '../Page';
import { PageAnswer } from '../PageAnswer';
import { ScreenHeader } from '../ScreenHeader';
import { SwipeBackWrapper } from '../SwipeBackWrapper';
import { Tile } from '../Tile';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { usePersons } from '../../hooks/usePersons';
import { useMemberships } from '../../hooks/useMemberships';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { RELATION_KEY } from '../../utils/labels';
import { formatBirthDate } from '../../utils/birthDate';
import { fullName } from '../../utils/members';
import { toneColors } from '../../utils/tone';
import {
    clubInviteTile, inviteAcceptReason, inviteDecision, inviteOutcome, inviteRelation, isSelfInvite,
} from '../../utils/clubsView';
import { makeStyles } from './styles';

/**
 * The clubs' invitations waiting for me (task 10, PLAN §3.2): a club tied a member record to my verified e-mail -- "NK Primjer
 * vas je povezao s članom Luka H." -- and I confirm or decline. The list is the persons store's `clubInvites` (hooks/usePersons
 * reads it with my people); the API sends each only to its addressee.
 *
 * **Task 60 (one hand; docs/LAYOUT-ONE-HAND.md §2 Početna's "Poziv kluba" and "Moji klubovi", Appendix A.3 item 36)**: ONE TILE
 * per invitation (`ClubInviteTiles`, in Moji klubovi and Moja djeca; Početna draws its own Poziv kluba tile with the same words,
 * utils/clubsView.ts `clubInviteTile`) opening **THE INVITATION'S PAGE** (`ClubInvitePage`, an inner level of the screen it is
 * on), one page per invitation, so its testIDs are unique (`club-invite-<id>-accept`, …; the old card's were the same on every
 * card):
 *   a guardian's   the hint and "Pozivnica vrijedi do …"; **Ja sam** mama · tata · skrbnik as `Choice`s (the club's word
 *                  preselected when it is one of the three, as before: the API answers 117547 without one); with
 *                  `MatchPersonID` -- a child I already have with that name and birth date -- **Je li to isto dijete?** Da · Ne
 *   my own         (`IsSelf`: an adult member, or a child's own account from 16) nothing to choose
 * and **Odbijte · Prihvatite** at the bottom: Prihvatite is off with the old refusal above it until it may go; **Odbijte asks on
 * the page** with the old alert's words (`Ask`, its own level over the page). It sends the old call (`inviteDecision`); the API
 * decides every one of these again and its sentence is shown. After an answer my people and my memberships are read again, and
 * the page says what happened (the old notice), Gotovo at the bottom.
 */

/** Each invitation a tile (Moji klubovi, Moja djeca): nothing when none waits. */
export function ClubInviteTiles({ onOpen }: { onOpen: (inviteID: number) => void }) {
    const { t } = useTranslation('app');
    const sizes = useSizes();
    const styles = useThemedStyles(makeStyles);
    const invites = usePersonsStore((s) => s.clubInvites);
    if (invites.length === 0) return null;
    return (
        <View style={[styles.group, { gap: sizes.gap }]} testID="club-invites">
            {invites.map((inv) => {
                const tile = clubInviteTile(inv, t);
                return <Tile key={inv.InviteID} label={tile.label} value={tile.value} context={tile.context} onPress={() => onOpen(inv.InviteID)} testID={`club-invite-${inv.InviteID}`} />;
            })}
        </View>
    );
}

/** One invitation's page, its question (Odbijte) a level of its own over it. `onBack` is the screen's (the page's ‹ Natrag). */
export function ClubInvitePage({ inviteID, onBack }: { inviteID: number; onBack: () => void }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const api = useMembersService();
    const { loadPersons } = usePersons();
    const { loadMemberships } = useMemberships();
    const live = usePersonsStore((s) => s.clubInvites.find((i) => i.InviteID === inviteID) ?? null);
    // The answer takes it off the list: the page keeps drawing what it showed, with what happened.
    const kept = useRef(live);
    if (live) kept.current = live;
    const inv = live ?? kept.current;
    const children = usePersonsStore((s) => s.children);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    /** What I said I am (absent = the club's word, when it is one of the three). */
    const [picked, setPicked] = useState<ClaimRelation | undefined>(undefined);
    /** "Is it the same child?": absent = not answered. */
    const [same, setSame] = useState<boolean | undefined>(undefined);
    const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [outcome, setOutcome] = useState<string | null>(null);
    const [asking, setAsking] = useState(false);
    const id = `club-invite-${inviteID}`;

    const decide = async (accept: boolean) => {
        if (!inv) return;
        const relation = inviteRelation(inv, picked);
        if (accept && inviteAcceptReason(inv, relation, same)) return;
        setBusy(accept ? 'accept' : 'decline');
        setError(null);
        const d = inviteDecision(inv, accept, relation, same);
        const res = await api.inviteDecide(inv.InviteID, accept, d.relation, d.personID);
        if (!res.success) {
            setBusy(null);
            setError(res.error ?? t('clubInvite.failed'));
            return;
        }
        await Promise.all([loadPersons(), loadMemberships()]);
        setBusy(null);
        setAsking(false);
        setOutcome(inviteOutcome(inv, accept, t));
    };
    const closeAsk = () => { if (busy) return; setError(null); setAsking(false); };

    const header = <ScreenHeader title={t('home.tile.clubInvite')} back={{ label: t('common.back'), onPress: onBack }} />;
    if (!inv) return <View style={styles.container}><Page header={header}>{null}</Page></View>;

    const self = isSelfInvite(inv);
    const relation = inviteRelation(inv, picked);
    const match = !self && inv.MatchPersonID ? children.find((c) => c.PersonID === inv.MatchPersonID) ?? null : null;
    const reasonKey = outcome ? null : inviteAcceptReason(inv, relation, same);
    const off = busy !== null || isOffline;
    const tile = clubInviteTile(inv, t);
    const bottom = outcome
        ? <BottomButton label={t('whatIs.done')} look="secondary" onPress={onBack} testID={`${id}-close`} />
        : (
            <BottomButton
                label={t('clubInvite.accept')} busy={busy === 'accept'} disabled={off || !!reasonKey}
                reason={isOffline ? t('profile.offlineHint') : reasonKey ? t(reasonKey) : null}
                onPress={() => { void decide(true); }} testID={`${id}-accept`}
                beside={{ label: t('clubInvite.decline'), look: 'danger', disabled: off, onPress: () => { setError(null); setAsking(true); }, testID: `${id}-decline` }}
            />
        );

    const page = (
        <View style={styles.container}>
            <Page header={header} bottom={bottom} testID={`${id}-page`}>
                <PageAnswer value={inv.ClubName} line={tile.context} />
                {outcome ? (
                    <Text style={[styles.note, { color: toneColors(colors, 'good').text }]} accessibilityLiveRegion="polite" testID={`${id}-done`}>{outcome}</Text>
                ) : (
                    <>
                        <Text style={styles.line}>
                            {self ? t('clubInvite.hintSelf') : t('clubInvite.hint')}
                            {inv.ExpiresAt ? ` ${t('clubInvite.until', { date: formatBirthDate(inv.ExpiresAt).replace(/\.$/, '') })}` : ''}
                        </Text>
                        {!self ? (
                            <View style={[styles.group, { gap: sizes.gap }]} testID={`${id}-relation`}>
                                <Text style={styles.heading} accessibilityRole="header">{t('clubInvite.iAm')}</Text>
                                {CLAIM_RELATIONS.map((r) => (
                                    <Choice key={r} label={t(RELATION_KEY[r] ?? 'app:relation.other')} chosen={relation === r}
                                        onPress={() => { setPicked(r); setError(null); }} testID={`${id}-rel-${r}`} />
                                ))}
                            </View>
                        ) : null}
                        {!self && inv.MatchPersonID ? (
                            <View style={[styles.group, { gap: sizes.gap }]} testID={`${id}-same`}>
                                <Text style={styles.heading} accessibilityRole="header">{t('clubInvite.sameChild', { name: match ? fullName(match) : inv.MemberName })}</Text>
                                <View style={[styles.row, { gap: sizes.gap }]}>
                                    <Choice half label={t('clubInvite.yes')} chosen={same === true} onPress={() => { setSame(true); setError(null); }} testID={`${id}-same-yes`} />
                                    <Choice half label={t('clubInvite.no')} chosen={same === false} onPress={() => { setSame(false); setError(null); }} testID={`${id}-same-no`} />
                                </View>
                                <Text style={styles.line}>{t('clubInvite.sameChildHint')}</Text>
                            </View>
                        ) : null}
                        {error && !asking ? (
                            <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID={`${id}-error`}>{error}</Text>
                        ) : null}
                    </>
                )}
            </Page>
        </View>
    );

    return (
        <SwipeBackWrapper parent={page} onBack={closeAsk}>
            {asking ? (
                <Ask
                    header={{ title: t('home.tile.clubInvite'), back: { label: t('common.back'), onPress: closeAsk } }}
                    question={t('clubInvite.declineTitle')} body={t('clubInvite.declineBody', { club: inv.ClubName })}
                    actions={[
                        { label: t('common.cancel'), look: 'secondary', onPress: closeAsk, testID: `${id}-decline-no` },
                        { label: t('clubInvite.decline'), look: 'danger', busy: busy === 'decline', disabled: isOffline, onPress: () => { void decide(false); }, testID: `${id}-decline-ok` },
                    ]}
                    error={error} testID={`${id}-decline-ask`}
                />
            ) : null}
        </SwipeBackWrapper>
    );
}
