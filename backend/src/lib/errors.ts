// Domain/application error with an HTTP status and a stable code (docs/API_CONTRACTS.md §1).
// The mobile app maps `code` to Indonesian text; `message` is for developers and must never
// contain secrets, tokens or private payloads.

export type FieldErrors = Record<string, string[]>;

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const unauthenticated = () => new AppError(401, 'UNAUTHENTICATED', 'Missing or invalid ID token');
export const forbidden = () => new AppError(403, 'FORBIDDEN', 'Out of scope');
export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (code: string, message: string) => new AppError(409, code, message);
export const unprocessable = (code: string, message: string) => new AppError(422, code, message);
