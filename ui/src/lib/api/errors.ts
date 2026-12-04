/**
 * Errors from the API layer (demo engine or backend). The UI shows text for `code` in the
 * member's language; `message` is English, for logs and developers.
 */
export type ApiErrorCode =
  | "timeout" // the service took too long
  | "unreachable" // network error, service down, CORS
  | "http" // backend answered with an error status; `message` holds its detail, if any
  | "consent_required"
  | "check_expired" // the analysis to report is no longer known (e.g. after a reload)
  | "campaign_not_found"
  | "already_decided"
  | "approval_fields_required"
  | "analyst_token"; // backend mode: missing or wrong analyst token

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    message: string,
    public status: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
