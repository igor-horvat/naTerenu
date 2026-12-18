import React from 'react';
import { Image, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@library/providers';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useClubsStore } from '../../stores/useClubsStore';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useMembershipsStore } from '../../stores/useMembershipsStore';
import { PrivateImage } from '../../components/PrivateImage';
import { Tile } from '../../components/Tile';
import { useSizes } from '../../hooks/useSizes';
import { CLUB_STATUS_KEY, ROLE_KEY } from '../../utils/labels';
import { accountCardView } from '../../utils/settingsView';
import { makeStyles } from './styles';

/**
 * The top of Postavke (task 39; weAndMe's screens/SettingsScreen/AccountCard.tsx, its task 38): who is signed in (the photo
 * or the initial, the name, the e-mail), then what the account is in the clubs -- the active club with my roles there
 * (a coach, a board member; "Klub" mode's KlubBar says the same), the clubs I play for (a player), my children (a parent,
 * a guardian) and the children I accompany (pratnja). Each line only when it has something. A tap opens Profil, where the
 * name, the phone, the photo, the password and the signed-in devices are. The rules are utils/settingsView.ts
 * (`accountCardView`); the data is the stores' (no request).
 *
 * **Task 65: the account TILE** (docs/LAYOUT-ONE-HAND.md §2 "Postavke"), as Izbornik's (task 48): one `Tile`, its picture the
 * photo or the initial (a round button's side), the name its value, the e-mail its context, and the lines (Klub, Uloge i u
 * drugim klubovima, Član kluba, Djeca, Pratnja) in its slot, which takes no touch: the whole tile is the one target.
 */
export function AccountCard({ onOpenProfile }: { onOpenProfile: () => void }) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { user } = useAuth();
    // Each selector returns a stored value (never a new array): derived after (app/CLAUDE.md, Gotchas).
    const clubs = useClubsStore((s) => s.clubs);
    const activeClubID = useClubsStore((s) => s.activeClubID);
    const children = usePersonsStore((s) => s.children);
    const memberships = useMembershipsStore((s) => s.memberships);
    const view = accountCardView(user, { clubs, activeClubID }, children, memberships);
    const avatar = user?.avatar || null;

    const roles = view.club
        ? [
            ...view.club.roles.map((r) => t(ROLE_KEY[r] ?? 'app:role.unknown')),
            ...(view.club.status !== 'active' ? [t(CLUB_STATUS_KEY[view.club.status] ?? 'app:clubStatus.active')] : []),
        ].join(' · ')
        : '';
    const facts: Array<{ key: string; label: string; value: string }> = [];
    if (view.club) facts.push({ key: 'club', label: t('settings.cardClub'), value: roles ? `${view.club.name} · ${roles}` : view.club.name });
    if (view.otherClubs > 0) facts.push({ key: 'otherClubs', label: t('settings.cardOtherClubs'), value: String(view.otherClubs) });
    if (view.memberOf.length > 0) facts.push({ key: 'member', label: t('settings.cardMemberOf'), value: view.memberOf.join(', ') });
    if (view.children.length > 0) facts.push({ key: 'children', label: t('settings.cardChildren'), value: view.children.join(', ') });
    if (view.helping.length > 0) facts.push({ key: 'helping', label: t('settings.cardHelping'), value: view.helping.join(', ') });

    const side = sizes.heights.roundButton;
    const box = { width: side, height: side, borderRadius: side / 2 };
    const picture = avatar?.startsWith('/api/') ? <PrivateImage path={avatar} style={[styles.avatar, box]} />
        : avatar ? <Image source={{ uri: avatar }} style={[styles.avatar, box]} />
            : <View style={[styles.avatar, box]}><Text style={styles.avatarText}>{view.initial}</Text></View>;

    return (
        <Tile
            label={t('menu.profile')}
            value={view.title}
            context={view.subtitle}
            picture={picture}
            onPress={onOpenProfile}
            accessibilityLabel={[t('menu.profile'), view.title, view.subtitle, ...facts.map((f) => `${f.label}: ${f.value}`)].filter(Boolean).join(', ')}
            accessibilityHint={t('settings.cardOpensProfile')}
            testID="settings-account-card"
        >
            {facts.length > 0 ? (
                <View style={styles.accountFacts}>
                    {facts.map((f) => (
                        <Text key={f.key} style={styles.accountFact} testID={`settings-account-${f.key}`}>
                            <Text style={styles.accountFactLabel}>{f.label}  </Text>
                            {f.value}
                        </Text>
                    ))}
                </View>
            ) : null}
        </Tile>
    );
}
