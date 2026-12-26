# Prize operations

The hosted preview supports practice and rehearsal. A rehearsal is free, has no inventory and sends optional alerts only to verified subscribers. Real campaigns are disabled by default. The supported pilot is one free entry per eligible account, one physical item, one winning receipt, sponsor-managed delivery and no alternate selection. No paid entries, checkout, cash, automatic shipping or redraws are implemented.

## Rehearse the workflow

1. In Administration choose Rehearsal, a title that says test, a capacity of two and a deadline. Check the locked details and publish. An operator cannot enter.
2. Two members sign in separately and enter. Save both receipts. Verify the result when the second entry closes the draw. The original practice workflow remains unchanged for older draws.
3. The selected member opens the bell or View claim and confirms with their password. Account closure waits for unresolved rehearsal and prize obligations. Users may contact support if they need help.
4. In Fulfillment select Needs action. Request a correction to test resubmission. Use sample references only. Approve, then record a simulated carrier and tracking reference. A shipment record must correspond to actual sponsor confirmation in a real campaign.
5. The winner confirms receipt or reports an issue. The operator records replacement dispatch or an agreed resolution. Verify the case history, public proof, inbox and status after reloading both sessions. Download the fulfillment report and check entry counts, time to claim, dispatch, receipt and dispute counts. The JSON includes every campaign with a claim. Filter it by sponsor and mode before sharing any figures.

## Before real availability

- Confirm legal entity, one eligible market, age limits, sponsor authorization, inventory, insurance, tax handling, delivery cost and timing, eligibility review, data retention, complaints and approved official rules. The operator must confirm that the rules match the product, including expiry, rejection, no redraw and corrections. Host the approved document at a permanent version-specific HTTPS URL. The commitment includes the URL and version. Archive the document separately as the URL alone cannot prove its contents.
- Verify the operator mailbox and support inbox, sender domain, bounce handling and sponsor contact channel. Run a controlled mail delivery drill, including spam and bounce review, before offering an item. The transactional provider may accept a message that never reaches an inbox.
- Provision durable PostgreSQL, an HTTPS application, reliable scheduling and monitoring. Verify restoration of an isolated backup, monitor successful scheduled runs, and record an incident owner. Avoid relying on the free preview for time-sensitive operations. Keep test users and practice seed data separate. Do not change plans without budget approval.
- Review organizer access, sign-in MFA, eligibility evidence, independent result checks, operating cost and sponsor sign-off. Verification of an inbox alone cannot establish age, identity, residency or one person per account. The operator checks evidence via the sponsor's approved private process before approval. Record a non-sensitive reference to the check. Never upload identity documents or shipping addresses to Heydraw.

## Configuration

Configure secrets in the hosting provider. Never put keys or codes in a public repository, URL or ticket. Existing claims still require their email configuration if new prizes are disabled.

| Setting | Purpose |
| --- | --- |
| DATABASE_URL | Dedicated PostgreSQL connection. Use secure transport for hosted data. |
| APP_ORIGIN | Exact HTTPS origin without a trailing slash |
| LEGAL_OPERATOR, PRIZE_MARKET, APPROVED_RULES_VERSION | Reviewed values for new drafts. Changing them stops new entries and publication on incompatible awards. |
| OPERATOR_EMAIL | Private operator mailbox for high-impact decision codes |
| MAIL_FROM, RESEND_API_KEY | Verified bare sender address and restricted provider credential |
| RESEND_WEBHOOK_SECRET | Signing key for the delivery endpoint |
| MAINTENANCE_KEY | Random scheduler credential with at least 32 characters |
| REAL_PRIZES_ENABLED | Leave unset until all launch checks pass. Only the literal true enables the gate. |
| PREVIEW_CATALOG | Leave unset on a clean prize database |
| SUPPORT_EMAIL, SECURE_COOKIES | Reachable support address and secure hosted cookies |

Run authenticated POST /api/maintenance from a private scheduler every five minutes. Supply an Authorization header with the Bearer scheme and MAINTENANCE_KEY. The endpoint closes due draws, sends reminders, expires pending cases and drains up to five messages. It records a heartbeat after processing. Alert on failed calls or a growing queue. After 15 minutes without a heartbeat new prize drafts, publication and entries stop. Ordinary data requests also process deadlines. The commercial scheduler remains an external dependency. See the separate free preview schedule below.

After clearance, create one prize draft. Enter sponsor, prize, a photo and the official retail value in INR, USD, GBP or EUR, eligibility, delivery terms, a 48–720 hour claim window and approved rules URL. Check the public-facing draft fields, archive terms and commitment before publishing, and monitor the first entry. If issues occur, disable new prize entry, pause affected draws and keep maintenance and email running. Do not deploy a pre-claims build against active award campaigns.

## Decisions and incidents

- Selection and invitation commit together. Only the member attached to the winning ticket can act. Review time does not consume a submitted claim's response window. Each correction grants a new full window. One reminder is generated during the final 24 hours. Expiry, decline and rejection leave the result intact. Handle appeals through support and the published process.
- Every claim action requires a current password and exact case version. For prize submissions, declines and operator decisions, request the six-digit decision code in the form. Only the latest code for the current action is valid for ten minutes. Initial email ownership is also verified before entry. Delivery updates and case notes are private to the member and operator.
- Real entry receipts and claim alerts use a persistent queue with a stable provider idempotency key, five automatic attempts, and increasing delays. Check the operator queue and provider logs before retrying failed mail. Codes are immediate and expire. They are never included in the queue. Review stale alerts before manual retries. Inbox activity is authoritative.
- Escalate missing packages to the sponsor. Verify delivery and complaint evidence independently. Keep sponsor and carrier records outside the application. Do not mark an unresolved case delivered. Reconcile the selection, dispatch, disputes and actual receipt before a sponsor renewal.

