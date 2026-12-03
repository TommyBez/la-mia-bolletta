CREATE TABLE IF NOT EXISTS source_blob (
    sha TEXT PRIMARY KEY,
    byte_count INTEGER NOT NULL,
    zlib_data BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS edition (
    id INTEGER PRIMARY KEY,
    fuel TEXT NOT NULL CHECK (fuel IN ('E', 'G')),
    day TEXT NOT NULL,
    xml_sha TEXT NOT NULL REFERENCES source_blob,
    csv_sha TEXT NOT NULL REFERENCES source_blob,
    xml_url TEXT NOT NULL,
    csv_url TEXT NOT NULL,
    imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    total_records INTEGER NOT NULL,
    domestic_records INTEGER NOT NULL,
    UNIQUE (fuel, day, xml_sha, csv_sha)
);
CREATE INDEX IF NOT EXISTS edition_by_day ON edition (fuel, day DESC, id DESC);

CREATE TABLE IF NOT EXISTS parameter (
    edition_id INTEGER NOT NULL REFERENCES edition,
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    description TEXT NOT NULL,
    PRIMARY KEY (edition_id, name)
);
CREATE TABLE IF NOT EXISTS offer (
    id INTEGER PRIMARY KEY,
    fuel TEXT NOT NULL,
    vat TEXT NOT NULL,
    code TEXT NOT NULL,
    UNIQUE (fuel, vat, code)
);
CREATE TABLE IF NOT EXISTS revision (
    id INTEGER PRIMARY KEY,
    offer_id INTEGER NOT NULL REFERENCES offer,
    fingerprint TEXT NOT NULL,
    name TEXT NOT NULL,
    price_type TEXT NOT NULL,
    UNIQUE (offer_id, fingerprint),
    UNIQUE (offer_id, id)
);
CREATE TABLE IF NOT EXISTS presence (
    edition_id INTEGER NOT NULL REFERENCES edition,
    offer_id INTEGER NOT NULL,
    revision_id INTEGER NOT NULL,
    PRIMARY KEY (edition_id, offer_id, revision_id),
    FOREIGN KEY (offer_id, revision_id) REFERENCES revision (offer_id, id)
);
CREATE TABLE IF NOT EXISTS exclusion (
    offer_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    edition_id INTEGER NOT NULL,
    revision_id INTEGER NOT NULL,
    PRIMARY KEY (offer_id, reason),
    FOREIGN KEY (edition_id, offer_id, revision_id)
        REFERENCES presence (edition_id, offer_id, revision_id)
);
CREATE TABLE IF NOT EXISTS finding (
    edition_id INTEGER NOT NULL,
    offer_id INTEGER NOT NULL,
    revision_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    PRIMARY KEY (edition_id, offer_id, revision_id, reason),
    FOREIGN KEY (edition_id, offer_id, revision_id)
        REFERENCES presence (edition_id, offer_id, revision_id)
);
CREATE TABLE IF NOT EXISTS import_attempt (
    id INTEGER PRIMARY KEY,
    day TEXT NOT NULL,
    fuel TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    outcome TEXT NOT NULL,
    detail TEXT,
    edition_id INTEGER REFERENCES edition
);

CREATE VIEW IF NOT EXISTS current_editions AS
SELECT e.* FROM edition e WHERE e.id = (
    SELECT latest.id FROM edition latest WHERE latest.fuel=e.fuel
    ORDER BY latest.day DESC, latest.id DESC LIMIT 1
);

-- Una presenza documenta ciò che contiene il file. L'ammissione in classifica
-- richiederà anche il controllo delle note. Nessun record nasce ammesso.
CREATE VIEW IF NOT EXISTS current_offers AS
SELECT e.fuel, e.day, e.id AS edition_id, o.id AS offer_id, o.vat, o.code,
       CASE WHEN count(*)=1 THEN min(p.revision_id) END AS revision_id,
       CASE WHEN EXISTS (SELECT 1 FROM exclusion x WHERE x.offer_id=o.id)
            THEN 'excluded' ELSE 'pending' END AS state
FROM current_editions e JOIN presence p ON p.edition_id=e.id
JOIN offer o ON o.id=p.offer_id
GROUP BY e.id, o.id;
