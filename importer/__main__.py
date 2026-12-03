"""Comandi per importare e ispezionare i cataloghi."""
import argparse
import json
import sqlite3
import sys
from contextlib import closing
from datetime import date
from pathlib import Path
from xml.etree.ElementTree import ParseError

from . import catalog


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name, help_text in (
        ("import", "Acquisisce XML e CSV di una data"),
        ("diff", "Elenca entrate, uscite e modifiche rispetto al giorno importato precedente"),
        ("status", "Mostra le edizioni correnti e lo stato delle offerte"),
        ("exclusions", "Elenca le offerte correnti escluse e i motivi"),
    ):
        cmd = commands.add_parser(name, help=help_text)
        cmd.add_argument("--db", type=Path, default=Path("data/catalogo.sqlite3"))
        if name in ("import", "diff"):
            cmd.add_argument("--date", type=date.fromisoformat, required=True, metavar="YYYY-MM-DD")
        if name != "status":
            cmd.add_argument("--fuel", choices=("E", "G"), required=name != "import")
        if name == "import":
            cmd.add_argument("--source-dir", type=Path, help="Directory dei file ufficiali già scaricati")
    args = parser.parse_args()
    errors = (OSError, sqlite3.Error, ValueError, ParseError)
    failed = False
    try:
        with closing(catalog.open_catalog(args.db, initialize=args.command == "import")) as db:
            if args.command == "import":
                result = []
                for fuel in (args.fuel,) if args.fuel else ("E", "G"):
                    try:
                        result.append(catalog.import_day(db, args.date, fuel, args.source_dir))
                    except errors as exc:
                        failed = True
                        result.append({"fuel": fuel, "day": args.date.isoformat(),
                                       "outcome": "failed", "error": str(exc)})
            elif args.command == "status":
                result = catalog.status(db)
            elif args.command == "diff":
                result = catalog.diff(db, args.date, args.fuel)
            else:
                result = catalog.exclusions(db, args.fuel)
    except errors as exc:
        print(str(exc), file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
