"""Fonti giornaliere del mercato libero del Portale Offerte."""

import csv
import io
import re
from dataclasses import dataclass
from datetime import date
from http.client import HTTPException
from pathlib import Path
from urllib.request import Request, urlopen


BASE_URL = "https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv"
CSV_HEADER = ["nome_parametro", "valore", "descrizione"]
# Il tracciato CSV è identico per le due forniture. Questi parametri
# identificano componenti proprie di luce (ARIM, ASOS) o gas (QVD).
OTHER_FUEL_PARAMETERS = {
    "E": {"qvd_f_d", "qvd_v_d"},
    "G": {"arim_dr", "asos_dr"},
}
DECIMAL = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")


@dataclass(frozen=True)
class Source:
    name: str
    url: str
    data: bytes


def _read(url: str, source_dir: Path | None) -> Source:
    name = url.rsplit("/", 1)[-1]
    if source_dir is not None:
        return Source(name, url, (source_dir / name).read_bytes())

    request = Request(url, headers={"User-Agent": "la-mia-bolletta/importer"})
    try:
        with urlopen(request, timeout=60) as response:
            data = response.read()
    except (OSError, HTTPException) as exc:
        raise OSError(f"Download di {url} fallito: {exc}") from exc
    return Source(name, url, data)


def fetch_sources(
    day: date, fuel: str, source_dir: Path | None = None
) -> tuple[Source, Source]:
    """Legge la coppia XML/CSV della stessa fornitura e data di afferenza."""
    if fuel not in OTHER_FUEL_PARAMETERS:
        raise ValueError(f"Fornitura sconosciuta: {fuel}")
    folder = day.strftime("%Y_%m")
    stamp = day.strftime("%Y%m%d")
    offers = f"{BASE_URL}/offerteML/{folder}/PO_Offerte_{fuel}_MLIBERO_{stamp}.xml"
    parameters = f"{BASE_URL}/parametri/{folder}/PO_Parametri_{fuel}_{stamp}.csv"
    return _read(offers, source_dir), _read(parameters, source_dir)


def parse_parameters(data: bytes, fuel: str) -> list[tuple[str, str, str]]:
    """Valida il CSV e conserva la precisione originale dei valori decimali."""
    if fuel not in OTHER_FUEL_PARAMETERS:
        raise ValueError(f"Fornitura sconosciuta: {fuel}")
    reader = csv.reader(io.StringIO(data.decode("utf-8-sig"), newline=""), strict=True)
    rows = []
    seen = set()
    try:
        if next(reader, None) != CSV_HEADER:
            raise ValueError("Intestazione del CSV parametri non riconosciuta")
        for row in reader:
            if len(row) != 3:
                raise ValueError(f"CSV parametri, riga {reader.line_num}: attese tre colonne")
            name, value, description = row
            name = name.strip()
            if not name or name in seen:
                raise ValueError(f"Nome parametro vuoto o duplicato alla riga {reader.line_num}: {name!r}")
            if name in OTHER_FUEL_PARAMETERS[fuel]:
                raise ValueError(f"Parametro {name!r} incompatibile con la fornitura {fuel}")
            if not DECIMAL.fullmatch(value.strip()):
                raise ValueError(f"Valore decimale non valido per {name}: {value!r}")
            seen.add(name)
            rows.append((name, value, description))
    except csv.Error as exc:
        raise ValueError(f"CSV parametri non valido alla riga {reader.line_num}: {exc}") from exc
    if not rows:
        raise ValueError("Il CSV parametri non contiene valori")
    return rows
