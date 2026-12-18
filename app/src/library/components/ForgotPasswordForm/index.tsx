import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { appAlert } from '../../utils/appAlert';
import { useTranslation } from 'react-i18next';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from './styles';

interface ForgotPasswordFormProps {
  onSubmit?: (email: string) => Promise<void> | void;
  onBackToLogin?: () => void;
}

export const ForgotPasswordForm: React.FC<ForgotPasswordFormProps> = ({
  onSubmit,
  onBackToLogin,
}) => {
    const { colors } = useTheme();
    const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string }>({});

  const validateForm = (): boolean => {
    const newErrors: typeof errors = {};
    const normalized = email.trim();
    if (!normalized) newErrors.email = t('auth.validationEmailRequired');
    else if (!/\S+@\S+\.\S+/.test(normalized)) newErrors.email = t('auth.validationEmailInvalid');
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      await onSubmit?.(email.trim());
    } catch {
      appAlert(t('auth.error'), t('auth.couldNotSendReset'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('auth.forgotPasswordTitle')}</Text>
        <Text style={styles.subtitle}>{t('auth.forgotPasswordSubtitle')}</Text>
      </View>

      <View style={styles.form}>
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.email')}</Text>
          <TextInput
            style={[styles.input, errors.email && styles.inputError]}
            placeholder={t('auth.enterEmailPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={email}
            onChangeText={(v) => { setEmail(v); if (errors.email) setErrors((p) => ({ ...p, email: undefined })); }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            editable={!isLoading}
          />
          {errors.email && <Text style={styles.errorText}>{errors.email}</Text>}
        </View>

        <TouchableOpacity
          style={[styles.button, isLoading && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={isLoading}
        >
          {isLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('auth.sendResetLink')}</Text>}
        </TouchableOpacity>

        {onBackToLogin && (
          <View style={styles.backContainer}>
            <Text style={styles.backText}>{t('auth.rememberedPassword')}</Text>
            <TouchableOpacity onPress={onBackToLogin} disabled={isLoading}>
              <Text style={styles.backLink}>{t('auth.signIn')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};
