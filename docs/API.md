# Heydraw API

All data responses are private and uncached. The application uses same-origin JSON requests with the X-Heydraw header set to 1 for POST. The browser sends the host-only session cookie. Expect JSON error messages with HTTP 400 for invalid data, 401 for missing sign-in, 403 for permission failures, 404 for unavailable records, 409 for conflicting state and 429 for throttling.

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
| POST create, publish, pause, cancel | Admin lifecycle. Capacity from 2 to 10,000. Deadline as UTC epoch seconds within 90 days. Publish resumes paused draws. Only empty campaigns can be cancelled. |
| POST support, reply | Private member question and operator reply |

## Selection specification

Use UTF-8 JSON arrays without whitespace and lowercase SHA-256 hex digests. The version string is heydraw-1. The commitment hashes the array of version, ID, title, description, capacity, deadline, theme, rules version and secret seed. Each accepted entry has a random 128-bit hex receipt. The roster hash covers the sorted receipt array. For a counter starting at zero, hash the array of version, commitment, secret, roster hash and counter. Read the first eight hex digits as an unsigned integer. Accept values smaller than floor(2^32 / count) times count. Otherwise increment the counter and repeat. The selected position is the accepted value modulo count.

The server locks each campaign in Postgres or acquires an immediate SQLite write transaction. Only one primary result can exist and the winning receipt must refer to an entry in that campaign. An empty expired draw is cancelled. The first data request after the deadline finalizes pending results. There is no continuous worker. Compare a previously saved commitment to the published one. This process does not independently establish roster eligibility or operator integrity.
