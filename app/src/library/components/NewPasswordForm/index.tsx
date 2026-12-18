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
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { makeStyles } from './styles';
import { useUserService } from '../../services/userService';

interface NewPasswordFormProps {
  onSubmit?: () => void;
  onBackToLogin?: () => void;
}

export const NewPasswordForm: React.FC<NewPasswordFormProps> = ({
  onSubmit,
  onBackToLogin,
}) => {
    const { colors } = useTheme();
    const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<{ token?: string; password?: string; confirmPassword?: string }>({});
  const passwordRef = useRef<TextInput>(null);
  const confirmPasswordRef = useRef<TextInput>(null);
  const { newPassword } = useUserService();

  const validateForm = (): boolean => {
    const newErrors: typeof errors = {};
    if (!token.trim()) newErrors.token = t('auth.validationTokenRequired');
    if (!password) newErrors.password = t('auth.validationPasswordRequired');
    else if (password.length < 6) newErrors.password = t('auth.validationPasswordMin');
    if (!confirmPassword) newErrors.confirmPassword = t('auth.validationConfirmRequired');
    else if (password !== confirmPassword) newErrors.confirmPassword = t('auth.validationPasswordsMatch');
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;
    setIsLoading(true);
    try {
      const response = await newPassword({ Uuid: token.trim(), Password: password });
      if (response.success) {
        onSubmit?.();
      } else {
        appAlert(t('auth.error'), response.error || t('auth.couldNotResetPassword'));
      }
    } catch {
      appAlert(t('auth.error'), t('auth.couldNotResetPassword'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>{t('auth.setNewPassword')}</Text>
        <Text style={styles.subtitle}>{t('auth.setNewPasswordSubtitle')}</Text>
      </View>

      <View style={styles.form}>
        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.resetToken')}</Text>
          <TextInput
            style={[styles.input, errors.token && styles.inputError]}
            placeholder={t('auth.resetTokenPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={token}
            onChangeText={(v) => { setToken(v); if (errors.token) setErrors((p) => ({ ...p, token: undefined })); }}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            editable={!isLoading}
          />
          {errors.token && <Text style={styles.errorText}>{errors.token}</Text>}
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.newPassword')}</Text>
          <TextInput
            ref={passwordRef}
            style={[styles.input, errors.password && styles.inputError]}
            placeholder={t('auth.enterNewPasswordPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={password}
            onChangeText={(v) => { setPassword(v); if (errors.password) setErrors((p) => ({ ...p, password: undefined })); }}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmPasswordRef.current?.focus()}
            editable={!isLoading}
          />
          {errors.password && <Text style={styles.errorText}>{errors.password}</Text>}
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>{t('auth.confirmPassword')}</Text>
          <TextInput
            ref={confirmPasswordRef}
            style={[styles.input, errors.confirmPassword && styles.inputError]}
            placeholder={t('auth.confirmNewPasswordPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={confirmPassword}
            onChangeText={(v) => { setConfirmPassword(v); if (errors.confirmPassword) setErrors((p) => ({ ...p, confirmPassword: undefined })); }}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            editable={!isLoading}
          />
          {errors.confirmPassword && <Text style={styles.errorText}>{errors.confirmPassword}</Text>}
        </View>

        <TouchableOpacity
          style={[styles.button, isLoading && styles.buttonDisabled]}
          onPress={handleSubmit}
          disabled={isLoading}
        >
          {isLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.buttonText}>{t('auth.updatePassword')}</Text>}
        </TouchableOpacity>

        {onBackToLogin && (
          <View style={styles.backContainer}>
            <Text style={styles.backText}>{t('auth.backTo')}</Text>
            <TouchableOpacity onPress={onBackToLogin} disabled={isLoading}>
              <Text style={styles.backLink}>{t('auth.signIn')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
};
