"""Verifica di ricerca. Uso: python3 verifica.py DIRECTORY_XML DIRECTORY_RISULTATI"""
import argparse
import csv
import hashlib
import sqlite3
from collections import Counter, defaultdict
from itertools import groupby
from pathlib import Path
from xml.etree import ElementTree as ET
from casi import verifica_accesso, verifica_fasce, verifica_sconti

# Ogni sezione ha una tabella con una FK alla specifica riga padre.
# I valori che possono ripetersi hanno una tabella anche se sono scalari.
MODEL = {
    'IdentificativiOfferta': ('identita', 'PIVA_UTENTE COD_OFFERTA'),
    'DettaglioOfferta': ('dettaglio', 'TIPO_MERCATO OFFERTA_SINGOLA TIPO_CLIENTE DOMESTICO_RESIDENTE TIPO_OFFERTA NOME_OFFERTA DESCRIZIONE DURATA GARANZIE'),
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
    'RiferimentiPrezzoEnergia': ('indice', 'IDX_PREZZO_ENERGIA COEFFICIENTE ALTRO'),
    'TipoPrezzo': ('fasce', 'TIPOLOGIA_FASCE'),
    'ComponentiRegolate': ('regolate', ''),
    'ComponentiRegolate/CODICE': ('codice_regolato', '@'),
    'Dispacciamento': ('dispacciamento', 'TIPO_DISPACCIAMENTO NOME DESCRIZIONE VALORE_DISP'),
    'ComponenteImpresa': ('componente', 'NOME DESCRIZIONE MACROAREA TIPOLOGIA'),
    'ComponenteImpresa/IntervalloPrezzi': ('prezzo_componente', 'FASCIA_COMPONENTE CONSUMO_DA CONSUMO_A UNITA_MISURA PREZZO'),
    'ComponenteImpresa/IntervalloPrezzi/PeriodoValidita': ('periodo_prezzo', 'DURATA VALIDO_FINO'),
    'Sconto': ('sconto', 'NOME DESCRIZIONE VALIDITA IVA_SCONTO CODICE_COMPONENTE_FASCIA'),
    'Sconto/Condizione': ('condizione_sconto', 'CONDIZIONE_APPLICAZIONE DESCRIZIONE_CONDIZIONE'),
    'Sconto/PrezziSconto': ('prezzo_sconto', 'TIPOLOGIA VALIDO_DA VALIDO_FINO UNITA_MISURA PREZZO'),
    'Sconto/PeriodoValidita': ('periodo_sconto', 'DURATA'),
}
HASH = {
    'E': '576515baec6c231818005471f92122de3dafe81958ce995e4dbe2d0d0fe6e5d2',
    'G': 'c6d139c7f1e1dac7a38aeedf5cb3d0e2d8bb6e94cf8bfa2656136a6c5c2e3093',
}
NS = '{http://www.acquirenteunico.it/schemas/SII_AU/OffertaRetail/01}'
CHILDREN = defaultdict(list)
for path in MODEL:
    CHILDREN[path.rpartition('/')[0]].append(path)

USO = {
    '': 'Identifica la scheda nella fotografia della fornitura',
    'IdentificativiOfferta': 'Identifica venditore e offerta',
    'DettaglioOfferta': 'Classifica prezzo, cliente, operazione e vendibilità singola; conserva i vincoli nel testo',
    'DettaglioOfferta/Contatti': 'Indica come raggiungere il venditore',
    'DettaglioOfferta/ModalitaAttivazione': 'Associa il canale di adesione e la sua descrizione',
    'ValiditaOfferta': 'Verifica se il cliente può aderire alla data della ricerca',
    'ZoneOfferta': 'Verifica la copertura territoriale dichiarata',
    'MetodoPagamento': 'Verifica quali pagamenti il venditore accetta',
    'OffertaDual': 'Conserva i riferimenti alle offerte abbinabili',
    'CaratteristicheOfferta': 'Verifica le soglie di ammissione per consumo e potenza',
    'CondizioniContrattuali': 'Confronta tipologia, indicatore limitante e testo della stessa clausola',
    'ProdottiServiziAggiuntivi': 'Associa nome e dettagli del singolo prodotto alla revisione',
    'RiferimentiPrezzoEnergia': 'Associa indice, coefficiente e descrizione alla formula',
    'TipoPrezzo': 'Individua la distribuzione dei kWh tra fasce',
    'ComponentiRegolate': 'Seleziona le componenti regolate richiamate',
    'Dispacciamento': 'Associa il valore e la descrizione al singolo codice di dispacciamento',
    'ComponenteImpresa': 'Identifica la voce economica e la sua tipologia',
    'ComponenteImpresa/IntervalloPrezzi': 'Applica prezzo e unità a fascia e scaglione della componente',
    'ComponenteImpresa/IntervalloPrezzi/PeriodoValidita': 'Seleziona il periodo del singolo intervallo di prezzo',
    'Sconto': 'Identifica il beneficio, la sua portata, la validità e il trattamento IVA',
    'Sconto/Condizione': 'Stabilisce a chi spetta questo sconto',
    'Sconto/PrezziSconto': 'Calcola il beneficio con unità e scaglione dello stesso sconto',
    'Sconto/PeriodoValidita': 'Limita la durata dello specifico beneficio',
}


