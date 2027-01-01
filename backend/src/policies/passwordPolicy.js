export const PASSWORD_MIN_LENGTH = 8;

/**
 * Password creation/change rules shared by the API and the browser forms.
 * Initial account provisioning can still use the legacy six-character minimum;
 * self-service password changes must meet the stronger published policy.
 */
export const getPasswordValidationError = (password) => {
  if (typeof password !== "string" || password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) {
    return "Password must include uppercase and lowercase characters";
  }
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    return "Password must include a special character";
  }
  return null;
};
