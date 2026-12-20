import { authErrorKey } from "./authErrors";

/**
 * Turns any error the app can meet into text in the user's language.
 *
 * The browser, Supabase and our own database and server functions all report
 * problems in English ("Load failed", "These hours overlap another entry for this
 * day"). Screens pass every caught error to errorMessage() together with their own
 * translated fallback, so nobody sees those English sentences.
 *
 * Our database and server functions are matched by their exact English text. That
 * text lives in this repository (supabase/*.sql, supabase/functions), so no server
 * change is needed, and tests/error-messages.test.cjs fails if a new message there
 * is not listed below.
 */

/** An error whose message is already written in the user's language. */
export class TranslatedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranslatedError";
  }
}

export type ErrorMeaning = { key: string; values?: Record<string, string> };

// Each translation key, followed by every English message that means it.
const messageGroups: Array<[string, string[]]> = [
  ["authErrors.session", [
    "Authentication required", "Worker authentication required", "Session expired or account disabled",
    "Not authenticated", "Invalid session", "Please sign in again before changing your email.",
    "Please sign in again to confirm your account.", "Stored session could not be read. Sign in again.",
    "Stored session is incomplete. Sign in again.", "Session is too large to store securely.",
  ]],
  ["authErrors.weak_password", ["Temporary password must be at least 8 characters"]],
  ["errors.permission", ["Not allowed", "Management permission required", "Admin permission required", "Admin required"]],
  // Supabase always sends a token, so in practice this means a server setting is missing.
  ["errors.server", ["Server configuration missing", "Server configuration or authorization missing"]],
  ["errors.invalidData", ["Invalid request", "Method not allowed", "Valid worker ID required", "Valid account and email required"]],
  ["errors.mustChangePassword", ["Change your password before continuing"]],
  // Account details
  ["errors.nameRequired", ["Enter a full name.", "Full name required"]],
  ["errors.nameInvalid", ["The name is too long or contains invalid characters."]],
  ["errors.phoneInvalid", ["Enter a valid phone number (up to 40 characters)."]],
  ["errors.invalidEmail", ["Enter a valid email address.", "Valid email required"]],
  ["errors.employmentLevelInvalid", ["Invalid employment level"]],
  ["errors.accountNotFound", ["Account not found."]],
  ["errors.loginNotFound", ["Login account not found"]],
  ["errors.emailChangeFailed", [
    "The email change could not be confirmed.", "The email change could not be confirmed",
    "Could not update the account email. Try again.",
  ]],
  ["errors.emailLinkInvalid", ["Invalid email confirmation address.", "The email confirmation link is invalid or expired."]],
  ["errors.emailLinkOtherDevice", ["Open the confirmation link on the device where you requested the email change."]],
  ["errors.ownEmailFlow", ["Use the verified email-change flow for your own account"]],
  // Workers and their accounts
  ["errors.workerUnavailable", ["Worker not found", "Worker not found or inactive", "Active worker required"]],
  ["errors.roleNotAllowed", ["Only worker or supervisor roles are allowed here"]],
  ["errors.ownAccountDeactivate", ["You cannot deactivate your own account"]],
  ["errors.ownAccountDelete", ["Cannot delete your own account"]],
  ["errors.deletionPending", ["Account deletion is pending or complete", "Account not found or deletion is pending"]],
  ["errors.deletedNoRestore", ["Deleted accounts cannot be restored"]],
  ["errors.deletionUnconfirmed", [
    "Deletion could not be confirmed", "Deletion could not be confirmed. Retry from the worker profile.",
    "Could not complete deletion. Refresh the worker profile and retry.",
  ]],
  // Job sites
  ["errors.siteUnavailable", ["Job site not found", "Job site not available", "Initial job site is not available"]],
  // Reports
  ["errors.reportNotFound", ["Report not found", "Submitted report not found"]],
  ["errors.reportLocked", ["Report cannot be edited", "Report is not editable"]],
  ["errors.reportChanged", ["Report changed. Reload before saving.", "Report changed. Reload before reviewing materials."]],
  ["errors.cannotSubmit", ["Report cannot be submitted from current state"]],
  ["errors.notAwaitingApproval", [
    "Only submitted reports can be approved", "Report is not awaiting approval", "Deleted reports cannot be approved",
  ]],
  ["errors.alreadySubmitted", ["A report for this job site and date is already submitted or approved"]],
  ["errors.reasonRequired", ["A rejection reason is required", "Write a reason for the worker"]],
  ["errors.categoryRequired", ["Choose a work category"]],
  ["errors.checkHours", ["Check date, hours and break"]],
  ["errors.invalidDate", ["Invalid work date"]],
  ["errors.endBeforeStart", ["End time must be after start time"]],
  ["errors.invalidBreak", ["Invalid break duration"]],
  ["errors.futureDate", ["Future reports are not allowed"]],
  ["errors.siteRequired", ["Choose a job site"]],
  ["errors.notAssigned", ["You are not assigned to this site", "Worker is not assigned to this job site"]],
  ["errors.interventionTitle", ["Enter customer / address / job title"]],
  ["errors.descriptionTooShort", ["Description is too short"]],
  ["errors.hoursOverlap", ["These hours overlap another entry for this day"]],
  ["errors.clearMaterialReview", ["Clear the material review before changing this report to leave"]],
  // Photos
  ["errors.photoInvalid", [
    "Invalid photo phase", "Invalid storage path", "Invalid photo path", "Upload the photo first",
    "Only before and after report photos are allowed", "Only after-work report photos are allowed",
  ]],
  // Materials and warehouse
  ["errors.materialsInvalid", [
    "Materials must be a JSON array", "Invalid material entry", "Invalid material list",
    "Select an active item, positive quantity and movement type",
  ]],
  ["errors.itemUnavailable", ["Invalid inventory item", "Inventory item not found"]],
  ["errors.quantityPositive", [
    "Material quantity must be greater than zero", "Delivery quantity must be positive", "Return quantity must be positive",
  ]],
  ["errors.quantityZero", ["Quantity cannot be zero"]],
  ["errors.usageNegative", ["Usage/damage quantity must be negative"]],
  ["errors.stockNegative", ["Movement would make stock negative"]],
  ["errors.insufficientWarehouse", ["Insufficient warehouse stock. Check the item and movement type."]],
  ["errors.approveFirst", ["Approve the work before reviewing materials"]],
  ["errors.cannotReverse", ["Cannot reverse materials already consumed. Correct inventory first."]],
];

