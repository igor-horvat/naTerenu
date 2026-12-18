import React, { useRef, useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { appAlert } from '../../utils/appAlert';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../providers';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { openStorePage, updateStoreName } from '../../utils/storeLink';
import { EyeIcon } from '../EyeIcon';
import { makeStyles } from './styles';

interface LoginFormProps {
    onSuccess?: () => void;
    onSwitchToRegister?: () => void;
    onForgotPassword?: () => void;
}

export const LoginForm: React.FC<LoginFormProps> = ({
    onSuccess,
    onSwitchToRegister,
    onForgotPassword,
}) => {
    const { colors } = useTheme();
    const styles = useThemedStyles(makeStyles);
    const { t } = useTranslation();
    const { login } = useAuth();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
    const passwordInputRef = useRef<TextInput>(null);

    const validateForm = (): boolean => {
        const newErrors: typeof errors = {};
        const identifier = email.trim();

        if (!identifier) newErrors.identifier = t('auth.validationEmailRequired');
        else if (!/\S+@\S+\.\S+/.test(identifier)) newErrors.identifier = t('auth.validationEmailInvalid');

        if (!password) newErrors.password = t('auth.validationPasswordRequired');
        else if (password.length < 6) newErrors.password = t('auth.validationPasswordMin');

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleLogin = async () => {
        if (!validateForm()) return;
        setIsLoading(true);
        try {
            const identifier = email.trim();
            const response = await login(identifier, password);
            if (response.success) {
                onSuccess?.();
            } else if (response.errorCode === '4035') {
                // The store THIS build comes from (utils/storeLink, 2026-10-26, C13):
                // TestFlight for the dev app on an iPhone, which got the App Store's
                // front page here, where the dev app is not listed.
                appAlert(
                    t('auth.updateRequiredTitle'),
                    t('auth.updateRequiredMsg', { store: updateStoreName() }),
                    [
                        { text: t('auth.ok'), style: 'cancel' },
                        {
                            text: t('auth.openStore'),
                            onPress: () => { void openStorePage(); },
                        },
                    ],
                );
            } else {
                appAlert(t('auth.loginFailed'), response.error || t('auth.invalidCredentials'));
            }
        } catch {
            appAlert(t('auth.error'), t('auth.unexpectedError'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>{t('auth.welcomeBack')}</Text>
                <Text style={styles.subtitle}>{t('auth.signInToContinue')}</Text>
            </View>

            <View style={styles.form}>
                <View style={styles.inputContainer}>
                    <Text style={styles.label}>{t('auth.email')}</Text>
                    <TextInput
                        style={[styles.input, errors.identifier && styles.inputError]}
                        placeholder={t('auth.enterEmailPlaceholder')}
                        placeholderTextColor={colors.textMuted}
                        value={email}
                        onChangeText={(v) => { setEmail(v); if (errors.identifier) setErrors((p) => ({ ...p, identifier: undefined })); }}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="username"
                        textContentType="username"
                        returnKeyType="next"
                        onSubmitEditing={() => passwordInputRef.current?.focus()}
                        editable={!isLoading}
                        testID="login-email"
                    />
                    {errors.identifier && <Text style={styles.errorText}>{errors.identifier}</Text>}
                </View>

                <View style={styles.inputContainer}>
                    <Text style={styles.label}>{t('auth.password')}</Text>
                    <View style={styles.passwordWrapper}>
                        <TextInput
                            ref={passwordInputRef}
                            style={[styles.input, styles.passwordInput, errors.password && styles.inputError]}
                            placeholder={t('auth.enterPasswordPlaceholder')}
                            placeholderTextColor={colors.textMuted}
                            value={password}
                            onChangeText={(v) => { setPassword(v); if (errors.password) setErrors((p) => ({ ...p, password: undefined })); }}
                            secureTextEntry={!showPassword}
                            autoCapitalize="none"
                            autoComplete="password"
                            textContentType="password"
                            returnKeyType="go"
                            onSubmitEditing={() => void handleLogin()}
                            editable={!isLoading}
                            testID="login-password"
                        />
                        <TouchableOpacity
                            style={styles.passwordToggle}
                            onPress={() => setShowPassword((s) => !s)}
                            disabled={isLoading}
                            accessibilityRole="button"
                            accessibilityLabel={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                        >
                            <EyeIcon off={showPassword} />
                        </TouchableOpacity>
                    </View>
                    {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}
                </View>

                <TouchableOpacity
                    style={[styles.button, isLoading && styles.buttonDisabled]}
                    onPress={() => void handleLogin()}
                    disabled={isLoading}
                    testID="login-submit"
                >
                    {isLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('auth.signIn')}</Text>}
                </TouchableOpacity>

                {onForgotPassword && (
                    <TouchableOpacity style={styles.forgotButton} onPress={onForgotPassword} disabled={isLoading}>
                        <Text style={styles.forgotButtonText}>{t('auth.forgotPassword')}</Text>
                    </TouchableOpacity>
                )}

                {onSwitchToRegister && (
                    <View style={styles.switchContainer}>
                        <Text style={styles.switchText}>{t('auth.noAccount')}</Text>
                        <TouchableOpacity onPress={onSwitchToRegister} disabled={isLoading} testID="login-to-register">
                            <Text style={styles.switchLink}>{t('auth.signUp')}</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        </View>
    );
};
