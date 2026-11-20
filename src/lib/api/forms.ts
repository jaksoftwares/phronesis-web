import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { isApiError } from './errors';

/**
 * Puts server-side validation errors (ProblemDetails `errors`, camelCase paths) onto the matching
 * react-hook-form fields. Returns the message for errors that belong to no field, to show in a form-level alert.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[]
): string | null {
  if (!isApiError(error)) {
    return 'Something went wrong. Please try again.';
  }

  const unmatched: string[] = [];
  for (const [path, messages] of Object.entries(error.fieldErrors)) {
    const message = messages[0];
    if (!message) continue;
    if ((fields as readonly string[]).includes(path)) {
      setError(path as Path<T>, { type: 'server', message });
    } else {
      unmatched.push(message);
    }
  }

  if (unmatched.length > 0) return unmatched.join(' ');
  return Object.keys(error.fieldErrors).length > 0 ? null : error.message;
}
