import { StyleSheet } from 'react-native';
import type { ThemeColors } from '../../stylesheets/theme';

export const makeStyles = (c: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.surface,
  },
  contentContainer: {
    flexGrow: 1,
  },
  header: {
    padding: 30,
    paddingTop: 60,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: c.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: c.textSecondary,
  },
  form: {
    padding: 20,
  },
  inputContainer: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: c.textPrimary,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    padding: 15,
    fontSize: 16,
    backgroundColor: c.surfaceSubtle,
    color: c.textPrimary,
  },
  inputError: {
    borderColor: c.danger,
    backgroundColor: c.dangerSurface,
  },
  passwordWrapper: {
    position: 'relative',
    justifyContent: 'center',
  },
  passwordInput: {
    paddingRight: 48,
  },
  passwordToggle: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    color: c.danger,
    fontSize: 12,
    marginTop: 5,
  },
  consentRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12, gap: 10 },
  checkbox: {
    width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: c.borderStrong,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.surfaceSubtle,
  },
  checkboxOn: { backgroundColor: c.primary, borderColor: c.primary },
  checkboxMark: { color: c.onPrimary, fontSize: 15, fontWeight: '700' },
  consentText: { flex: 1, color: c.textPrimary, fontSize: 14, lineHeight: 20 },
  consentLink: { color: c.primary, textDecorationLine: 'underline' },
  consentError: { marginTop: -4, marginBottom: 12 },
  button: {
    backgroundColor: c.primary,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    backgroundColor: c.disabledFill,
  },
  buttonText: {
    color: c.onPrimary,
    fontSize: 16,
    fontWeight: 'bold',
  },
  switchContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  switchText: {
    color: c.textSecondary,
    fontSize: 14,
  },
  switchLink: {
    color: c.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  labelOptional: {
    fontSize: 12,
    color: c.textMuted,
    fontWeight: '400',
  },
  phoneRow: {
    flexDirection: 'row' as const,
    gap: 8,
  },
  dialCodeButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 15,
    backgroundColor: c.surfaceSubtle,
  },
  dialCodeText: {
    fontSize: 15,
    color: c.textPrimary,
  },
  dialCodeChevron: {
    fontSize: 13,
    color: c.textMuted,
  },
  phoneInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 15,
    fontSize: 16,
    backgroundColor: c.surfaceSubtle,
    color: c.textPrimary,
  },
  dialModalOverlay: {
    flex: 1,
    backgroundColor: c.backdrop,
    justifyContent: 'flex-end' as const,
  },
  dialModalSheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    maxHeight: '70%' as any,
    paddingBottom: 24,
  },
  dialModalHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  dialModalTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: c.textPrimary,
  },
  dialModalClose: {
    fontSize: 18,
    color: c.textMuted,
    paddingHorizontal: 4,
  },
  dialModalItem: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: c.divider,
  },
  dialModalItemActive: {
    backgroundColor: c.primarySurface,
  },
  dialModalItemText: {
    fontSize: 15,
    color: c.textPrimary,
  },
  dialModalItemDial: {
    fontSize: 14,
    color: c.textMuted,
  },
  dialModalItemDialActive: {
    color: c.primaryBright,
    fontWeight: '700' as const,
  },
});
