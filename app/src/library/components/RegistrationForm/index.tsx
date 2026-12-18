import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Linking,
} from 'react-native';
import { appAlert } from '../../utils/appAlert';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../providers';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { EyeIcon } from '../EyeIcon';
import { makeStyles } from './styles';

interface RegistrationFormProps {
  /** The website, for the links to /privacy and /terms. Without it the labels are plain text. */
  legalBaseUrl?: string;
  onSuccess?: () => void;
  onSwitchToLogin?: () => void;
  onResendVerification?: () => void;
}

export const RegistrationForm: React.FC<RegistrationFormProps> = ({
  legalBaseUrl,
  onSuccess,
  onSwitchToLogin,
  onResendVerification,
}) => {
    const { colors } = useTheme();
    const styles = useThemedStyles(makeStyles);
  const { t, i18n } = useTranslation();
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // Consent (BUILD-STEPS 13.1): two separate ticks, nothing pre-ticked.
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
    consent?: string;
  }>({});

  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const confirmPasswordInputRef = useRef<TextInput>(null);

  const validateForm = (): boolean => {
    const newErrors: typeof errors = {};
    const normalizedName = name.trim();
    const normalizedEmail = email.trim();

    if (!normalizedName) newErrors.name = t('auth.validationNameRequired');
    else if (normalizedName.length < 2) newErrors.name = t('auth.validationNameMin');

    if (!normalizedEmail) newErrors.email = t('auth.validationEmailRequired');
    else if (!/\S+@\S+\.\S+/.test(normalizedEmail)) newErrors.email = t('auth.validationEmailInvalid');

    if (!password) newErrors.password = t('auth.validationPasswordRequired');
    else if (password.length < 6) newErrors.password = t('auth.validationPasswordMin');

    if (!confirmPassword) newErrors.confirmPassword = t('auth.validationConfirmRequired');
    else if (password !== confirmPassword) newErrors.confirmPassword = t('auth.validationPasswordsMatch');

    if (!acceptTerms || !acceptPrivacy) newErrors.consent = t('auth.validationConsent');

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleRegister = async () => {
    if (!validateForm()) return;

    setIsLoading(true);
    try {
      const response = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        acceptPrivacy,
        acceptTerms,
        locale: i18n.language,
      });

      if (response.success) {
        appAlert(
          t('auth.checkEmail'),
          t('auth.checkEmailRegisterMsg'),
          [{ text: t('auth.ok'), onPress: onSuccess }],
        );
      } else {
        appAlert(t('auth.registrationFailed'), response.error || t('auth.couldNotCreateAccount'));
      }
    } catch {
      appAlert(t('auth.error'), t('auth.unexpectedError'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('auth.createAccount')}</Text>
        <Text style={styles.subtitle}>{t('auth.signUpToGetStarted')}</Text>
      </View>

      <View style={styles.form}>
        {/* Full Name */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.fullName')}</Text>
          <TextInput
            style={[styles.input, errors.name && styles.inputError]}
            placeholder={t('auth.enterFullNamePlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={name}
            testID="register-name"
            onChangeText={(v) => { setName(v); if (errors.name) setErrors((p) => ({ ...p, name: undefined })); }}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailInputRef.current?.focus()}
            editable={!isLoading}
          />
          {errors.name && <Text style={styles.errorText}>{errors.name}</Text>}
        </View>

        {/* Email */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.email')}</Text>
          <TextInput
            ref={emailInputRef}
            style={[styles.input, errors.email && styles.inputError]}
            placeholder={t('auth.enterEmailPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={email}
            testID="register-email"
            onChangeText={(v) => { setEmail(v); if (errors.email) setErrors((p) => ({ ...p, email: undefined })); }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordInputRef.current?.focus()}
            editable={!isLoading}
          />
          {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
        </View>

        {/* Password */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.password')}</Text>
          <View style={styles.passwordWrapper}>
            <TextInput
              ref={passwordInputRef}
              style={[styles.input, styles.passwordInput, errors.password && styles.inputError]}
              placeholder={t('auth.enterPasswordPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={password}
              testID="register-password"
              onChangeText={(v) => { setPassword(v); if (errors.password) setErrors((p) => ({ ...p, password: undefined })); }}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              onSubmitEditing={() => confirmPasswordInputRef.current?.focus()}
              editable={!isLoading}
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

        {/* Confirm Password */}
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.confirmPassword')}</Text>
          <View style={styles.passwordWrapper}>
            <TextInput
              ref={confirmPasswordInputRef}
              style={[styles.input, styles.passwordInput, errors.confirmPassword && styles.inputError]}
              placeholder={t('auth.confirmPasswordPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={confirmPassword}
              testID="register-confirm"
              onChangeText={(v) => { setConfirmPassword(v); if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: undefined })); }}
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={() => void handleRegister()}
              editable={!isLoading}
            />
            <TouchableOpacity
              style={styles.passwordToggle}
              onPress={() => setShowConfirmPassword((s) => !s)}
              disabled={isLoading}
              accessibilityRole="button"
              accessibilityLabel={showConfirmPassword ? t('auth.hidePassword') : t('auth.showPassword')}
            >
              <EyeIcon off={showConfirmPassword} />
            </TouchableOpacity>
          </View>
          {errors.confirmPassword && <Text style={styles.errorText}>{errors.confirmPassword}</Text>}
        </View>

        {/* Consent: tick each; the document name opens it on the website. */}
        {([
          ['terms', acceptTerms, setAcceptTerms, 'auth.consentTerms', 'auth.consentTermsLink'],
          ['privacy', acceptPrivacy, setAcceptPrivacy, 'auth.consentPrivacy', 'auth.consentPrivacyLink'],
        ] as const).map(([doc, value, setValue, labelKey, linkKey]) => (
          <View key={doc} style={styles.consentRow}>
            <TouchableOpacity
              style={[styles.checkbox, value && styles.checkboxOn]}
              onPress={() => { setValue(!value); if (errors.consent) setErrors((p) => ({ ...p, consent: undefined })); }}
              disabled={isLoading}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: value }}
              testID={`register-accept-${doc}`}
            >
              {value ? <Text style={styles.checkboxMark}>✓</Text> : null}
            </TouchableOpacity>
            <Text style={styles.consentText}>
              {t(labelKey)}{' '}
              <Text
                style={legalBaseUrl ? styles.consentLink : undefined}
                onPress={legalBaseUrl ? () => { void Linking.openURL(`${legalBaseUrl}/${doc}`).catch(() => {}); } : undefined}
              >
                {t(linkKey)}
              </Text>
            </Text>
          </View>
        ))}
        {errors.consent && <Text style={[styles.errorText, styles.consentError]}>{errors.consent}</Text>}

        <TouchableOpacity
          style={[styles.button, isLoading && styles.buttonDisabled]}
          onPress={() => void handleRegister()}
          disabled={isLoading}
          testID="register-submit"
        >
          {isLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('auth.signUp')}</Text>}
        </TouchableOpacity>

        {onSwitchToLogin && (
          <View style={styles.switchContainer}>
            <Text style={styles.switchText}>{t('auth.alreadyHaveAccount')}</Text>
            <TouchableOpacity onPress={onSwitchToLogin} disabled={isLoading}>
              <Text style={styles.switchLink}>{t('auth.signIn')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {onResendVerification && (
          <View style={styles.switchContainer}>
            <Text style={styles.switchText}>{t('auth.didntGetEmail')}</Text>
            <TouchableOpacity onPress={onResendVerification} disabled={isLoading}>
              <Text style={styles.switchLink}>{t('auth.resendVerification')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </ScrollView>
  );
};
