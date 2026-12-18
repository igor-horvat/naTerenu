export interface ForgotPasswordValues {
  email: string;
}

export interface ForgotPasswordErrors {
  email?: string;
}

export const validateForgotPassword = (
  values: ForgotPasswordValues
): ForgotPasswordErrors => {
  const errors: ForgotPasswordErrors = {};
  const normalizedEmail = values.email.trim();

  if (!normalizedEmail) {
    errors.email = 'Email is required';
  } else if (!/\S+@\S+\.\S+/.test(normalizedEmail)) {
    errors.email = 'Email is invalid';
  }

  return errors;
};
