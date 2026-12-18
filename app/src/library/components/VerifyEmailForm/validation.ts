export interface VerifyEmailValues {
  email: string;
}

export interface VerifyEmailErrors {
  email?: string;
}

export const validateVerifyEmail = (values: VerifyEmailValues): VerifyEmailErrors => {
  const errors: VerifyEmailErrors = {};
  const normalizedEmail = values.email.trim();

  if (!normalizedEmail) {
    errors.email = 'Email is required';
  } else if (!/\\S+@\\S+\\.\\S+/.test(normalizedEmail)) {
    errors.email = 'Email is invalid';
  }

  return errors;
};
