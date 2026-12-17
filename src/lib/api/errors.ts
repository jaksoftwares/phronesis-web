/**
 * Every API failure becomes an ApiError, normalised from RFC 9457 ProblemDetails
 * (`code`, `title`, `traceId`, field `errors`). Network failures become status 0, code `network.unreachable`.
 */

export type FieldErrors = Record<string, string[]>;

/** The code every closed endpoint answers with while the platform is closed for maintenance. */
export const MAINTENANCE = 'platform.maintenance';

interface ProblemBody {
  title?: string;
  detail?: string;
  status?: number;
  code?: string;
  traceId?: string;
  errors?: FieldErrors;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly traceId: string | undefined;
  readonly fieldErrors: FieldErrors;

  constructor(init: {
    status: number;
    code: string;
    message: string;
    traceId?: string;
    fieldErrors?: FieldErrors;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.traceId = init.traceId;
    this.fieldErrors = init.fieldErrors ?? {};
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }

  get isUnauthenticated(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isValidation(): boolean {
    return this.status === 400 && Object.keys(this.fieldErrors).length > 0;
  }

  get isMaintenance(): boolean {
    return this.code === MAINTENANCE;
  }

  /** Worth retrying automatically: network problems and server errors, never client errors. */
  get isTransient(): boolean {
    if (this.isMaintenance) return false;
    return this.status === 0 || this.status >= 500 || this.status === 429;
  }
}

const fallbackMessages: Record<number, string> = {
  400: 'Some of the information is not valid.',
  401: 'Please sign in to continue.',
  403: "You don't have permission to do that.",
  404: "We couldn't find what you were looking for.",
  409: 'This was changed by someone else. Refresh and try again.',
  429: 'Too many attempts. Please wait a moment and try again.',
};

export async function apiErrorFromResponse(response: Response): Promise<ApiError> {
  let body: ProblemBody = {};
  try {
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('json')) {
      body = (await response.clone().json()) as ProblemBody;
    }
  } catch {
    // Non-JSON error body (e.g. from a proxy): fall back to the status.
  }

  return new ApiError({
    status: response.status,
    code: body.code ?? (response.status >= 500 ? 'server.unexpected' : 'common.bad_request'),
    message:
      body.code === MAINTENANCE
        ? (body.detail ?? 'Phronesis is closed for maintenance. Please come back later.')
        : response.status >= 500
          ? 'Something went wrong on our side. Please try again.'
          : (body.title ??
            fallbackMessages[response.status] ??
            'The request could not be completed.'),
    traceId: body.traceId ?? response.headers.get('x-correlation-id') ?? undefined,
    fieldErrors: body.errors,
  });
}

export function networkError(): ApiError {
  return new ApiError({
    status: 0,
    code: 'network.unreachable',
    message: "We couldn't reach Phronesis. Check your connection and try again.",
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Message safe to show a person, for any thrown value. */
export function userMessage(error: unknown): string {
  return isApiError(error) ? error.message : 'Something went wrong. Please try again.';
}
