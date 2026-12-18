import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import AuthScreen, { type AuthRoutedView } from '@library/screens/AuthScreen';

import { useThemedStyles } from '../../providers/ThemeProvider';
import type { AppColors } from '../../stylesheets/shared';
import { ScreenHeader } from '../../components/ScreenHeader';
import configEnv from '../../environment/configEnv';

interface SignInScreenProps {
    view: AuthRoutedView;
    onViewChange: (view: AuthRoutedView) => void;
    /** Natrag to the sign-up form underneath; none when sign-in is all there is. */
    onClose?: () => void;
}

/**
 * Sign in / sign up (naRedu's, task 06): what a signed-out person sees everywhere but on the
 * club's sign-up form (PLAN §2.4) -- on a phone and in a browser (/prijava, /registracija).
 * The library's AuthScreen; over the sign-up form (App.tsx requireAccount) it has a Natrag to
 * the form. Signing in drops this screen from the stack (App.tsx), which reveals what waited
 * under it -- on the web also its address.
 */
export default function SignInScreen({ view, onViewChange, onClose }: SignInScreenProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    if (!onClose) {
        return <AuthScreen legalBaseUrl={configEnv().web.siteUrl} view={view} onViewChange={onViewChange} />;
    }
    return (
        <View style={styles.container}>
            <ScreenHeader
                title={t(view === 'register' ? 'auth.signUp' : 'auth.signIn')}
                back={{ label: t('common.back'), onPress: onClose }}
            />
            <View style={styles.body}>
                <AuthScreen legalBaseUrl={configEnv().web.siteUrl} view={view} onViewChange={onViewChange} />
            </View>
        </View>
    );
}

const makeStyles = (c: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.surface },
    body: { flex: 1 },
});
