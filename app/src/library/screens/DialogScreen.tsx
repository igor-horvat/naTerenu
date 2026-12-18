import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';

import { useTheme, useThemedStyles } from '../providers/ThemeProvider';
import type { ThemeColors } from '../stylesheets/theme';

type DialogVariant = 'success' | 'warning' | 'error' | 'info' | 'question';

interface DialogAction {
  label: string;
  onPress: () => void;
}

interface DialogScreenProps {
  title: string;
  message: string;
  variant?: DialogVariant;
  primaryAction?: DialogAction;
  secondaryAction?: DialogAction;
  footerNote?: string;
}

const variantConfig = (c: ThemeColors): Record<DialogVariant, { icon?: string; color: string }> => ({
  success: { icon: '✅', color: c.success },
  warning: { icon: '⚠️', color: c.warning },
  error: { icon: '❌', color: c.danger },
  info: { icon: 'ℹ️', color: c.primaryBright },
  question: { icon: '❓', color: c.accentIndigo },
});

export const DialogScreen: React.FC<DialogScreenProps> = ({
  title,
  message,
  variant = 'info',
  primaryAction,
  secondaryAction,
  footerNote,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { icon, color } = variantConfig(colors)[variant];

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        {icon && <Text style={[styles.icon, { color }]}>{icon}</Text>}
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.message}>{message}</Text>

        {primaryAction && (
          <TouchableOpacity style={styles.primaryButton} onPress={primaryAction.onPress}>
            <Text style={styles.primaryButtonText}>{primaryAction.label}</Text>
          </TouchableOpacity>
        )}

        {secondaryAction && (
          <TouchableOpacity style={styles.secondaryButton} onPress={secondaryAction.onPress}>
            <Text style={styles.secondaryButtonText}>{secondaryAction.label}</Text>
          </TouchableOpacity>
        )}

        {footerNote && <Text style={styles.footerNote}>{footerNote}</Text>}
      </View>
    </View>
  );
};

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.appBackground,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: c.surface,
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    shadowColor: c.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  icon: {
    fontSize: 36,
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: c.textHeading,
    textAlign: 'center',
    marginBottom: 8,
  },
  message: {
    fontSize: 14,
    color: c.textBody,
    textAlign: 'center',
    marginBottom: 20,
  },
  primaryButton: {
    backgroundColor: c.primary,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    alignItems: 'center',
    width: '100%',
  },
  primaryButtonText: {
    color: c.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: c.primaryBright,
    fontSize: 14,
    fontWeight: '600',
  },
  footerNote: {
    marginTop: 16,
    fontSize: 12,
    color: c.textMuted,
    textAlign: 'center',
  },
});
