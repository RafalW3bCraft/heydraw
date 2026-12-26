# Heydraw API

All JSON responses are private and uncached. The application uses same-origin JSON requests with the X-Heydraw header set to 1 for POST. The browser sends the host-only session cookie. Expect JSON error messages with HTTP 400 for invalid data, 401 for missing sign-in, 403 for permission failures, 404 for unavailable records, 409 for conflicting state and 429 for throttling.

| Route under /api | Contract |
| --- | --- |
| GET health/live, health/ready | Process and database status respectively |
| GET state, draws | State contains the signed-in profile, sessions, messages and catalog. Draws returns only the visible catalog. |
| GET proof/{campaign UUID} | After selection, returns seed, sorted receipts, roster hash and zero-based winning position |
| GET admin | Operator counts, activity and support requests |
| POST register, login, logout, recover | Registration accepts handle, nickname, password and accepted. Login takes handle and password. Recovery takes handle, code and new password. Save the new code when provided. |
| POST profile, revoke, password, remove | Edit nickname and alerts, revoke other sessions, rotate password and recovery code, or close a member account. |
| POST setup | One-time role enrollment with current password and deployment code |
| POST favorite, enter, acknowledge | Set saved state, submit accepted rules and the commitment for a campaign ID, or acknowledge your selected receipt. A repeated entry returns the original receipt. |
| POST team-lookup | Original owner only. Supply an exact handle to review a different account's id, handle, role and join time. |
| POST team-access | Original owner only. Supply the reviewed id and handle, desired role (admin or member), current owner password in current and confirmed set to true. Changes are logged and end the target's sessions. Accounts with entries cannot become admins. |
| POST draft-photos | Admin only. Supply id, current commitment and ordered images. Each item must be a retained digest from this draft or a new JPEG data URL. The first image becomes the cover. Returns the updated commitment, required for publishing or resuming an edited draw. |
| POST create, publish, pause, cancel | Admin lifecycle. Capacity from 2 to 10,000. Deadline as UTC epoch seconds within 90 days. Publish resumes paused draws. Only empty campaigns can be cancelled. |
| POST support, reply | Private member question and operator reply |

## Profiles and media

GET state includes the account language. GET state?profile=1 includes the signed-in user's private profile. POST profile takes the existing nickname and alerts plus optional language (en or hi), fullName, address, city, postal, country and avatar. An empty avatar clears it. POST register accepts an optional language. The form compresses images in the browser before submission. Supply JPEG data URLs, up to 120,000 characters for avatars or 450,000 per product photo. The service re-encodes each image as WebP and drops metadata.

POST create supports a description up to 1,500 characters, brand, specs, original, retail, currency (INR, USD, GBP, EUR), titleHi, descriptionHi, specsHi and images (at most six). Prices are decimal strings with up to two fractional digits. Price fields are optional. When there is a real award its official value controls the retail price. Total request bounds are 2,800,000 bytes for creation or draft photo changes, 135,000 for profile and 8,192 for other standard forms.

GET photo/{campaign UUID}/{digest} serves WebP bytes. Only administrators may see unpublished media. Published product photos are publicly cacheable. Compare the SHA-256 of the returned bytes with the corresponding image identifier in the product string to check a photo independently. The result verifier compares the committed identifiers as part of the listing. It does not fetch every photo. Presentation-only catalog examples have no product string.

## Selection specification

Use UTF-8 JSON arrays without whitespace and lowercase SHA-256 hex digests. The version string is heydraw-1. The commitment hashes the array of version, ID, title, description, capacity, deadline, theme, rules version and secret seed. When product is a nonempty string, insert that exact string immediately before the secret seed. Do not parse and reserialize it for verification. Legacy draws omit this field. Each accepted entry has a random 128-bit hex receipt. The roster hash covers the sorted receipt array. For a counter starting at zero, hash the array of version, commitment, secret, roster hash and counter. Read the first eight hex digits as an unsigned integer. Accept values smaller than floor(2^32 / count) times count. Otherwise increment the counter and repeat. The selected position is the accepted value modulo count.

The server locks each campaign in Postgres or acquires an immediate SQLite write transaction. Only one primary result can exist and the winning receipt must refer to an entry in that campaign. An empty expired draw is cancelled. The first data request after the deadline finalizes pending results. There is no continuous worker. Compare a previously saved commitment to the published one. This process does not independently establish roster eligibility or operator integrity.

## Awards and notifications

GET state also returns a desk with status flags, the signed-in user's claim timeline, inbox and email status. Operators see all cases, delivery counts and the verified contact only for active prize review and fulfillment. Public draw and proof responses exclude case data.

| Route under /api | Contract |
| --- | --- |
| POST create | Optional mode practice, rehearsal or prize. Award campaigns take hours. Prize drafts require sponsor, prize, value, eligibility, delivery, url and approved. The server snapshots operator, market and rules version in the committed rules string. |
| POST publish, enter | New prize publication requires confirmed and at least one photo. Set the official value as INR, USD, EUR or GBP followed by a space and a positive amount with zero or two fractional digits. Entering requires a verified email and eligible in addition to the original receipt contract. |
| POST send-code, verify-code | Request confirmation for an email and verify a six-digit code. A confirmed address cannot be reused on another account. |
| POST decision-code | Send an action-specific code using id, step and version for an eligible party in a real claim. |
| POST claim | Send id, step, current password, version and confirmed. Include code for real submissions, declines and operator decisions. Member steps are submit, decline, receive and dispute. Operators use approve, correct, reject, ship, replace and resolve. Provide note for review, correction response and dispute decisions. Provide tracking for dispatch or replacement. Successful writes invalidate stale versions. |
| POST seen, retry-mail | Mark own inbox read or requeue failed alerts as an administrator. |
| POST maintenance | Scheduler-only bearer authentication, separate from browser requests. See the [operations guide](FULFILLMENT.md). |

POST test-mail is limited to the owner and sends to the fixed Resend simulator. GET admin includes operations.mailSetup with configuration flags and operations.mailTest with the latest attempt time and delivery status. Neither field includes a secret or provider ID.

GET admin includes operations with configuration checks, last maintenance time, counts by mail outcome and up to ten recent delivery issues. Only signed-in operators receive these fields. No sender credentials or signing keys are returned.

POST mail-events is an independent Resend callback. It requires a valid signature on the raw application/json body, Svix message ID and timestamp and a configured signing secret. The request size limit is 64 KiB. It does not authenticate through a browser session. See the [delivery runbook](FULFILLMENT.md#delivery-monitoring).

POST email-alerts takes a boolean enabled for the current member. Turning on rehearsal and support emails requires verified contact and a configured provider. GET state exposes desk.optedIn only to the member's own session.

POST preview-maintenance accepts only the configured GitHub Actions identity for the hourly preview job. GET admin reports operations.previewEnabled and operations.previewRun. The preview and commercial heartbeat are independent.
