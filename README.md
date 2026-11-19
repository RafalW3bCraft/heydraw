# DrawAI

DrawAI is a product-draw dashboard built with Next.js. Browse the catalog, join
an open draw for free, follow its capacity, and see the winner once every spot
is filled.

> **Demo only:** DrawAI currently uses sample activity and unverified display
> names. Entries are free; there are no bids, payments, or purchase
> requirements. Do not use this MVP to award real prizes.

## Get started

Requires Node.js 22.13 or newer (`node:sqlite` is used by the API).

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). On first API request,
DrawAI creates `data/drawai.sqlite` and seeds a sample catalog. The SQLite file
is local and ignored by Git. Set `DRAW_DATABASE_PATH` to use another file.

```sh
npm run build
npm start
```

## How a draw works

1. A participant submits a display name to an open draw.
2. The API accepts one entry per case-insensitive display name, up to that
   draw's configured capacity.
3. The entry that fills the final spot closes the draw. The backend selects
   one participant uniformly at random using `node:crypto` and stores the
   winner in the same SQLite transaction.
4. Closed draws reject further entries; the winner remains visible in the
   dashboard.

Every draw is free to enter. Entry count does not increase a participant's
odds. Display names are not authenticated identities, and browser storage only
remembers entries in the current browser.

## API and implementation notes

- `GET /api/draws` lists draw details, current entry counts, status, and winner.
- `POST /api/draws/:id/entries` accepts `{ "displayName": "Alex Morgan" }`.
  It returns the updated draw or a JSON error with HTTP `400`, `404`, or `409`.
- Draw data and entries are stored in SQLite. An immediate transaction and
  unique `(draw_id, participant_key)` constraint enforce capacity and
  participant uniqueness.
- First-run sample draws, entries, and the completed winner are synthetic and
  are included to demonstrate the dashboard.

See [docs/PRODUCT_PLAN.md](./docs/PRODUCT_PLAN.md) for product rules and
acceptance checks, and [docs/API.md](./docs/API.md) for the schema, endpoint
contracts, and deployment limitations.

## Production checklist

Before any real prize distribution, replace display names with authenticated
accounts, review applicable sweepstakes/lottery and privacy requirements,
publish eligibility and official rules, add an auditable selection process,
abuse protections and verified fulfillment. Production hosting must use a
durable SQLite volume; horizontally scaled deployments must migrate to a
shared transactional database.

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
