"""Casi della fotografia del 3 dicembre. Importi commerciali del primo anno."""
from decimal import Decimal
from itertools import product


def verifica_sconti(db):
    righe = db.execute("""
        SELECT c.CONDIZIONE_APPLICAZIONE, c.DESCRIZIONE_CONDIZIONE, p.PREZZO,
               p.UNITA_MISURA, s.VALIDITA, s.IVA_SCONTO
        FROM offerta o JOIN sconto s ON s.padre=o.id
        JOIN condizione_sconto c ON c.padre=s.id
        JOIN prezzo_sconto p ON p.padre=s.id
        WHERE o.codice='000852ESVFL02XXTOPLUCEDOMESTICI2'
    """).fetchall()
    attesi = {('00', None, '05', '02'), ('01', None, '01', '01'),
              ('99', 'DOMICILIAZIONE', '01', '01')}
    assert len(righe) == 3 and {(r[0], r[1], r[3], r[4]) for r in righe} == attesi
    assert all(r[5] == '02' for r in righe)
    risultati = []
    for digitale, addebito in product((False, True), repeat=2):
        ammesse = {('00', None)}
        if digitale:
            ammesse.add(('01', None))
        if addebito:
            ammesse.add(('99', 'DOMICILIAZIONE'))
        totale = sum(Decimal(r[2]) for r in righe if (r[0], r[1]) in ammesse)
        risultati.append(totale)
    assert risultati == [50, 56, 56, 62]
    return risultati


def quote_luce(db, codice):
    righe = db.execute("""
        SELECT c.MACROAREA, p.UNITA_MISURA, p.FASCIA_COMPONENTE, p.PREZZO,
               v.VALIDO_FINO, f.TIPOLOGIA_FASCE
        FROM offerta o JOIN componente c ON c.padre=o.id
        JOIN prezzo_componente p ON p.padre=c.id
        LEFT JOIN periodo_prezzo v ON v.padre=p.id
        JOIN fasce f ON f.padre=o.id
        WHERE o.codice=?
    """, (codice,)).fetchall()
    tipologie = {r[5] for r in righe}
    quote_fisse = [Decimal(r[3]) for r in righe if (r[0], r[1]) == ('01', '01')]
    assert len(tipologie) == len(quote_fisse) == 1
    tipologia = tipologie.pop()
    prezzi = {}
    for macroarea, unita, fascia, prezzo, fine, _ in righe:
        if (macroarea, unita) != ('06', '03'):
            continue
        # Per i due codici studiati il 2027 è coperto dall'intervallo
        # specifico Gas Sales e dal prezzo ordinario Octopus.
        if (tipologia, fine) in {('03', '12/2028'), ('01', None)}:
            assert fascia not in prezzi
            prezzi[fascia] = Decimal(prezzo)
    if tipologia == '01':
        assert set(prezzi) == {'01'}
        return quote_fisse[0], [prezzi['01']] * 3
    assert tipologia == '03' and set(prezzi) == {'01', '02', '03'}
    return quote_fisse[0], [prezzi[k] for k in ('01', '02', '03')]


def verifica_fasce(db):
    consumi = [600, 450, 1950]
    importi, senza_fasce = [], []
    for codice in ('000788ESFFL01XXFWEBE07426X3X0000', '000129ESFML08XXXXOCTOFIXVIN24v08'):
        quota_fissa, prezzi = quote_luce(db, codice)
        importi.append(quota_fissa + sum(kwh * prezzo for kwh, prezzo in zip(consumi, prezzi)))
        senza_fasce.append(quota_fissa + sum(consumi) * prezzi[0])
    assert importi == [Decimal('568.40655'), Decimal('580.20')]
    assert senza_fasce == [Decimal('592.419'), Decimal('580.20')]
    assert importi[0] < importi[1] and senza_fasce[0] > senza_fasce[1]
    return importi, senza_fasce


def verifica_accesso(db):
    senza_rinvio = dict(db.execute("""
        SELECT o.fornitura, COUNT(*) FROM offerta o JOIN dettaglio d ON d.padre=o.id
        WHERE d.OFFERTA_SINGOLA='NO'
          AND NOT EXISTS (
              SELECT 1 FROM abbinamento a WHERE a.padre=o.id AND (
                  EXISTS (SELECT 1 FROM riferimento_luce r WHERE r.padre=a.id)
                  OR EXISTS (SELECT 1 FROM riferimento_gas r WHERE r.padre=a.id)))
        GROUP BY o.fornitura
    """))
    assert senza_rinvio == {'E': 39, 'G': 40}
    start = db.execute("""
        SELECT d.OFFERTA_SINGOLA, r.valore FROM offerta o
        JOIN dettaglio d ON d.padre=o.id JOIN abbinamento a ON a.padre=o.id
        JOIN riferimento_gas r ON r.padre=a.id WHERE o.codice='026658ESVML01XX000000STARTLUCE26'
    """).fetchone()
    assert tuple(start) == ('SI', '026658GSVML01XX0000000STARTGAS26')
    for codice in ('000670ESVFL57XXXXXXEELUCESTART24', '000670GSVML57XXXXXGMGASSTART2024'):
        righe = db.execute("""
            SELECT a.valore, c.LIMITANTE, c.DESCRIZIONE FROM offerta o
            JOIN dettaglio d ON d.padre=o.id JOIN operazione a ON a.padre=d.id
            JOIN clausola c ON c.padre=o.id
            WHERE o.codice=? AND c.TIPOLOGIA_CONDIZIONE='99' AND c.ALTRO='Limitazioni'
        """, (codice,)).fetchall()
        assert {r[0] for r in righe} == {'01', '04'}
        assert all(r[1] == '02' and 'una nuova attivazione o una riattivazione' in r[2] for r in righe)
    return senza_rinvio
