interface ValidationLimits {
  DEFAULT_TEXT_MAX: number;
  SHORT_TEXT_MAX: number;
  LONG_TEXT_MAX: number;
  EMAIL_MAX: number;
}

export const VALIDATION_LIMITS: ValidationLimits = {
  DEFAULT_TEXT_MAX: 30,
  SHORT_TEXT_MAX: 20,
  LONG_TEXT_MAX: 100,
  EMAIL_MAX: 254,
};