const keyByMessage = new Map<string, string>(
  messageGroups.flatMap(([key, messages]) => messages.map((message) => [message, key] as [string, string])),
);

// Messages that carry details, and Supabase Auth's own text when an account is
// created or its email changed (create-worker passes on only the message).
const messagePatterns: Array<[RegExp, (match: RegExpMatchArray) => ErrorMeaning]> = [
  [/^Insufficient stock for (.+): available (.+), requested (.+)$/s,
    (m) => ({ key: "errors.insufficientStock", values: { item: m[1], available: m[2], requested: m[3] } })],
  [/^A \S+ photo is already attached to this report$/, () => ({ key: "errors.photoInvalid" })],
  [/^Account setup failed\. Account (\S+) needs administrator cleanup/,
    (m) => ({ key: "errors.accountSetupFailed", values: { id: m[1] } })],
  [/already been registered|User already registered/i, () => ({ key: "errors.emailTaken" })],
  [/Unable to validate email address/i, () => ({ key: "errors.invalidEmail" })],
  [/Password should (be at least|contain)|weak and easy to guess|known to be weak/i, () => ({ key: "authErrors.weak_password" })],
];

// What browsers, the phone app and Supabase say when the request never got an answer.
// Safari, which every worker's iPhone uses, says only "Load failed".
const networkText = /(^|: )(Failed to fetch|Load failed|fetch failed|Network request failed)\b|NetworkError when attempting to fetch resource|Failed to send a request to the Edge Function|The Internet connection appears to be offline|The network connection was lost|ERR_(INTERNET_DISCONNECTED|NETWORK_CHANGED|NAME_NOT_RESOLVED|CONNECTION_(REFUSED|RESET|CLOSED|TIMED_OUT))|aborted a request|signal is aborted/;
const serverText = /upstream connect error|Service Unavailable|Bad Gateway|Gateway Time-?out|project is paused/i;
const sessionText = /JWT expired|Invalid JWT|JWSError|Invalid Compact JWS|Auth session missing/i;
const permissionText = /row-level security|permission denied/i;
const photoTooLargeText = /exceeded the maximum allowed size|Payload too large|Entity too large/i;
const photoTypeText = /mime type|invalid_mime_type/i;
const rateLimitText = /Too Many Requests|rate limit/i;

