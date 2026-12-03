import json
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
NS = "http://www.acquirenteunico.it/schemas/SII_AU/OffertaRetail/01"
VAT = "01244170526"
OLD, FIRST, NEXT, LAST = "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"


def offer(code, fuel="E", price="0.165473", with_index=False, customer="01"):
    market, unit, index = ("01", "03", "12") if fuel == "E" else ("02", "04", "14")
    item = ET.fromstring(f"""
        <offerta>
          <IdentificativiOfferta><PIVA_UTENTE>{VAT}</PIVA_UTENTE>
            <COD_OFFERTA>{code}</COD_OFFERTA></IdentificativiOfferta>
          <DettaglioOfferta><TIPO_MERCATO>{market}</TIPO_MERCATO><OFFERTA_SINGOLA>SI</OFFERTA_SINGOLA>
            <TIPO_CLIENTE>{customer}</TIPO_CLIENTE><TIPO_OFFERTA>01</TIPO_OFFERTA>
            <TIPOLOGIA_ATT_CONTR>01</TIPOLOGIA_ATT_CONTR><NOME_OFFERTA>Piano {code}</NOME_OFFERTA>
            <DESCRIZIONE>Tariffa fissa</DESCRIZIONE><DURATA>12</DURATA><GARANZIE>No</GARANZIE>
            <ModalitaAttivazione><MODALITA>02</MODALITA></ModalitaAttivazione>
            <Contatti><TELEFONO>800000000</TELEFONO></Contatti>
          </DettaglioOfferta>
          <ValiditaOfferta><DATA_INIZIO>01/12/2026_00:00:00</DATA_INIZIO>
            <DATA_FINE>31/12/2026_23:59:59</DATA_FINE></ValiditaOfferta>
          <MetodoPagamento><MODALITA_PAGAMENTO>01</MODALITA_PAGAMENTO></MetodoPagamento>
          <ComponenteImpresa><NOME>Prezzo</NOME><DESCRIZIONE>Prezzo fisso</DESCRIZIONE>
            <TIPOLOGIA>01</TIPOLOGIA><MACROAREA>04</MACROAREA>
            <IntervalloPrezzi><PREZZO>{price}</PREZZO><UNITA_MISURA>{unit}</UNITA_MISURA></IntervalloPrezzi>
          </ComponenteImpresa>
        </offerta>
    """)
    if fuel == "E":
        ET.SubElement(ET.SubElement(item, "TipoPrezzo"), "TIPOLOGIA_FASCE").text = "01"
        ET.SubElement(item.find("ComponenteImpresa/IntervalloPrezzi"), "FASCIA_COMPONENTE").text = "01"
    if with_index:
        ET.SubElement(ET.SubElement(item, "RiferimentiPrezzoEnergia"), "IDX_PREZZO_ENERGIA").text = index
    return item


class ImporterTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.db = self.directory / "catalog.sqlite"

    def files(self, day, fuel, offers):
        stamp = day.replace("-", "")
        xml = self.directory / f"PO_Offerte_{fuel}_MLIBERO_{stamp}.xml"
        parameters = self.directory / f"PO_Parametri_{fuel}_{stamp}.csv"
        root = ET.Element("ListaOfferteMercatoLibero", xmlns=NS)
        root.extend(offers)
        ET.ElementTree(root).write(xml, encoding="utf-8", xml_declaration=True)
        row = "acc_c_r_h,0.022700,Accisa" if fuel == "E" else "cpr,0.000000,Cpr"
        parameters.write_text(f"nome_parametro,valore,descrizione\n{row}\n", encoding="utf-8")
        return xml, parameters

    def cli(self, command, *args, succeeds=True):
        result = subprocess.run(
            [sys.executable, "-B", "-m", "importer", command, "--db", str(self.db), *args],
            cwd=ROOT, capture_output=True, text=True, timeout=30,
        )
        if succeeds:
            self.assertEqual(result.returncode, 0, (result.stderr, result.stdout))
        else:
            self.assertNotEqual(result.returncode, 0, result.stdout)
        return result.stdout

    def load(self, day, fuel=None, succeeds=True):
        args = ["--source-dir", str(self.directory), "--date", day]
        if fuel:
            args.extend(["--fuel", fuel])
        return self.cli("import", *args, succeeds=succeeds)

    def rows(self, sql):
        with closing(sqlite3.connect(self.db)) as db:
            return db.execute(sql).fetchall()

    def test_two_editions_and_identical_retry(self):
        self.files(FIRST, "E", [offer("A"), offer("B"), offer("C", with_index=True), offer("H", customer="02")])
        self.files(NEXT, "E", [offer("A", price="0.19"), offer("C"), offer("D")])
        self.load(FIRST, "E")
        self.load(NEXT, "E")
        self.assertEqual(self.rows("SELECT code FROM current_offers ORDER BY code"), [("A",), ("C",), ("D",)])
        self.assertEqual(self.rows("SELECT state FROM current_offers WHERE code='C'"), [("excluded",)])
        self.assertEqual(self.rows("SELECT state FROM current_offers WHERE code='D'"), [("pending",)])
        diff_args = ["--date", NEXT, "--fuel", "E"]
        differences = json.loads(self.cli("diff", *diff_args))
        for key, expected in (("added", ["D"]), ("removed", ["B"]), ("changed", ["A", "C"])):
            self.assertEqual(sorted((r["vat"], r["code"]) for r in differences[key]),
                             [(VAT, code) for code in expected])
        tables = ["edition", "revision", "presence", "exclusion"]
        before = {table: self.rows(f"SELECT * FROM {table}") for table in tables}
        retried = json.loads(self.load(NEXT, "E"))
        self.assertEqual([result["outcome"] for result in retried], ["unchanged"])
        self.assertEqual(json.loads(self.cli("diff", *diff_args)), differences)
        for table in tables:
            self.assertEqual(self.rows(f"SELECT * FROM {table}"), before[table], table)
        self.assertEqual(self.rows("PRAGMA foreign_key_check"), [])

    def test_absence_then_return_preserves_exclusion(self):
        self.files(FIRST, "E", [offer("A", with_index=True), offer("B")])
        self.files(NEXT, "E", [offer("B")])
        self.files(LAST, "E", [offer("A"), offer("B")])
        self.load(FIRST, "E")
        self.load(NEXT, "E")
        self.assertEqual(self.rows("SELECT code FROM current_offers"), [("B",)])
        self.load(LAST, "E")
        self.assertEqual(self.rows("SELECT state FROM current_offers WHERE code='A'"), [("excluded",)])

    def test_backfill_and_same_day_republication(self):
        self.files(NEXT, "G", [offer("G1", "G")])
        self.files(OLD, "G", [offer("G1", "G", with_index=True), offer("G0", "G")])
        self.load(NEXT, "G")
        self.load(OLD, "G")
        self.assertEqual(self.rows("SELECT day, code, state FROM current_offers"), [(NEXT, "G1", "pending")])
        self.files(NEXT, "G", [offer("G2", "G")])
        self.load(NEXT, "G")
        self.assertEqual(self.rows("SELECT day, code FROM current_offers"), [(NEXT, "G2")])
        self.assertEqual(self.rows("SELECT count(*) FROM edition"), [(3,)])
        self.assertEqual(self.rows("PRAGMA foreign_key_check"), [])

    def test_conflicting_versions_and_exact_duplicates(self):
        self.files(FIRST, "G", [offer("A", "G"), offer("A", "G"), offer("B", "G"),
                                offer("B", "G", price="0.44")])
        self.load(FIRST, "G")
        self.assertEqual(self.rows("SELECT code, state FROM current_offers ORDER BY code"),
                         [("A", "pending"), ("B", "excluded")])
        self.assertEqual(self.rows("""
            SELECT o.code, count(*) FROM presence p JOIN offer o ON o.id=p.offer_id
            GROUP BY o.code ORDER BY o.code
        """), [("A", 1), ("B", 2)])

    def test_new_parameters_do_not_create_offer_revisions(self):
        self.files(FIRST, "G", [offer("GS", "G")])
        self.load(FIRST, "G")
        _, csv = self.files(NEXT, "G", [offer("GS", "G")])
        csv.write_text("nome_parametro,valore,descrizione\ncpr,0.010000,Cpr\n")
        self.load(NEXT, "G")
        self.assertEqual(self.rows("SELECT count(*) FROM revision"), [(1,)])
        self.assertEqual(self.rows("""
            SELECT e.day, p.value FROM parameter p JOIN edition e ON p.edition_id=e.id
            WHERE p.name='cpr' ORDER BY e.day
        """), [(FIRST, "0.000000"), (NEXT, "0.010000")])
        self.assertEqual(self.rows("SELECT count(*) FROM presence"), [(2,)])

    def test_overlapping_tiers_and_invalid_price_are_isolated(self):
        overlapping = offer("OVERLAP", "G", price="0.20")
        adjacent = offer("ADJACENT", "G", price="0.20")
        for record, first_limit in ((overlapping, "1000"), (adjacent, "500")):
            component = record.find("ComponenteImpresa")
            for start, end, rate in [("0", first_limit, "0.00"), ("501", "1000", "0.05")]:
                tier = ET.SubElement(component, "IntervalloPrezzi")
                for key, value in (("CONSUMO_DA", start), ("CONSUMO_A", end),
                                   ("UNITA_MISURA", "04"), ("PREZZO", rate)):
                    ET.SubElement(tier, key).text = value
        self.files(FIRST, "G", [overlapping, adjacent, offer("UNREADABLE", "G", price="errore")])
        self.load(FIRST, "G")
        self.assertEqual(self.rows("SELECT code, state FROM current_offers ORDER BY code"),
                         [("ADJACENT", "pending"), ("OVERLAP", "excluded"), ("UNREADABLE", "excluded")])
        reasons = {row["code"]: row["reason"] for row in json.loads(self.cli("exclusions", "--fuel", "G"))}
        self.assertIn("501", reasons["OVERLAP"])
        self.assertIn("0.05", reasons["OVERLAP"])
        self.assertIn("errore", reasons["UNREADABLE"])

    def test_discounts_are_linked_to_their_own_condition_and_price(self):
        record = offer("E1")
        for name, condition, amount in [("Attivazione", "00", "50.000000"), ("Mail", "01", "6.000000")]:
            discount = ET.SubElement(record, "Sconto")
            for key, value in (("NOME", name), ("DESCRIZIONE", name), ("VALIDITA", "01"), ("IVA_SCONTO", "02")):
                ET.SubElement(discount, key).text = value
            ET.SubElement(ET.SubElement(discount, "Condizione"), "CONDIZIONE_APPLICAZIONE").text = condition
            price = ET.SubElement(discount, "PrezziSconto")
            for key, value in (("TIPOLOGIA", "01"), ("UNITA_MISURA", "01"), ("PREZZO", amount)):
                ET.SubElement(price, key).text = value
        self.files(FIRST, "E", [record])
        self.load(FIRST, "E")
        self.assertEqual(self.rows("""
            SELECT s.NOME, c.CONDIZIONE_APPLICAZIONE, p.PREZZO FROM sconto s
            JOIN condizione_sconto c ON c.padre=s.id
            JOIN prezzo_sconto p ON p.padre=s.id ORDER BY s.NOME
        """), [("Attivazione", "00", "50.000000"), ("Mail", "01", "6.000000")])

    def test_invalid_or_incomplete_fuel_leaves_its_prior_edition(self):
        for fuel in ("E", "G"):
            self.files(FIRST, fuel, [offer(fuel + "1", fuel)])
        self.load(FIRST)
        self.files(NEXT, "E", [offer("E2")])
        xml, csv = self.files(NEXT, "G", [offer("G2", "G")])
        valid = xml.read_bytes()
        xml.write_bytes(valid[:-12])
        self.load(NEXT, succeeds=False)
        self.assertEqual(self.rows("SELECT fuel, day, code FROM current_offers ORDER BY fuel"),
                         [("E", NEXT, "E2"), ("G", FIRST, "G1")])
        status = json.loads(self.cli("status"))
        self.assertEqual(sorted((r["fuel"], r["day"]) for r in status),
                         [("E", NEXT), ("G", FIRST)])
        xml.write_bytes(valid)
        csv.unlink()
        self.load(NEXT, "G", succeeds=False)
        self.assertEqual(self.rows("SELECT count(*) FROM edition"), [(3,)])
        self.files(NEXT, "G", [offer("G2", "G")])
        self.load(NEXT)
        self.assertEqual(self.rows("SELECT fuel, day, code FROM current_offers ORDER BY fuel"),
                         [("E", NEXT, "E2"), ("G", NEXT, "G2")])


if __name__ == "__main__":
    unittest.main()