def uso(path):
    while path not in USO:
        path = path.rpartition('/')[0]
    return USO[path]


def setup(db):
    db.execute('PRAGMA foreign_keys = ON')
    db.execute('CREATE TABLE offerta (id INTEGER PRIMARY KEY, fornitura TEXT, piva TEXT, codice TEXT, UNIQUE(fornitura, piva, codice))')
    for path, (table, spec) in MODEL.items():
        parent = path.rpartition('/')[0]
        parent_table = MODEL[parent][0] if parent else 'offerta'
        fields = ['valore'] if spec == '@' else spec.split()
        columns = ''.join(f', {field} TEXT' for field in fields)
        db.execute(f'CREATE TABLE {table} (id INTEGER PRIMARY KEY, padre INTEGER NOT NULL REFERENCES {parent_table}, posizione INTEGER NOT NULL {columns}, UNIQUE(padre, posizione))')


def insert_node(db, node, path, parent, index):
    table, spec = MODEL[path]
    values = {'padre': parent, 'posizione': index}
    if spec == '@':
        values['valore'] = node.text or ''
    else:
        for field in spec.split():
            matches = node.findall(field)
            if len(matches) > 1:
                raise ValueError(f'Campo scalare ripetuto: {path}/{field}')
            if matches:
                values[field] = matches[0].text or ''
    placeholders = ', '.join('?' for _ in values)
    sql = f'INSERT INTO {table} ({", ".join(values)}) VALUES ({placeholders})'
    row_id = db.execute(sql, tuple(values.values())).lastrowid
    insert_children(db, node, path, row_id)


def insert_children(db, parent, path, row_id):
    for child_path in CHILDREN[path]:
        for index, child in enumerate(parent.findall(child_path.rpartition('/')[2])):
            insert_node(db, child, child_path, row_id, index)


def rebuild_children(db, node, path, parent):
    for child_path in CHILDREN[path]:
        table, spec = MODEL[child_path]
        for row in db.execute(f'SELECT * FROM {table} WHERE padre=? ORDER BY posizione', (parent,)):
            child = ET.SubElement(node, child_path.rpartition('/')[2])
            if spec == '@':
                child.text = row['valore']
            for field in spec.split():
                if field != '@' and row[field] is not None:
                    ET.SubElement(child, field).text = row[field]
            rebuild_children(db, child, child_path, row['id'])


def signature(node):
    # Le sezioni hanno un ordine convenzionale. Entro ciascun tag ripetuto
    # conserviamo rigorosamente l'ordine del file, inclusi i duplicati.
    if node.attrib or (len(node) and (node.text or '').strip()) or (node.tail or '').strip():
        raise ValueError('Attributi o testo misto fuori dal perimetro di questa prova')
    return (node.tag, '' if len(node) else (node.text or ''),
            tuple(signature(c) for c in sorted(node, key=lambda x: x.tag)))


def count_paths(node, path, occurrences, maxima):
    occurrences[path] += 1
    for key, group in groupby(sorted(node, key=lambda x: x.tag), key=lambda x: x.tag):
        nodes = list(group)
        child_path = f'{path}/{key}' if path else key
        maxima[child_path] = max(maxima[child_path], len(nodes))
        for child in nodes:
            count_paths(child, child_path, occurrences, maxima)


