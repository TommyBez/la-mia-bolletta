"""Decode the official market XML into revision-scoped, relational offer records."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
import hashlib
import json
import re
import sqlite3
from xml.etree import ElementTree as ET

NS = "{http://www.acquirenteunico.it/schemas/SII_AU/OffertaRetail/01}"

# A table per repeating section, referencing its own parent row. "@" denotes
# a repeating scalar. Monetary and identifier columns keep their exact text.
MODEL = {
    'IdentificativiOfferta': ('identita', 'PIVA_UTENTE COD_OFFERTA'),
    'DettaglioOfferta': ('dettaglio', 'TIPO_MERCATO OFFERTA_SINGOLA TIPO_CLIENTE DOMESTICO_RESIDENTE TIPO_OFFERTA NOME_OFFERTA DESCRIZIONE DURATA GARANZIE OFFERTA_ONNICOMPRENSIVA CONSUMO_CANONE'),
    'DettaglioOfferta/TIPOLOGIA_ATT_CONTR': ('operazione', '@'),
    'DettaglioOfferta/Contatti': ('contatti', 'TELEFONO URL_OFFERTA URL_SITO_VENDITORE'),
    'DettaglioOfferta/ModalitaAttivazione': ('attivazione', 'DESCRIZIONE'),
    'DettaglioOfferta/ModalitaAttivazione/MODALITA': ('canale', '@'),
    'ValiditaOfferta': ('adesione', 'DATA_INIZIO DATA_FINE'),
    'ZoneOfferta': ('copertura', ''),
    'ZoneOfferta/REGIONE': ('regione', '@'),
    'ZoneOfferta/PROVINCIA': ('provincia', '@'),
    'ZoneOfferta/COMUNE': ('comune', '@'),
    'MetodoPagamento': ('pagamento', 'MODALITA_PAGAMENTO DESCRIZIONE'),
    'OffertaDual': ('abbinamento', ''),
    'OffertaDual/OFFERTE_CONGIUNTE_EE': ('riferimento_luce', '@'),
    'OffertaDual/OFFERTE_CONGIUNTE_GAS': ('riferimento_gas', '@'),
    'CaratteristicheOfferta': ('limiti_adesione', 'CONSUMO_MIN CONSUMO_MAX POTENZA_MIN POTENZA_MAX'),
    'CondizioniContrattuali': ('clausola', 'TIPOLOGIA_CONDIZIONE LIMITANTE ALTRO DESCRIZIONE'),
    'ProdottiServiziAggiuntivi': ('prodotto', 'NOME DETTAGLIO MACROAREA DETTAGLI_MACROAREA'),
    'RiferimentiPrezzoEnergia': ('indice', 'IDX_PREZZO_ENERGIA COEFFICIENTE ALTRO FASCIA_PREZZO'),
    'TipoPrezzo': ('fasce', 'TIPOLOGIA_FASCE'),
    'FasceOrarieSettimanale': ('calendario_fasce', 'F_LUNEDI F_MARTEDI F_MERCOLEDI F_GIOVEDI F_VENERDI F_SABATO F_DOMENICA F_FESTIVITA'),
    'ComponentiRegolate': ('regolate', ''),
    'ComponentiRegolate/CODICE': ('codice_regolato', '@'),
    'Dispacciamento': ('dispacciamento', 'TIPO_DISPACCIAMENTO NOME DESCRIZIONE VALORE_DISP'),
    'ComponenteImpresa': ('componente', 'NOME DESCRIZIONE MACROAREA TIPOLOGIA'),
    'ComponenteImpresa/IntervalloPrezzi': ('prezzo_componente', 'FASCIA_COMPONENTE CONSUMO_DA CONSUMO_A UNITA_MISURA PREZZO TIPO_PREZZO'),
    'ComponenteImpresa/IntervalloPrezzi/PeriodoValidita': ('periodo_prezzo', 'DURATA VALIDO_FINO'),
    'Sconto': ('sconto', 'NOME DESCRIZIONE VALIDITA IVA_SCONTO'),
    'Sconto/CODICE_COMPONENTE_FASCIA': ('bersaglio_sconto', '@'),
    'Sconto/Condizione': ('condizione_sconto', 'CONDIZIONE_APPLICAZIONE DESCRIZIONE_CONDIZIONE'),
    'Sconto/PrezziSconto': ('prezzo_sconto', 'TIPOLOGIA VALIDO_DA VALIDO_FINO UNITA_MISURA PREZZO'),
    'Sconto/PeriodoValidita': ('periodo_sconto', 'DURATA VALIDO_FINO'),
    'Sconto/PeriodoValidita/MESE_VALIDITA': ('mese_sconto', '@'),
    'ComponenteImpresa/IntervalloPrezzi/PeriodoValidita/MESE_VALIDITA': ('mese_prezzo', '@'),
}

CHILDREN = defaultdict(dict)
FIELDS = {}
INSERT = {}
for path, (table, field_list) in MODEL.items():
    parent, _, name = path.rpartition('/')
    CHILDREN[parent][name] = path
    fields = ['valore'] if field_list == '@' else field_list.split()
    FIELDS[path] = fields
    columns = ['padre', 'posizione', *fields]
    INSERT[path] = f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({', '.join('?' for _ in columns)})"


@dataclass
class Offer:
    vat: str
    code: str
    name: str
    price_type: str
    fingerprint: str
    element: ET.Element
    reasons: list[str]


def setup_offer_tables(db: sqlite3.Connection) -> None:
    for path, (table, _) in MODEL.items():
        parent = path.rpartition('/')[0]
        parent_table = MODEL[parent][0] if parent else 'revision'
        fields = ''.join(f', {field} TEXT' for field in FIELDS[path])
        db.execute(f"""CREATE TABLE IF NOT EXISTS {table} (
            id INTEGER PRIMARY KEY,
            padre INTEGER NOT NULL REFERENCES {parent_table}(id),
            posizione INTEGER NOT NULL {fields},
            UNIQUE(padre, posizione))""")
    db.execute("""CREATE TABLE IF NOT EXISTS xml_esteso (
        revision_id INTEGER NOT NULL REFERENCES revision(id),
        percorso TEXT NOT NULL, xml TEXT NOT NULL,
        PRIMARY KEY(revision_id, percorso))""")


def _signature(node):
    # Formatting between elements and the ordering of unrelated field names
    # are immaterial. Preserve every repeated occurrence and its order.
    content = node.text or ''
    if len(node) and not content.strip():
        content = ''
    return (node.tag, sorted(node.attrib.items()), content,
            [(_signature(c), c.tail if (c.tail or '').strip() else '')
             for c in sorted(node, key=lambda x: x.tag)])


def _value(node, path):
    return (node.findtext(path) or '').strip()


def _identity_value(node, path):
    fields = node.findall(path)
    if len(fields) != 1 or len(fields[0]) or not (fields[0].text or '').strip():
        raise ValueError(f'Campo di identità o perimetro mancante o ambiguo: {path}')
    return fields[0].text.strip()


def _ambiguous_fields(node, path, location):
    """Keep ambiguous scalars for review instead of pricing from their first value."""
    seen = Counter()
    fields = FIELDS.get(path, ())
    for child in node:
        seen[child.tag] += 1
        subpath = CHILDREN[path].get(child.tag)
        if subpath:
            yield from _ambiguous_fields(child, subpath, f'{location}/{child.tag}[{seen[child.tag]}]')
        elif child.tag in fields and (seen[child.tag] == 2 or len(child)):
            yield f'{location}/{child.tag}: campo scalare ambiguo'


def parse_offers(data: bytes, fuel: str) -> tuple[list[Offer], int]:
    if fuel not in ('E', 'G'):
        raise ValueError(f'Fornitura sconosciuta: {fuel}')
    try:
        root = ET.fromstring(data)
    except ET.ParseError as exc:
        raise ValueError(f'XML delle offerte illeggibile: {exc}') from exc
    if root.tag != NS + 'ListaOfferteMercatoLibero':
        raise ValueError('Radice o namespace XML del mercato libero non riconosciuti')
    # Strip the official namespace only. Foreign extensions are never mistaken
    # for official fields, and are preserved with their qualified name.
    records = []
    for element in root:
        if element.tag != NS + 'offerta':
            raise ValueError(f'Sezione inattesa nella lista delle offerte: {element.tag}')
        for node in element.iter():
            if node.tag.startswith(NS):
                node.tag = node.tag[len(NS):]
            elif not node.tag.startswith('{'):
                raise ValueError(f'Campo fuori dal namespace del catalogo: {node.tag}')
        if len(element.findall('DettaglioOfferta')) != 1:
            raise ValueError('Sezione DettaglioOfferta mancante o ripetuta')
        market = _identity_value(element, 'DettaglioOfferta/TIPO_MERCATO')
        if market != {'E': '01', 'G': '02'}[fuel]:
            raise ValueError(f'File {fuel} con offerta di un altro mercato: {market}')
        customer = _identity_value(element, 'DettaglioOfferta/TIPO_CLIENTE')
        if customer not in ({'01', '02'} if fuel == 'E' else {'01', '02', '03'}):
            raise ValueError(f'Perimetro cliente sconosciuto: {customer}')
        if customer != '01':
            continue
        if len(element.findall('IdentificativiOfferta')) != 1:
            raise ValueError('Sezione IdentificativiOfferta mancante o ripetuta')
        vat = _identity_value(element, 'IdentificativiOfferta/PIVA_UTENTE')
        if not re.fullmatch(r'[0-9]{11}', vat):
            raise ValueError(f'IdentificativiOfferta/PIVA_UTENTE illeggibile: {vat!r}')
        code = _identity_value(element, 'IdentificativiOfferta/COD_OFFERTA')
        name = _value(element, 'DettaglioOfferta/NOME_OFFERTA')
        price_type = _value(element, 'DettaglioOfferta/TIPO_OFFERTA')
        canonical = json.dumps(_signature(element), ensure_ascii=False, separators=(',', ':'))
        fingerprint = hashlib.sha256(canonical.encode()).hexdigest()
        reasons = _offer_reasons(element, price_type, name, fuel)
        records.append(Offer(vat, code, name, price_type, fingerprint, element, reasons))
    if not records:
        raise ValueError('Nessuna offerta domestica nel catalogo')
    return records, len(root)


def _decimal(value):
    # XML decimal (no scientific notation, infinity or NaN).
    if value is not None and re.fullmatch(r'[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)', value.strip()):
        return Decimal(value.strip())
    return None


def _check_price_rows(owner, tag, lower, upper, path, fuel, reasons):
    rows = owner.findall(tag)
    if not rows:
        reasons.append(f'{path}/{tag} mancante')
    intervals = defaultdict(list)
    for position, row in enumerate(rows, 1):
        location = f'{path}/{tag}[{position}]'
        price = _decimal(row.findtext('PREZZO'))
        unit = _value(row, 'UNITA_MISURA')
        if price is None:
            reasons.append(f'{location}/PREZZO mancante o non decimale: {row.findtext("PREZZO")!r}')
        units = {'01', '02', '03', '05'} if fuel == 'E' else {'01', '04', '05'}
        if tag == 'PrezziSconto':
            units.add('06')
        if unit not in units:
            reasons.append(f'{location}/UNITA_MISURA assente o incompatibile: {unit!r}')
        lower_text, upper_text = row.findtext(lower), row.findtext(upper)
        if lower_text is None and upper_text is None:
            # SII's ordinary price fills gaps left by explicit periods/tiers.
            continue
        start = Decimal(0) if lower_text is None else _decimal(lower_text)
        end = Decimal('Infinity') if upper_text is None else _decimal(upper_text)
        if start is None or end is None or start < 0 or start > end:
            reasons.append(f'{location}: scaglione non valido {lower_text!r}–{upper_text!r}')
            continue
        if price is None:
            continue
        periods = tuple(json.dumps(_signature(p), ensure_ascii=False) for p in row.findall('PeriodoValidita'))
        group = (_value(row, 'FASCIA_COMPONENTE'), periods, _value(row, 'TIPO_PREZZO'),
                 _value(row, 'TIPOLOGIA'), unit)
        for previous, prev_start, prev_end, prev_price in intervals[group]:
            # SII gives consecutive integer bands such as 0–100 and 101–200.
            if max(start, prev_start) <= min(end, prev_end) and price != prev_price:
                reasons.append(
                    f'{path}/{tag}[{previous}] e [{position}]: scaglioni {prev_start}–{prev_end} '
                    f'e {start}–{end} con prezzi incompatibili {prev_price} e {price}')
        intervals[group].append((position, start, end, price))


def _offer_reasons(element, price_type, name, fuel):
    reasons = list(_ambiguous_fields(element, '', 'offerta'))
    if not name:
        reasons.append('DettaglioOfferta/NOME_OFFERTA mancante')
    if price_type not in {'01', '02', '03', '04'}:
        reasons.append(f'DettaglioOfferta/TIPO_OFFERTA sconosciuto: {price_type!r}')
    if _value(element, 'DettaglioOfferta/OFFERTA_SINGOLA') not in ('SI', 'NO'):
        reasons.append('DettaglioOfferta/OFFERTA_SINGOLA assente o non valido')
    if not element.findall('DettaglioOfferta/TIPOLOGIA_ATT_CONTR'):
        reasons.append('DettaglioOfferta/TIPOLOGIA_ATT_CONTR mancante')
    elif any((n.text or '').strip() not in {'01', '02', '03', '04', '99'}
             for n in element.findall('DettaglioOfferta/TIPOLOGIA_ATT_CONTR')):
        reasons.append('DettaglioOfferta/TIPOLOGIA_ATT_CONTR sconosciuta')
    dates = []
    for field in ('DATA_INIZIO', 'DATA_FINE'):
        raw = _value(element, f'ValiditaOfferta/{field}')
        try:
            dates.append(datetime.strptime(raw, '%d/%m/%Y_%H:%M:%S'))
        except ValueError:
            reasons.append(f'ValiditaOfferta/{field} assente o non valida: {raw!r}')
    if len(dates) == 2 and dates[0] > dates[1]:
        reasons.append('ValiditaOfferta: DATA_INIZIO successiva a DATA_FINE')
    indices = set()
    for i, index in enumerate(element.findall('RiferimentiPrezzoEnergia'), 1):
        kind = _value(index, 'IDX_PREZZO_ENERGIA')
        indices.add(kind)
        if not kind:
            reasons.append(f'RiferimentiPrezzoEnergia[{i}]/IDX_PREZZO_ENERGIA mancante')
        if price_type == '01' and kind:
            reasons.append(f'TIPO_OFFERTA=01 (fissa) con RiferimentiPrezzoEnergia[{i}]/IDX_PREZZO_ENERGIA={kind}')
        if index.find('COEFFICIENTE') is not None and _decimal(index.findtext('COEFFICIENTE')) is None:
            reasons.append(f'RiferimentiPrezzoEnergia[{i}]/COEFFICIENTE non decimale')
    for i, limits in enumerate(element.findall('CaratteristicheOfferta'), 1):
        for field in ('CONSUMO', 'POTENZA'):
            low, high = limits.findtext(field + '_MIN'), limits.findtext(field + '_MAX')
            bounds = [_decimal(v) for v in (low, high) if v is not None]
            if any(v is None or v < 0 for v in bounds) or (len(bounds) == 2 and bounds[0] > bounds[1]):
                reasons.append(f'CaratteristicheOfferta[{i}]/{field}: limiti non validi {low!r}–{high!r}')
    for i, fee in enumerate(element.findall('Dispacciamento'), 1):
        raw = fee.findtext('VALORE_DISP')
        if (raw is not None or _value(fee, 'TIPO_DISPACCIAMENTO') == '99') and _decimal(raw) is None:
            reasons.append(f'Dispacciamento[{i}]/VALORE_DISP assente o non decimale')
    components = element.findall('ComponenteImpresa')
    if not components:
        reasons.append('ComponenteImpresa mancante')
    for i, component in enumerate(components, 1):
        _check_price_rows(component, 'IntervalloPrezzi', 'CONSUMO_DA', 'CONSUMO_A',
                          f'ComponenteImpresa[{i}]', fuel, reasons)
    has_tutela_discount = False
    for i, discount in enumerate(element.findall('Sconto'), 1):
        _check_price_rows(discount, 'PrezziSconto', 'VALIDO_DA', 'VALIDO_FINO',
                          f'Sconto[{i}]', fuel, reasons)
        for c in discount.findall('Condizione'):
            if _value(c, 'CONDIZIONE_APPLICAZIONE') == '99' and not _value(c, 'DESCRIZIONE_CONDIZIONE'):
                reasons.append(f'Sconto[{i}]/Condizione: codice 99 senza descrizione')
        if not _value(discount, 'Condizione/CONDIZIONE_APPLICAZIONE'):
            reasons.append(f'Sconto[{i}]/Condizione mancante')
        for price in discount.findall('PrezziSconto'):
            if _value(price, 'TIPOLOGIA') == '04':
                has_tutela_discount = True
                condition = _value(discount, 'Condizione/CONDIZIONE_APPLICAZIONE')
                if condition != '00':
                    reasons.append(f'Sconto[{i}] tutela (04) con condizione {condition!r}, atteso 00')
                if (_value(price, 'UNITA_MISURA') not in {'06', '03' if fuel == 'E' else '04'}
                        or discount.find('PeriodoValidita') is not None):
                    reasons.append(f'Sconto[{i}] tutela (04) con unità o periodo incompatibile')
    if price_type == '02' and not indices and not has_tutela_discount:
        reasons.append('Offerta variabile senza indice né sconto tutela')
    if '06' in indices and has_tutela_discount:
        for i, component in enumerate(components, 1):
            if _value(component, 'MACROAREA') != '04' or _value(component, 'TIPOLOGIA') != '01':
                continue
            for price in component.findall('IntervalloPrezzi'):
                amount = _decimal(price.findtext('PREZZO'))
                if _value(price, 'UNITA_MISURA') == '04' and amount is not None and amount > 0:
                    reasons.append(f'ComponenteImpresa[{i}]: spread {amount} €/Smc omesso dalla formula sconto tutela Cmem')
                    break
    return reasons


def save_offer(db: sqlite3.Connection, revision_id: int, offer: Offer) -> None:
    """Insert a new revision's sections inside the caller's transaction."""
    def insert_children(node, path, parent, location):
        fields = set(FIELDS.get(path, []))
        seen = Counter()
        for child in node:
            key = child.tag
            seen[key] += 1
            child_location = f'{location}/{key}[{seen[key]}]'
            child_path = CHILDREN[path].get(key)
            if child_path:
                if MODEL[child_path][1] == '@':
                    values = [child.text or '']
                else:
                    values = [child.findtext(f) for f in FIELDS[child_path]]
                row = db.execute(INSERT[child_path], (parent, seen[key], *values))
                insert_children(child, child_path, row.lastrowid, child_location)
            elif key not in fields or seen[key] > 1 or child.attrib or len(child):
                db.execute('INSERT INTO xml_esteso VALUES (?, ?, ?)',
                           (revision_id, child_location, ET.tostring(child, encoding='unicode')))
        # Preserve unexpected attributes or mixed content on a known section.
        is_scalar = path in MODEL and MODEL[path][1] == '@'
        if node.attrib or (not is_scalar and (node.text or '').strip()) or any((c.tail or '').strip() for c in node):
            db.execute('INSERT INTO xml_esteso VALUES (?, ?, ?)',
                       (revision_id, location, ET.tostring(node, encoding='unicode')))
    insert_children(offer.element, '', revision_id, 'offerta')
