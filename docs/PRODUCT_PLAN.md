# DrawAI product plan

## Product

DrawAI is a product-draw dashboard. People browse a catalog, join a draw with a
free entry, and see a winner selected only after the configured entry capacity
is reached. A draw is not an auction: entries do not contain bids, prices, or
payment details, and entry count does not affect a participant's odds.

## MVP rules

- Each draw has one product, a fixed entry capacity, and at most one entry per
  participant.
- A draw accepts entries until it reaches capacity. The request that fills the
  final slot closes the draw and selects one of its participants uniformly at
  random using a cryptographically secure random number generator.
- Closed draws reject further entries; the winner and draw status are persisted.
- The MVP identifies a participant by a caller-provided display name. This is
  for local/demo use only: it is not authentication and must not be used to
  distribute real prizes.
- Entries are free. No payments, paid odds, cash equivalents, or purchase
  requirements are supported.
- SQLite is the local persistent store. A production deployment must provide a
  durable writable volume and Node.js 22.13 or newer. Multi-region/serverless
  deployment, authenticated accounts, audit-grade draw proofs, and fulfillment
  are out of scope.

## Data and API

SQLite stores seeded catalog/draw records and entries. The entry table has a
unique `(draw_id, participant_key)` constraint; a transaction checks the draw,
inserts the entry, and closes/selects the winner when capacity is reached.

- `GET /api/draws` returns the catalog, entry counts, capacity, and
  closed-draw winner.
- `POST /api/draws/:id/entries` accepts `{ "displayName": "..." }`, returning
  the updated draw. It reports invalid input, duplicate participation, unknown
  draws, and closed draws with appropriate HTTP errors.

## Implementation plan

1. Replace the portfolio shell with the responsive DrawAI dashboard: product
   cards, progress/capacity, filters, entry dialog, navigation, and a winner
   view.
2. Implement the SQLite schema, seed data, transaction-safe entry service, and
   documented API routes.
3. Connect the dashboard to the API, expose loading/empty/error/success states,
   and refresh counts from persisted state.
4. Update metadata, ignore local database files, document setup, API behavior,
   product limits, and deployment requirements.
5. Verify the production build and exercise the entry lifecycle, duplicate and
   closed-draw rejection, and persistence.

## Acceptance checks

- The dashboard is usable on narrow and wide screens and identifies the
  product, entry capacity, and draw state.
- A participant can join an open draw once; counts and progress update.
- The final unique participant closes the draw and causes exactly one persisted
  winner to appear; additional or duplicate entries are rejected.
- API errors are visible to the user. Refreshing the page preserves backend
  state.
- The project builds with strict TypeScript and the README agrees with this
  plan.

## Later production requirements

Before any real prize distribution, replace display-name identity with
authenticated accounts, review the applicable sweepstakes/lottery/privacy laws,
publish official rules and eligibility criteria, add a tamper-evident
selection/audit process and operational monitoring, and integrate verified
fulfillment. Do not enable payments or paid entries as a shortcut.
