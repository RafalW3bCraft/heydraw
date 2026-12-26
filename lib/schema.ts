export const schema = `
CREATE TABLE IF NOT EXISTS members(
 id TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL, nickname TEXT NOT NULL,
 pass TEXT NOT NULL, recovery TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('member','admin')),
 joined INTEGER NOT NULL, terms TEXT NOT NULL, alerts INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS sessions(
 digest TEXT PRIMARY KEY, member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 started INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_member ON sessions(member);
CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, until_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS campaigns(
 id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, theme TEXT NOT NULL,
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 2 AND 10000), ends INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('draft','open','paused','closed','cancelled')),
 secret TEXT NOT NULL, commitment TEXT NOT NULL, created INTEGER NOT NULL, closed INTEGER,
 reason TEXT, rules TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles(
 member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE, details TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products(
 campaign TEXT PRIMARY KEY REFERENCES campaigns(id), details TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS photos(
 campaign TEXT REFERENCES campaigns(id), digest TEXT NOT NULL, image TEXT NOT NULL,
 PRIMARY KEY(campaign,digest)
);
CREATE TABLE IF NOT EXISTS tickets(
 campaign TEXT NOT NULL REFERENCES campaigns(id), member TEXT NOT NULL,
 receipt TEXT UNIQUE NOT NULL, entered INTEGER NOT NULL, rules TEXT NOT NULL,
 PRIMARY KEY(campaign,member), UNIQUE(campaign,receipt)
);
CREATE TABLE IF NOT EXISTS results(
 campaign TEXT PRIMARY KEY REFERENCES campaigns(id), receipt TEXT NOT NULL, roster TEXT NOT NULL,
 position INTEGER NOT NULL, acknowledged INTEGER,
 FOREIGN KEY(campaign,receipt) REFERENCES tickets(campaign,receipt)
);
CREATE TABLE IF NOT EXISTS favorites(
 member TEXT REFERENCES members(id) ON DELETE CASCADE, campaign TEXT REFERENCES campaigns(id),
 PRIMARY KEY(member,campaign)
);
CREATE TABLE IF NOT EXISTS events(
 id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
 subject TEXT NOT NULL, at_time INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_subject_action ON events(subject,action);
CREATE TABLE IF NOT EXISTS messages(
 id TEXT PRIMARY KEY, member TEXT REFERENCES members(id) ON DELETE CASCADE,
 body TEXT NOT NULL, at_time INTEGER NOT NULL, answer TEXT
);
CREATE TABLE IF NOT EXISTS setup(id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS contacts(
 member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
 email TEXT NOT NULL, confirmed INTEGER NOT NULL DEFAULT 0, challenge TEXT, expires INTEGER, attempts INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS verified_contact ON contacts(email) WHERE confirmed=1;
CREATE TABLE IF NOT EXISTS claims(
 campaign TEXT PRIMARY KEY REFERENCES results(campaign), member TEXT NOT NULL,
 phase TEXT NOT NULL CHECK(phase IN ('invited','submitted','correction','approved','shipped','disputed','received','declined','expired','rejected','resolved')),
 deadline INTEGER NOT NULL, updated INTEGER NOT NULL, version INTEGER NOT NULL, tracking TEXT, reminded INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS claims_due ON claims(phase,deadline);
CREATE INDEX IF NOT EXISTS claims_owner ON claims(member);
CREATE TABLE IF NOT EXISTS scheduler(id INTEGER PRIMARY KEY, checked INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS decision_codes(
 campaign TEXT PRIMARY KEY REFERENCES claims(campaign), member TEXT REFERENCES members(id) ON DELETE CASCADE,
 version INTEGER NOT NULL, action TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS claim_events(
 campaign TEXT REFERENCES claims(campaign), version INTEGER NOT NULL, at_time INTEGER NOT NULL,
 phase TEXT NOT NULL, note TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(campaign,version)
);
CREATE TABLE IF NOT EXISTS notices(
 id TEXT PRIMARY KEY,member TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 campaign TEXT REFERENCES campaigns(id),message TEXT NOT NULL,at_time INTEGER NOT NULL,seen INTEGER NOT NULL DEFAULT 0,
 mail TEXT NOT NULL DEFAULT 'none', attempts INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS notices_inbox ON notices(member,at_time);
CREATE TABLE IF NOT EXISTS mail_preferences(
 member TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE, opted_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS optional_mail(
 notice TEXT PRIMARY KEY REFERENCES notices(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS mail_delivery(
 provider TEXT PRIMARY KEY,notice TEXT UNIQUE REFERENCES notices(id) ON DELETE CASCADE,
 status TEXT NOT NULL,priority INTEGER NOT NULL DEFAULT 0,updated INTEGER NOT NULL,alerted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS mail_check(
 id INTEGER PRIMARY KEY,provider TEXT,attempted INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS operator_mail(
 notice TEXT PRIMARY KEY REFERENCES notices(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS notices_due ON notices(mail,retry_at);
`;
