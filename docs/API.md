# DrawAI API and storage

The MVP API is implemented with Next.js route handlers and SQLite. All draw
mutations run in a synchronous SQLite transaction (`BEGIN IMMEDIATE`), so the
capacity check, entry insert, and final winner selection happen as one unit.

## `GET /api/draws`

Returns all open and completed draws, with open draws first.

```json
{
  "draws": [
    {
      "id": "iphone-16-pro",
      "product": "iPhone 16 Pro",
      "subtitle": "Titanium. So much more.",
      "category": "Tech",
      "value": 999,
      "image": "https://images.unsplash.com/...",
      "capacity": 120,
      "entries": 86,
      "status": "open",
      "winner": null
    }
  ]
}
```

## `POST /api/draws/:id/entries`

Joins the named participant to an open draw.

Request:

```json
{ "displayName": "Alex Morgan" }
```

Success (`200`) returns `{ "draw": Draw }` with its updated entry count and
status. If the new entry fills the final slot, the draw is completed and its
winner is included in that response.

Errors use `{ "error": "..." }`:

| Status | Meaning |
| --- | --- |
| `400` | Invalid JSON or display name missing, shorter than 2, or longer than 40 characters |
| `404` | Draw ID does not exist |
| `409` | The participant already joined, or the draw is closed/full |

`participant_key` is the trimmed, case-insensitive display name. It is not a
verified identity. The unique `(draw_id, participant_key)` database constraint
and immediate transaction prevent the same key from taking multiple spots.
Each draw's configured capacity is enforced before insertion. When the final
unique entry arrives, `node:crypto` `randomInt` selects one entry with equal
probability, and the winner and completed status are committed together.

## SQLite

- Default path: `data/drawai.sqlite` under the project working directory.
- Override with `DRAW_DATABASE_PATH` to select another SQLite file.
- `draws` stores the product snapshot, capacity, state, and
  selected winning entry.
- `entries` stores each display name and its draw; a uniqueness constraint
  enforces one entry per participant key per draw.
- First startup seeds the catalog and synthetic sample entries. Sample names
  and the already-completed sample draw are illustrative, not real participants
  or a verifiable prior selection.
- Keep the database and its SQLite WAL files private and out of version control.
  Back it up as a unit using SQLite-aware backup procedures.

The database is local MVP storage, not a production multi-region solution.
Deploy only where the SQLite file is on a durable writable volume and the Node
runtime supports `node:sqlite` (Node.js 22.13+). For horizontally scaled
production, migrate transactions and uniqueness constraints to a shared
database before opening entries.

## Safety and product limits

Entries are free and have no monetary value or purchase requirement. This MVP
has no authentication; a visitor can choose any display name. Local browser
storage only remembers which draws that browser joined. The sample catalog,
sample participation, and UI are explicitly in demo mode. Do not rely on this
system to award real prizes. Before a production launch, add authenticated
accounts, jurisdiction-specific legal review and official rules, an auditable
draw mechanism, privacy and abuse protections, and verified prize fulfillment.
