export interface NewPasswordValues {
  password: string;
  confirmPassword: string;
}

export interface NewPasswordErrors {
  password?: string;
  confirmPassword?: string;
}

export const validateNewPassword = (values: NewPasswordValues): NewPasswordErrors => {
  const errors: NewPasswordErrors = {};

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
