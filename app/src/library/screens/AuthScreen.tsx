import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { appAlert } from '../utils/appAlert';
import { useTranslation } from 'react-i18next';
import {
    ForgotPasswordForm,
    KeyboardSafeView,
    LoginForm,
    NewPasswordForm,
    RegistrationForm,
    SwipeBackView,
    VerifyEmailForm,
} from '../components';
import { DialogScreen } from './DialogScreen';
import { useThemedStyles } from '../providers/ThemeProvider';
import type { ThemeColors } from '../stylesheets/theme';
import { useUserService } from '../services/userService';

type AuthView = 'login' | 'register' | 'forgot' | 'newPassword' | 'verifyEmail' | 'message';

/**
 * The views a host can ask for and is told about. 'message' (a result, with the
 * callbacks that go with it) stays inside this screen.
 */
export type AuthRoutedView = Exclude<AuthView, 'message'>;

interface AuthScreenProps {
    /** The website, for the signup form's links to /privacy and /terms. */
    legalBaseUrl?: string;
    /**
     * Steers the screen from outside (the web app's addresses /prijava and /registracija,
     * and the browser's back button; naRedu's). Without it the screen keeps its
     * own state, as on the phone. A change of this prop moves the screen to that view.
     */
    view?: AuthRoutedView;
    /** Told whenever the screen moves to another view (not to a result message). */
    onViewChange?: (view: AuthRoutedView) => void;
}

export default function AuthScreen({ legalBaseUrl, view: routedView, onViewChange }: AuthScreenProps = {}) {
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation();
    const { forgotPassword, sendVerification } = useUserService();
    const [view, setView] = useState<AuthView>(routedView ?? 'login');

    // The host asked for another view (the browser's back button, an address).
    useEffect(() => {
        if (routedView && routedView !== view) setView(routedView);
        // Only a change of the prop moves the screen; its own moves are reported below.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [routedView]);

    useEffect(() => {
        if (view !== 'message') onViewChange?.(view);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view]);
    const [previousView, setPreviousView] = useState<AuthView>('login');
    const [messageState, setMessageState] = useState<{
        title: string;
        message: string;
        variant?: 'success' | 'warning' | 'error' | 'info';
        primaryLabel?: string;
        secondaryLabel?: string;
        onPrimary?: () => void;
        onSecondary?: () => void;
    } | null>(null);

    const handleSuccess = () => {
        // Navigation happens automatically via AuthContext
    };

    const showMessage = (options: {
        title: string;
        message: string;
        variant?: 'success' | 'warning' | 'error' | 'info';
        primaryLabel?: string;
        secondaryLabel?: string;
        onPrimary?: () => void;
        onSecondary?: () => void;
    }) => {
        setPreviousView(view);
        setMessageState(options);
        setView('message');
    };

    if (view === 'login') {
        return (
            <KeyboardSafeView style={styles.container}>
                <LoginForm
                    onSuccess={handleSuccess}
                    onSwitchToRegister={() => setView('register')}
                    onForgotPassword={() => setView('forgot')}
                />
            </KeyboardSafeView>
        );
    }

    if (view === 'register') {
        return (
            <KeyboardSafeView style={styles.container}>
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <LoginForm />
                </View>
                <SwipeBackView style={styles.swipeView} onDismissed={() => setView('login')}>
                    <RegistrationForm
                        legalBaseUrl={legalBaseUrl}
                        // "Check your e-mail" answered: the next step is signing in, once confirmed.
                        onSuccess={() => setView('login')}
                        onSwitchToLogin={() => setView('login')}
                        onResendVerification={() => setView('verifyEmail')}
                    />
                </SwipeBackView>
            </KeyboardSafeView>
        );
    }

    if (view === 'forgot') {
        return (
            <KeyboardSafeView style={styles.container}>
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <LoginForm />
                </View>
                <SwipeBackView style={styles.swipeView} onDismissed={() => setView('login')}>
                <ForgotPasswordForm
                    onBackToLogin={() => setView('login')}
                    onSubmit={async (email) => {
                        const response = await forgotPassword({ Email: email });
                        if (response.success) {
                            showMessage({
                                title: t('auth.checkEmail'),
                                message: t('auth.checkEmailResetMsg'),
                                variant: 'success',
                                primaryLabel: t('auth.enterResetToken'),
                                onPrimary: () => setView('newPassword'),
                                secondaryLabel: t('auth.backToSignIn'),
                                onSecondary: () => setView('login'),
                            });
                        } else {
                            appAlert(t('auth.error'), response.error || t('auth.couldNotSendReset'));
                        }
                    }}
                />
                </SwipeBackView>
            </KeyboardSafeView>
        );
    }

    if (view === 'newPassword') {
        return (
            <KeyboardSafeView style={styles.container}>
                <NewPasswordForm
                    onBackToLogin={() => setView('login')}
                    onSubmit={() => {
                        showMessage({
                            title: t('auth.passwordUpdated'),
                            message: t('auth.passwordUpdatedMsg'),
                            variant: 'success',
                            primaryLabel: t('auth.signIn'),
                            onPrimary: () => setView('login'),
                        });
                    }}
                />
            </KeyboardSafeView>
        );
    }

    if (view === 'verifyEmail') {
        return (
            <KeyboardSafeView style={styles.container}>
                <View style={StyleSheet.absoluteFill} pointerEvents="none">
                    <RegistrationForm legalBaseUrl={legalBaseUrl} />
                </View>
                <SwipeBackView style={styles.swipeView} onDismissed={() => setView('register')}>
                    <VerifyEmailForm
                        onBackToLogin={() => setView('login')}
                        onSubmit={async (email) => {
                            const response = await sendVerification({ Email: email });
                            if (response.success) {
                                showMessage({
                                    title: t('auth.checkEmail'),
                                    message: t('auth.checkEmailVerifyMsg'),
                                    variant: 'success',
                                    primaryLabel: t('auth.backToSignIn'),
                                    onPrimary: () => setView('login'),
                                });
                            } else {
                                appAlert(t('auth.error'), response.error || t('auth.couldNotSendVerification'));
                            }
                        }}
                    />
                </SwipeBackView>
            </KeyboardSafeView>
        );
    }

    if (view === 'message' && messageState) {
        return (
            <View style={styles.container}>
                <DialogScreen
                    title={messageState.title}
                    message={messageState.message}
                    variant={messageState.variant}
                    primaryAction={
                        messageState.primaryLabel && messageState.onPrimary
                            ? { label: messageState.primaryLabel, onPress: messageState.onPrimary }
                            : { label: t('auth.ok'), onPress: () => setView(previousView) }
                    }
                    secondaryAction={
                        messageState.secondaryLabel && messageState.onSecondary
                            ? { label: messageState.secondaryLabel, onPress: messageState.onSecondary }
                            : undefined
                    }
                />
            </View>
        );
    }

    return (
        <KeyboardSafeView style={styles.container}>
            <LoginForm
                onSuccess={handleSuccess}
                onSwitchToRegister={() => setView('register')}
                onForgotPassword={() => setView('forgot')}
            />
        </KeyboardSafeView>
    );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: c.surface,
    },
    swipeView: {
        flex: 1,
        backgroundColor: c.surface,
    },
});
