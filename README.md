# Heydraw

Free practice draws with account-bound receipts and a browser-verifiable result. [Live practice site](https://heydraw.onrender.com) · Target domain [heydraw.cv](https://heydraw.cv). Contact **info@heydraw.cv**.

**Hosted preview only.** Product drawings are illustrations. There are no physical prizes, paid entries, purchase requirements or cash awards. The catalog starts with zero entrants. Accounts use pseudonyms and recovery codes. One account does not prove a person's identity.

[Watch the English and Hindi video guide](https://heydraw.onrender.com/guide) · [Product publishing guide](docs/PRODUCT_PLAN.md)

Guests can switch languages in the header. Signed-in users can choose English or हिन्दी in Profile and save settings to carry the preference to other devices. Add a private photo and optional sample address there. Product pages support a zoomable gallery, brand, specifications, a live countdown and price comparisons. Demo prices are illustrative. All entries remain free.

[Try the interactive guide](https://heydraw.onrender.com/try) · [Permissions, draw design and project comparisons](docs/DRAW_REVIEW.md)

## Local setup

Use Node 24 and npm.

```sh
npm ci
PREVIEW_CATALOG=true npm run dev
```

Visit http://localhost:3000. Development uses a new local SQLite file at `data/heydraw.sqlite` unless you set `DATABASE_URL`. The legacy demo database is never imported.

```sh
./node_modules/.bin/playwright install --with-deps chromium
npm run verify
```

Set `CHROMIUM_PATH` instead if you have a system Chromium. Tests launch a production server on loopback ports 3111, 3112 and 3131 and create temporary users and campaigns. The default test database is disposable SQLite. For a second pass set `HEYDRAW_TEST_PG` to a fresh disposable Postgres database on 127.0.0.1. Never run fixtures on a shared database.

## Deployment

Use a Render Node web service in Singapore with build command `npm ci --include=dev && npm run build`, start command `npm start -- --hostname 0.0.0.0 --port $PORT`, Node 24 and liveness path `/api/health/live`. Verify `/api/health/ready` and `/api/state` after deployment. Avoid polling the database while idle on a free plan.

| Setting | Purpose |
| --- | --- |
| DATABASE_URL | Private Neon Postgres URI with TLS. Production fails closed without database configuration. |
| PREVIEW_CATALOG | Set to true once to create four empty examples. Never creates sample entrants. |
| SECURE_COOKIES | Set to true for HTTPS. Automatically enabled on Render. |
| APP_ORIGIN | Optional exact trusted HTTPS origin without trailing slash. Render's service URL and heydraw.cv are recognized. |
| SUPPORT_EMAIL | Public support contact. In-app support works independently of email. |
| ADMIN_SETUP_KEY | Generate privately with at least 32 random bytes. Keep in a secret environment variable. |
| HEYDRAW_DB | Explicit local SQLite file for tests or single-host local operation only. |

Register your own operator account, retain its recovery code privately, then open `/setup` on the same host with the current password and private setup key. Enrollment is transactional and can run once per database. Remove the key from Render after activation. Do not put it in a URL or share it. Administrators cannot join draws. Use a separate regular account for participant testing.

## Claims and fulfillment

[Open the claims guide](https://heydraw.onrender.com/claims) · [Operator runbook](docs/FULFILLMENT.md)

The operator can run a full no-prize rehearsal including private claims, review, reminders, dispatch and disputes. Real sponsor campaigns require separately approved configuration, working email and a recent scheduler heartbeat. All prize-mode tests use isolated data and a local mail fixture.

## Operations

The admin panel manages campaigns, reviews recent events and replies to private support requests. Drafts have immutable terms. Cancel an empty campaign with a public reason or pause new entries. Deadlines remain binding. Public proofs are published only for completed draws. Use Download receipt to store an offline copy of your receipt and commitment. After close, use Compare a saved receipt and Verify result to check it in your browser. See [API](docs/API.md) and [release plan](docs/PRODUCT_PLAN.md).

The admin checklist reports missing launch settings and delivery incidents. Review [delivery monitoring](docs/FULFILLMENT.md#delivery-monitoring) before configuring prize email. The [isolated PostgreSQL recovery rehearsal](docs/FULFILLMENT.md#isolated-recovery-rehearsal) checks 100 participants, the original result and winner access after restoration.

The [hourly maintenance workflow](.github/workflows/maintenance.yml) processes the free preview independently from the commercial scheduler. See [notification setup and recovery](docs/FULFILLMENT.md#optional-notifications) for sender verification, preferences and the hosted recovery checklist.

## License

MIT License

Copyright (c) 2025 RafalW3bCraft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