const invalidDataCodes = new Set(["23502", "23514", "22P02", "22007", "22008", "22003", "22023"]);
const serverCodes = new Set(["PGRST000", "PGRST001", "PGRST002", "PGRST003", "57014", "53300"]);

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

/** What went wrong, as a translation key, or null when the screen's own message fits best. */
export function errorMeaning(error: unknown): ErrorMeaning | null {
  if (typeof error === "string") error = { message: error };
  if (!error || typeof error !== "object") return null;
  const fields = error as Record<string, unknown>;
  const message = text(fields.message).trim();
  const name = text(fields.name);
  const code = typeof fields.code === "number" ? String(fields.code) : text(fields.code);
  const status = Number(fields.status ?? fields.statusCode) || 0;

  const known = keyByMessage.get(message);
  if (known) return { key: known };
  for (const [pattern, meaning] of messagePatterns) {
    const match = message.match(pattern);
    if (match) return meaning(match);
  }

  if (code === "email_exists" || code === "user_already_exists") return { key: "errors.emailTaken" };
  if (code === "email_address_invalid") return { key: "errors.invalidEmail" };
  const auth = authErrorKey(error);
  // The library reports a server failure (5xx) with the same class as a lost connection.
  if (auth === "network") return { key: status >= 500 ? "errors.server" : "authErrors.network" };
  if (auth) return { key: `authErrors.${auth}` };

  if (name === "FunctionsFetchError" || name === "AbortError" || name === "TimeoutError") return { key: "authErrors.network" };
  if (name === "FunctionsRelayError") return { key: "errors.server" };
  if (networkText.test(message)) return { key: "authErrors.network" };

  if (code === "42501") return { key: "errors.permission" };
  if (code === "23505") {
    return { key: /sku/i.test(`${message} ${text(fields.details)}`) ? "errors.skuTaken" : "errors.duplicate" };
  }
  if (code === "23503") return { key: "errors.linked" };
  if (code === "22001") return { key: "errors.tooLong" };
  if (invalidDataCodes.has(code)) return { key: "errors.invalidData" };
  if (code === "PGRST116") return { key: "errors.notFound" };
  if (code === "PGRST301" || code === "PGRST302" || code === "PGRST303") return { key: "authErrors.session" };
  if (serverCodes.has(code)) return { key: "errors.server" };

  if (status === 413 || photoTooLargeText.test(message)) return { key: "errors.photoTooLarge" };
  if (status === 415 || photoTypeText.test(message)) return { key: "errors.photoType" };
  if (status === 429 || rateLimitText.test(message)) return { key: "authErrors.rate_limit" };
  if (sessionText.test(message)) return { key: "authErrors.session" };
  if (permissionText.test(message)) return { key: "errors.permission" };
  if (status === 401) return { key: "authErrors.session" };
  if (status === 403) return { key: "errors.permission" };
  if (status >= 500 || serverText.test(message)) return { key: "errors.server" };
  return null;
}

/** True when the request got no usable answer: no signal, or the server is down. */
export function isConnectionError(error: unknown) {
  const key = errorMeaning(error)?.key;
  return key === "authErrors.network" || key === "errors.server";
}

/**
 * The error in the user's language. `fallback` is the screen's own translated
 * message, used for anything the app has no better words for.
 */
export function errorMessage(error: unknown, t: (key: string) => string, fallback: string): string {
  if (error instanceof TranslatedError) return error.message || fallback;
  const meaning = errorMeaning(error);
  if (!meaning) return fallback;
  const translated = t(meaning.key);
  if (translated === meaning.key) return fallback;
  return Object.entries(meaning.values ?? {}).reduce(
    (result, [name, value]) => result.split(`{${name}}`).join(value),
    translated,
  );
}