def destination(path):
    if not path:
        return 'offerta', '', ''
    if path in MODEL:
        name, spec = MODEL[path]
        parent = path.rpartition('/')[0]
        fk = MODEL[parent][0] if parent else 'offerta'
        return name, 'valore' if spec == '@' else '(riga)', fk
    parent, _, field = path.rpartition('/')
    name, spec = MODEL[parent]
    if field not in spec.split():
        raise ValueError(f'Campo senza destinazione: {path}')
    grandparent = parent.rpartition('/')[0]
    return name, field, MODEL[grandparent][0] if grandparent else 'offerta'


def run(inputs, output):
    output.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(':memory:')
    db.row_factory = sqlite3.Row
    setup(db)
    counts, offers, maxima = {}, {}, {}
    for fuel, expected in HASH.items():
        data = (inputs / f'PO_Offerte_{fuel}_MLIBERO_20261203.xml').read_bytes()
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'XML {fuel} diverso dal campione')
        root = ET.fromstring(data)
        for node in root.iter():
            if not node.tag.startswith(NS):
                raise ValueError(f'Namespace sconosciuto: {node.tag}')
            node.tag = node.tag[len(NS):]
        assert root.tag == 'ListaOfferteMercatoLibero'
        counts[fuel], offers[fuel], maxima[fuel] = Counter(), Counter(), Counter()
        for original in root.findall('offerta'):
            if original.findtext('DettaglioOfferta/TIPO_CLIENTE') != '01':
                continue
            piva = original.findtext('IdentificativiOfferta/PIVA_UTENTE').strip()
            code = original.findtext('IdentificativiOfferta/COD_OFFERTA').strip()
            offer_id = db.execute('INSERT INTO offerta(fornitura, piva, codice) VALUES (?,?,?)',
                                  (fuel, piva, code)).lastrowid
            insert_children(db, original, '', offer_id)
            restored = ET.Element('offerta')
            rebuild_children(db, restored, '', offer_id)
            if signature(original) != signature(restored):
                raise ValueError(f'Differenza dopo il passaggio SQL: {code}')
            per_offer = Counter()
            count_paths(original, '', per_offer, maxima[fuel])
            counts[fuel].update(per_offer)
            offers[fuel].update(per_offer.keys())
    assert not db.execute('PRAGMA foreign_key_check').fetchall()
    paths = sorted(counts['E'].keys() | counts['G'].keys())
    with (output / 'matrice.csv').open('w', newline='') as fp:
        writer = csv.writer(fp, lineterminator='\n')
        writer.writerow(['percorso_xml', 'tabella', 'colonna', 'tabella_padre_fk', 'uso_del_blocco',
                         'occorrenze_E', 'offerte_E', 'massimo_per_padre_E',
                         'occorrenze_G', 'offerte_G', 'massimo_per_padre_G'])
        for path in paths:
            stats = [v for fuel in HASH for v in
                     (counts[fuel][path], offers[fuel][path], maxima[fuel].get(path, int(not path)))]
            writer.writerow(['offerta' + ('/' + path if path else ''), *destination(path), uso(path), *stats])
    conflitti = db.execute("""
        SELECT o.fornitura, o.codice, d.NOME_OFFERTA, i.IDX_PREZZO_ENERGIA
        FROM offerta o JOIN dettaglio d ON d.padre=o.id JOIN indice i ON i.padre=o.id
        WHERE d.TIPO_OFFERTA='01' AND TRIM(i.IDX_PREZZO_ENERGIA)<>''
        ORDER BY o.fornitura, o.codice
    """).fetchall()
    assert Counter(r[0] for r in conflitti) == {'E': 13, 'G': 4}
    with (output / 'fisse-con-indice.csv').open('w', newline='') as fp:
        writer = csv.writer(fp, lineterminator='\n')
        writer.writerow(['fornitura', 'codice', 'nome_offerta', 'indice'])
        writer.writerows(conflitti)
    print(f'{len(paths)} percorsi, {len(MODEL)+1} tabelle; ricostruite {offers["E"][""]} offerte luce e {offers["G"][""]} gas.')
    return db


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory_xml', type=Path)
    parser.add_argument('directory_risultati', type=Path)
    args = parser.parse_args()
    db = run(args.directory_xml, args.directory_risultati)
    print('Sconti del primo anno per i quattro profili:', *verifica_sconti(db))
    importi, senza_fasce = verifica_fasce(db)
    print('Gas Sales e Octopus, quote commerciali:', *importi)
    print('Controprova con F1 su tutti i kWh:', *senza_fasce)
    print('Vendita solo abbinata e nessun rinvio nella propria scheda:', verifica_accesso(db))
    db.close()