## Delivery monitoring

Open **Administration → Resend delivery check**. Enter the sending key and signing secret only in the hosting dashboard. The site displays configuration status without revealing either secret. The site owner can choose **Test Resend delivery** up to three times per hour. One message goes to the provider's delivery simulator per attempt. It consumes one send. An accepted request stays pending until the signed event arrives. The latest test is separate from participant totals. Simulated delivery does not verify inbox placement. Use a controlled, approved mailbox for the final drill.

Each accepted real entry queues one confirmation linking to its draw. Repeating an entry request returns the existing receipt without another email. A submitted claim or delivery dispute queues one alert to the configured operator mailbox regardless of team size. Every administrator can review their in-app notice. Claim changes retire obsolete unsent invitations and reminders. Messages already in flight may still arrive. Review the current status in Heydraw. Tracking references, private notes, personal contact details and actual receipt identifiers are excluded from notification text.

Open Administration and expand Launch checklist. A check for a configured value confirms its presence and format only. Confirm that the organization controls each address and that the sender and delivery events work in a separate approved test before publishing.

Set RESEND_WEBHOOK_SECRET to the signing secret for a dedicated Resend webhook. Subscribe the HTTPS path /api/mail-events to email.delivered, email.delivery_delayed, email.bounced, email.failed, email.suppressed and email.complained. Use the exact signing secret from the provider's webhook settings. The server verifies the timestamp, message ID, signature and raw body before processing. See [Resend's verification guide](https://resend.com/docs/webhooks/verify-webhooks-requests) and the [Svix signing specification](https://docs.svix.com/receiving/verifying-payloads/how-manual).

- Verify a controlled delivery appears in Prize email outcomes. Queued claim alerts and optional support updates have matching notices. Verification codes are excluded. An unmatched provider ID and status can wait for an in-flight send result for up to a day before routine cleanup. Raw delivery payloads are discarded.
- Inspect recent delivery issues and compare with provider records. A delayed event cannot overwrite confirmed delivery. A complaint or bounce takes precedence. Duplicate events do not repeat the inbox warning.
- New automatic claim mail is held for accounts with recorded bounces, complaints or suppressions. User-requested codes are handled separately. An operator must follow up under the published rules. Do not use the retry control to override a complaint. The existing claim and deadline remain visible in the account.
- Queue failures represent requests that were never confirmed by the provider. The retry control applies to these failures only. Review delivery and contact disputes before acting. The inbox remains available without outbound email.

## Isolated recovery rehearsal

Run `bash tests/recovery.sh` as a non-root user with Node 24, installed project dependencies, PostgreSQL 18 initdb and pg_ctl on PATH and loopback port 56744 free. The script creates a private local database with a temporary password. It does not load a remote connection string or connect to Neon.

Two application workers submit 100 distinct practice accounts to a rehearsal draw. The script submits the winner's claim, cleanly shuts down the test database and copies the stopped cluster. A separate restored copy must reproduce the exact draw, receipt list, selection proof, claim history and inbox count. The winner must be able to sign in and open the same claim. Temporary files are removed on exit.

This is an offline test of application recovery using synthetic records. Measure the actual hosted backup recovery point and time separately using a clean isolated environment. Do not copy a running database directory or overwrite the live database.

## Free preview schedule

The GitHub Actions workflow in .github/workflows/maintenance.yml targets minute 23 of each hour, with manual dispatch from main. A change to that workflow on main also triggers a deployment check after a short wait. It uses a standard hosted runner only on the original public repository. No checkout or long-lived scheduling key is needed. It obtains a short-lived GitHub identity for the exact Render endpoint. The application checks signature, issuer, audience, expiry, repository ID and name, workflow path, main branch, event type and visibility.

Set HEYDRAW_PREVIEW_CRON to github in Render to opt in. Administration shows the most recent successful preview run. This job closes overdue draws, processes reminders, expires unanswered claims and flushes pending notices. Visiting the site can process due draws sooner. GitHub can delay or drop a run. Review [the workflow history](https://github.com/RafalW3bCraft/heydraw/actions/workflows/maintenance.yml) and keep track of shared Render and Neon quotas. Disable the workflow before switching to paid infrastructure or enabling real prizes.

The preview endpoint records scheduler row 2. Only the independent commercial scheduler records row 1. Hourly preview jobs can never satisfy the 15-minute commercial launch gate.

## Optional notifications

Configure APP_ORIGIN with the Render HTTPS origin, MAIL_FROM with an approved address such as info@heydraw.cv, and RESEND_API_KEY with a sending-only credential scoped to the verified domain. Configure signed delivery events separately. Keep all secrets out of the repository. Verify domain ownership, including mail authentication records in the owner's DNS dashboard, before attempting delivery.

Sign in as a member and open Claims. When the sender is configured, verify an address with a short-lived code and choose Turn on optional emails. Rehearsal claim updates and support replies can now send a short alert without including case notes, tracking numbers or support text. To stop notifications, select Turn off optional emails. This clears unsent optional messages. A provider request already in flight can still arrive. Account verification and real prize messages are separate.

## Hosted recovery check

Use an isolated, time-specific Neon branch within the history window. Compare campaign, entry, account, result, claim, notice, delivery and event counts, result integrity and independent fingerprints for commitments, the receipt roster and selected results. Do not edit or restore over the active database. Keep the temporary copy private and remove it after approval. This verifies recoverability at the requested point. It does not measure a complete application failover or replace a separate backup.
