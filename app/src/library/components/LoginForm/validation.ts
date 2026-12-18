export interface LoginFormValues {
    mode: 'email' | 'phone';
    identifier: string; // email string OR local phone digits (without dial code)
    password: string;
}

export interface LoginFormErrors {
    identifier?: string;
    password?: string;
}

export const validateLoginForm = (values: LoginFormValues): LoginFormErrors => {
    const errors: LoginFormErrors = {};
    const normalized = values.identifier.trim();

    if (values.mode === 'email') {
        if (!normalized) {
            errors.identifier = 'Email is required';
        } else if (!/\S+@\S+\.\S+/.test(normalized)) {
            errors.identifier = 'Email is invalid';
        }
    } else {
        const digits = normalized.replace(/[\s\-().]/g, '');
        if (!digits) {
            errors.identifier = 'Phone number is required';
        } else if (!/^\d{6,13}$/.test(digits)) {
            errors.identifier = 'Enter a valid phone number';
        }
    }

    if (!values.password) {
        errors.password = 'Password is required';
    } else if (values.password.length < 6) {
        errors.password = 'Password must be at least 6 characters';
    }

    return errors;
};
