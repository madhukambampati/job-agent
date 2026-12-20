-- Apply to a dedicated, empty Toolkit D1 database. Do not bind it to preview builds.
CREATE TABLE IF NOT EXISTS audience (id INTEGER PRIMARY KEY CHECK(id=1), n INTEGER NOT NULL CHECK(n>=0));
INSERT OR IGNORE INTO audience(id,n) VALUES(1,0);
CREATE TABLE IF NOT EXISTS presence (slot INTEGER PRIMARY KEY, seen INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS seen_at ON presence(seen);
CREATE TRIGGER IF NOT EXISTS on_arrival AFTER INSERT ON presence
BEGIN
  UPDATE audience SET n=n+1 WHERE id=1;
END;
CREATE TRIGGER IF NOT EXISTS on_expiry AFTER DELETE ON presence
BEGIN
  UPDATE audience SET n=n-1 WHERE id=1;
END;
