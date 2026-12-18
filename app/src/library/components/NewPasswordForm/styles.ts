import { StyleSheet } from 'react-native';
import type { ThemeColors } from '../../stylesheets/theme';

export const makeStyles = (c: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: c.surface,
  },
  header: {
    padding: 30,
    paddingTop: 60,
    alignItems: 'center',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: c.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: c.textSecondary,
    textAlign: 'center',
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
  errorText: {
    color: c.danger,
    fontSize: 12,
    marginTop: 5,
  },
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
  backContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 18,
  },
  backText: {
    color: c.textSecondary,
    fontSize: 14,
  },
  backLink: {
    color: c.primary,
    fontSize: 14,
    fontWeight: '600',
  },
});
