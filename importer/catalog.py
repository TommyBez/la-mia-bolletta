"""Edizioni atomiche per fornitura, revisioni e motivi di esclusione."""
import hashlib
import sqlite3
import zlib
from collections import defaultdict
from pathlib import Path

from .offers import parse_offers, save_offer, setup_offer_tables
from .sources import fetch_sources, parse_parameters


def open_catalog(path, *, initialize):
    if initialize:
        path.parent.mkdir(parents=True, exist_ok=True)
    elif not path.is_file():
        raise FileNotFoundError(f"Catalogo inesistente: {path}")
    db = sqlite3.connect(path, timeout=90)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    if initialize:
        db.executescript(Path(__file__).with_name("schema.sql").read_text())
        setup_offer_tables(db)
        db.commit()
    return db


def _archive(db, source, digest):
    if not db.execute("SELECT 1 FROM source_blob WHERE sha=?", (digest,)).fetchone():
        db.execute("INSERT INTO source_blob VALUES (?, ?, ?)",
                   (digest, len(source.data), zlib.compress(source.data, level=1)))


def _revision(db, offer_id, record):
    saved = db.execute("SELECT id FROM revision WHERE offer_id=? AND fingerprint=?",
                       (offer_id, record.fingerprint)).fetchone()
    if saved:
        return saved[0]
    revision_id = db.execute("""
        INSERT INTO revision(offer_id,fingerprint,name,price_type) VALUES (?,?,?,?)
    """, (offer_id, record.fingerprint, record.name, record.price_type)).lastrowid
    save_offer(db, revision_id, record)
    return revision_id


def _store_offers(db, edition_id, fuel, records, update_exclusions):
    groups = defaultdict(list)
    for record in records:
        groups[record.vat, record.code].append(record)
    for (vat, code), group in groups.items():
        identity = (fuel, vat, code)
        db.execute("INSERT INTO offer(fuel,vat,code) VALUES (?,?,?) ON CONFLICT DO NOTHING", identity)
        offer_id = db.execute("SELECT id FROM offer WHERE fuel=? AND vat=? AND code=?", identity).fetchone()[0]
        variants = {r.fingerprint: r for r in group}
        for record in variants.values():
            revision_id = _revision(db, offer_id, record)
            db.execute("INSERT INTO presence VALUES (?,?,?)", (edition_id, offer_id, revision_id))
            reasons = list(record.reasons)
            if len(variants) > 1:
                reasons.append("Versioni discordanti della stessa offerta nella stessa edizione")
            for reason in reasons:
                db.execute("INSERT OR IGNORE INTO finding VALUES (?,?,?,?)",
                           (edition_id, offer_id, revision_id, reason))
                if update_exclusions:
                    db.execute("""
                        INSERT INTO exclusion(offer_id,reason,edition_id,revision_id)
                        VALUES (?,?,?,?) ON CONFLICT(offer_id,reason) DO NOTHING
                    """, (offer_id, reason, edition_id, revision_id))


def import_day(db, day, fuel, source_dir):
    day_key = day.isoformat()
    try:
        xml, csv = fetch_sources(day, fuel, source_dir)
        xml_sha = hashlib.sha256(xml.data).hexdigest()
        csv_sha = hashlib.sha256(csv.data).hexdigest()
        with db:
            db.execute("BEGIN IMMEDIATE")
            saved = db.execute("""
                SELECT id FROM edition WHERE fuel=? AND day=? AND xml_sha=? AND csv_sha=?
            """, (fuel, day_key, xml_sha, csv_sha)).fetchone()
            if saved:
                edition_id = saved[0]
                outcome = "unchanged"
            else:
                records, total = parse_offers(xml.data, fuel)
                parameters = parse_parameters(csv.data, fuel)
                if not records or not parameters:
                    raise ValueError("Edizione priva di offerte domestiche o parametri")
                current = db.execute("SELECT day FROM current_editions WHERE fuel=?", (fuel,)).fetchone()
                _archive(db, xml, xml_sha)
                _archive(db, csv, csv_sha)
                edition_id = db.execute("""
                    INSERT INTO edition(fuel,day,xml_sha,csv_sha,xml_url,csv_url,total_records,domestic_records)
                    VALUES (?,?,?,?,?,?,?,?)
                """, (fuel, day_key, xml_sha, csv_sha, xml.url, csv.url, total, len(records))).lastrowid
                db.executemany("INSERT INTO parameter VALUES (?,?,?,?)",
                               ((edition_id, *p) for p in parameters))
                _store_offers(db, edition_id, fuel, records, not current or day_key >= current[0])
                outcome = "imported"
            db.execute("INSERT INTO import_attempt(day,fuel,outcome,edition_id) VALUES (?,?,?,?)",
                       (day_key, fuel, outcome, edition_id))
    except Exception as error:
        # La transazione precedente è stata annullata. Il tentativo fallito
        # rimane consultabile anche se l'altra fornitura procede.
        with db:
            db.execute("INSERT INTO import_attempt(day,fuel,outcome,detail) VALUES (?,?,'failed',?)",
                       (day_key, fuel, str(error)))
        raise
    return {"fuel": fuel, "day": day_key, "edition_id": edition_id, "outcome": outcome}


def status(db):
    rows = db.execute("""
        SELECT e.fuel, e.day, e.id AS edition_id, e.total_records, e.domestic_records,
               count(c.offer_id) AS offers, sum(c.state='excluded') AS excluded,
               sum(c.state='pending') AS pending
        FROM current_editions e JOIN current_offers c ON c.edition_id=e.id
        GROUP BY e.id ORDER BY e.fuel
    """)
    return [dict(row) for row in rows]


def _members(db, edition_id):
    members = defaultdict(set)
    for row in db.execute("""
        SELECT o.vat,o.code,p.revision_id FROM presence p JOIN offer o ON o.id=p.offer_id
        WHERE p.edition_id=?
    """, (edition_id,)):
        members[row["vat"], row["code"]].add(row["revision_id"])
    return members


def diff(db, day, fuel):
    today = db.execute("SELECT id FROM edition WHERE fuel=? AND day=? ORDER BY id DESC LIMIT 1",
                       (fuel, day.isoformat())).fetchone()
    if not today:
        raise ValueError(f"Nessuna edizione {fuel} per il {day.isoformat()}")
    previous = db.execute("""
        SELECT id,day FROM edition WHERE fuel=? AND day<? ORDER BY day DESC,id DESC LIMIT 1
    """, (fuel, day.isoformat())).fetchone()
    before = _members(db, previous["id"]) if previous else {}
    after = _members(db, today["id"])
    changes = {
        "added": after.keys() - before.keys(),
        "removed": before.keys() - after.keys(),
        "changed": {k for k in after.keys() & before.keys() if after[k] != before[k]},
    }
    result = {
        "fuel": fuel,
        "day": day.isoformat(),
        "previous_day": previous["day"] if previous else None,
        "counts": {group: len(keys) for group, keys in changes.items()},
    }
    for group, keys in changes.items():
        result[group] = [{"vat": vat, "code": code} for vat, code in sorted(keys)]
    return result


def exclusions(db, fuel):
    rows = db.execute("""
        SELECT c.fuel,c.vat,c.code,c.day,x.reason,e.day AS observed_day,x.revision_id
        FROM current_offers c JOIN exclusion x ON x.offer_id=c.offer_id
        JOIN edition e ON e.id=x.edition_id WHERE c.fuel=? ORDER BY c.vat,c.code,x.reason
    """, (fuel,))
    return [dict(row) for row in rows]
