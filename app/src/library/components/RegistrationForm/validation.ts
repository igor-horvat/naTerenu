export interface RegistrationFormValues {
  name: string;
  email: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export interface RegistrationFormErrors {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
}

export const validateRegistrationForm = (
  values: RegistrationFormValues
): RegistrationFormErrors => {
  const errors: RegistrationFormErrors = {};
  const normalizedName = values.name.trim();
  const normalizedEmail = values.email.trim();

  if (!normalizedName) {
    errors.name = 'Name is required';
  } else if (normalizedName.length < 2) {
    errors.name = 'Name must be at least 2 characters';
  }

  if (!normalizedEmail) {
    errors.email = 'Email is required';
  } else if (!/\S+@\S+\.\S+/.test(normalizedEmail)) {
    errors.email = 'Email is invalid';
  }

  if (values.phone.trim()) {
    const digits = values.phone.trim().replace(/[\s\-().]/g, '');
    if (!/^\d{6,13}$/.test(digits)) {
      errors.phone = 'Enter a valid phone number';
    }
  }

  if (!values.password) {
    errors.password = 'Password is required';
  } else if (values.password.length < 6) {
    errors.password = 'Password must be at least 6 characters';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password';
  } else if (values.password !== values.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match';
  }

  return errors;
};
