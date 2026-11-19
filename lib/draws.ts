import { randomInt } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Draw } from './draw-types';

export class DrawError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'DrawError';
  }
}

type DrawRow = {
  id: string;
  product: string;
  subtitle: string;
  category: Draw['category'];
  value: number;
  image: string;
  capacity: number;
  status: Draw['status'];
  winner: string | null;
  entries: number;
};

const databasePath = process.env.DRAW_DATABASE_PATH || join(process.cwd(), 'data', 'drawai.sqlite');
mkdirSync(dirname(databasePath), { recursive: true });
const database = new DatabaseSync(databasePath);

database.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS draws (
    id TEXT PRIMARY KEY,
    product TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    category TEXT NOT NULL,
    value INTEGER NOT NULL,
    image TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    status TEXT NOT NULL CHECK (status IN ('open', 'completed')),
    winner_entry_id INTEGER
  );

  CREATE TABLE IF NOT EXISTS entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    draw_id TEXT NOT NULL REFERENCES draws(id),
    participant_key TEXT NOT NULL,
    display_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (draw_id, participant_key)
  );
`);

type SeedDraw = Omit<Draw, 'entries' | 'winner'> & {
  entries: number;
  winner?: string;
};

const seedDraws: SeedDraw[] = [
  {
    id: 'iphone-16-pro',
    product: 'iPhone 16 Pro',
    subtitle: 'Titanium. So much more.',
    category: 'Tech',
    value: 999,
    image:
      'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=1200&q=85',
    capacity: 120,
    entries: 86,
    status: 'open',
  },
  {
    id: 'sony-wh1000xm5',
    product: 'Sony WH-1000XM5',
    subtitle: 'Silence the noise. Feel everything.',
    category: 'Tech',
    value: 399,
    image:
      'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=1200&q=85',
    capacity: 200,
    entries: 154,
    status: 'open',
  },
  {
    id: 'dyson-airwrap',
    product: 'Dyson Airwrap',
    subtitle: 'A better hair day starts here.',
    category: 'Lifestyle',
    value: 599,
    image:
      'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=85',
    capacity: 80,
    entries: 48,
    status: 'open',
  },
  {
    id: 'breville-barista',
    product: 'Breville Barista Express',
    subtitle: 'Your favorite café, at home.',
    category: 'Home',
    value: 699,
    image:
      'https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=1200&q=85',
    capacity: 60,
    entries: 20,
    status: 'open',
  },
  {
    id: 'instax-mini-evo',
    product: 'Fujifilm Instax Mini Evo',
    subtitle: 'Little moments, made forever.',
    category: 'Lifestyle',
    value: 199,
    image:
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=85',
    capacity: 50,
    entries: 50,
    status: 'completed',
    winner: 'Sample member 050',
  },
];

function seedDatabase() {
  database.exec('BEGIN IMMEDIATE');
  try {
    const existing = database.prepare('SELECT COUNT(*) AS count FROM draws').get() as {
      count: number;
    };
    if (existing.count > 0) {
      database.exec('COMMIT');
      return;
    }

    const insertDraw = database.prepare(`
      INSERT INTO draws
        (id, product, subtitle, category, value, image, capacity, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertEntry = database.prepare(`
      INSERT INTO entries (draw_id, participant_key, display_name)
      VALUES (?, ?, ?)
    `);

    for (const draw of seedDraws) {
      insertDraw.run(
        draw.id,
        draw.product,
        draw.subtitle,
        draw.category,
        draw.value,
        draw.image,
        draw.capacity,
        draw.status,
      );

      for (let index = 0; index < draw.entries; index += 1) {
        insertEntry.run(
          draw.id,
          `sample-${draw.id}-${index + 1}`,
          draw.winner && index === draw.entries - 1
            ? draw.winner
            : `Sample member ${String(index + 1).padStart(3, '0')}`,
        );
      }

      if (draw.winner) {
        const winnerEntry = database
          .prepare('SELECT id FROM entries WHERE draw_id = ? AND display_name = ?')
          .get(draw.id, draw.winner) as { id: number };
        database
          .prepare('UPDATE draws SET winner_entry_id = ? WHERE id = ?')
          .run(winnerEntry.id, draw.id);
      }
    }

    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

seedDatabase();

const drawSelect = `
  SELECT d.id, d.product, d.subtitle, d.category, d.value, d.image,
         d.capacity, d.status, e.display_name AS winner,
         COUNT(all_entries.id) AS entries
  FROM draws d
  LEFT JOIN entries all_entries ON all_entries.draw_id = d.id
  LEFT JOIN entries e ON e.id = d.winner_entry_id
`;

function toDraw(row: DrawRow): Draw {
  return {
    id: row.id,
    product: row.product,
    subtitle: row.subtitle,
    category: row.category,
    value: row.value,
    image: row.image,
    capacity: row.capacity,
    entries: row.entries,
    status: row.status,
    winner: row.winner,
  };
}

export function listDraws(): Draw[] {
  const rows = database
    .prepare(`${drawSelect} GROUP BY d.id ORDER BY CASE d.status WHEN 'open' THEN 0 ELSE 1 END, d.id`)
    .all() as unknown as DrawRow[];
  return rows.map(toDraw);
}

export function joinDraw(id: string, displayName: string): Draw {
  const participantKey = displayName.trim().toLocaleLowerCase('en-US');
  database.exec('BEGIN IMMEDIATE');

  try {
    const draw = database.prepare('SELECT capacity, status FROM draws WHERE id = ?').get(id) as
      | { capacity: number; status: Draw['status'] }
      | undefined;

    if (!draw) throw new DrawError('We could not find that draw.', 404);
    if (draw.status !== 'open') throw new DrawError('This draw has already closed.', 409);

    const alreadyEntered = database
      .prepare('SELECT 1 FROM entries WHERE draw_id = ? AND participant_key = ?')
      .get(id, participantKey);
    if (alreadyEntered) {
      throw new DrawError('You have already joined this draw.', 409);
    }

    const currentEntries = database
      .prepare('SELECT COUNT(*) AS count FROM entries WHERE draw_id = ?')
      .get(id) as { count: number };

    if (currentEntries.count >= draw.capacity) {
      throw new DrawError('This draw has reached capacity.', 409);
    }

    database
      .prepare('INSERT INTO entries (draw_id, participant_key, display_name) VALUES (?, ?, ?)')
      .run(id, participantKey, displayName.trim());

    if (currentEntries.count + 1 === draw.capacity) {
      const entries = database
        .prepare('SELECT id FROM entries WHERE draw_id = ? ORDER BY id')
        .all(id) as { id: number }[];
      const winner = entries[randomInt(entries.length)];
      database
        .prepare(`
          UPDATE draws
          SET status = 'completed', winner_entry_id = ?
          WHERE id = ? AND status = 'open'
        `)
        .run(winner.id, id);
    }

    const row = database.prepare(`${drawSelect} WHERE d.id = ? GROUP BY d.id`).get(id) as DrawRow;
    database.exec('COMMIT');
    return toDraw(row);
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
