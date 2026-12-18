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
  forgotButton: {
    marginTop: 12,
    alignItems: 'center',
  },
  forgotButtonText: {
    color: c.primary,
    fontSize: 14,
    fontWeight: '600',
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
    modeToggle: {
        flexDirection: 'row',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: c.borderStrong,
        overflow: 'hidden',
        marginBottom: 20,
    },
    modeOption: {
        flex: 1,
        paddingVertical: 10,
        alignItems: 'center',
        backgroundColor: c.surfaceSubtle,
    },
    modeOptionActive: {
        backgroundColor: c.primary,
    },
    modeOptionText: {
        fontSize: 14,
        fontWeight: '600',
        color: c.textSecondary,
    },
    modeOptionTextActive: {
        color: c.onPrimary,
    },
    phoneRow: {
        flexDirection: 'row',
        gap: 8,
    },
    dialCodeButton: {
        flexDirection: 'row',
        alignItems: 'center',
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
        justifyContent: 'flex-end',
    },
    dialModalSheet: {
        backgroundColor: c.surface,
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
        maxHeight: '70%',
        paddingBottom: 24,
    },
    dialModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
    },
    dialModalTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: c.textPrimary,
    },
    dialModalClose: {
        fontSize: 18,
        color: c.textMuted,
        paddingHorizontal: 4,
    },
    dialModalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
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
        fontWeight: '700',
    },
});
