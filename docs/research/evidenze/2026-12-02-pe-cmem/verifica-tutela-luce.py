"""Riproduce i valori annuali F1 e F23 per il campione indicato nel JSON."""
import json
from pathlib import Path

dati = json.loads(Path(__file__).with_name("tutela-luce.json").read_text())
p = dati["fonti"]["parametri_domestici"]["parametri"]
tabella = dati["fonti"]["PD_PPE"]
fissi = p["pcv_c"] + p["dispbt_d"] + p["sigma1"] + 3 * (p["sigma2"] + p["uc6s_d"])
tariffe = sum(p[k] for k in ("sigma3", "uc3", "uc6p_d", "arim_dr", "asos_dr"))
tariffe += (tabella["PD_euro"] + tabella["PPE_euro"]) / tabella["riga_kWh"]

def accisa(volume):
    # Due soli volumi verificati, con il trattamento dei residenti a 3 kW.
    return {1500: 0.0, 2700: 960 * p["acc_c_r_l"]}[volume]

def materia(riga):
    volume = sum(riga["kWh"])
    return riga["euro_lordi_osservati"] / (1 + p["iva_c"]) - accisa(volume) - fissi - volume * tariffe

righe = {riga["id"]: riga for riga in dati["osservazioni"]}
a, b = [righe[k] for k in dati["calibrazione"]]
differenza = (materia(a) - materia(b)) / (a["kWh"][0] - b["kWh"][0])
f23 = (materia(b) - b["kWh"][0] * differenza) / sum(b["kWh"])
f1 = f23 + differenza
print(f"PE per kWh: F1 {f1:.8f}, F23 {f23:.8f}")
for chiave in dati["controlli"]:
    riga = righe[chiave]
    prima, seconda, terza = riga["kWh"]
    volume = prima + seconda + terza
    ante_imposte = fissi + tariffe * volume + f1 * prima + f23 * (seconda + terza)
    lordo = (ante_imposte + accisa(volume)) * (1 + p["iva_c"])
    assert round(lordo, 2) == riga["euro_lordi_osservati"]
    print(f"{chiave}: {lordo:.2f} euro, osservato {riga['euro_lordi_osservati']:.2f}")
    if chiave == "S":
        assert round(ante_imposte, 2) == dati["fonti"]["controllo_ARERA"]["euro_imposte_escluse"]
        print(f"Controllo spesa ARERA imposte escluse: {ante_imposte:.2f}")
