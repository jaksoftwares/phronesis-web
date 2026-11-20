import { z } from 'zod';

/** Mirrors the API's length rule (PasswordRules); the API also checks breaches and personal details. */
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters. A short sentence you will remember works well.`;

export const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);

/** A new password typed twice; the second must match. */
export function withConfirmation<T extends z.ZodRawShape>(shape: T, field: string = 'password') {
  return z.object({ ...shape, confirm: z.string() }).refine(
    (values) => {
      const all = values as Record<string, unknown>;
      return all[field] === all.confirm;
    },
    {
      message: 'The two passwords are different.',
      path: ['confirm'],
    }
  );
}
