"""Confronta triage, estrazione cieca e controlli XML per offerta e per codice sconto."""
import argparse
import json
from pathlib import Path

DIR = Path(__file__).resolve().parent

def read(filename):
    rows = json.loads((DIR / filename).read_text())
    result = {r["id"]:r for r in rows}
    assert len(result) == len(rows), filename
    return result

def confusion(prediction, labels, universe):
    actual, predicted = labels & universe, prediction & universe
    return {
        "TP": sorted(actual & predicted), "FP": sorted(predicted - actual),
        "FN": sorted(actual - predicted), "TN": sorted(universe - actual - predicted),
    }

def evaluate(extraction_filename):
    sample = read("sample.json")
    reference = read("reference.json")
    extraction = read(extraction_filename)
    assert set(sample) == set(reference) == set(extraction)
    jev = read("jev.json") if (DIR / "jev.json").exists() else {}
    if jev and set(jev) != set(sample):
        raise ValueError("Risposte Jev incomplete")
    routes = {i for i,row in jev.items() if row["route"]}
    relevant = {i for i,row in reference.items() if row["conditions"]}
    extracted = set()
    bundles = set()
    discounts = set()
    conflicts = set()
    rejected = []
    for i,row in extraction.items():
        for c in row["conditions"]:
            if not c["quote"].strip() or c["quote"] not in sample[i]["text"]:
                rejected.append([i,c["target"]])
                continue
            extracted.add(i)
            if c["kind"] == "bundle_access":
                bundles.add(i)
            codes = sample[i]["structured"]["discounts"].get(c["target"], [])
            if c["kind"] in ("bonus","bundle_discount") and c["target"] in sample[i]["structured"]["discounts"]:
                discounts.add(i + "/" + c["target"])
            if c["kind"] in ("bonus","bundle_discount") and codes == ["00"]:
                conflicts.add(i + "/" + c["target"])
    true_discounts = {i + "/" + c["target"] for i,row in reference.items() for c in row["conditions"] if c["target"] in sample[i]["structured"]["discounts"]}
    ungrounded_ids = set(json.loads((DIR / "verifica-contenuto-api.json").read_text())) if extraction_filename == "estrazioni-api.json" else set()
    true_bundles = {i for i,row in reference.items() if row["mandatory_bundle"]}
    true_conflicts = {i + "/" + target for i,row in reference.items() for target in row["conflict00"]}
    output = {"quote_rifiutate":rejected, "jev_eseguito":bool(jev)}
    for split in ("campione","controllo"):
        ids = {i for i,row in sample.items() if row["split"] == split}
        discount_ids = {i+"/"+t for i in ids for t,c in sample[i]["structured"]["discounts"].items() if c==["00"]}
        methods = {"LLM_senza_filtro":ids}
        stats = {}
        if jev:
            stats["triage"] = confusion(routes, relevant, ids)
            methods["Jev_poi_LLM"] = routes
        for name,allowed in methods.items():
            stats[name] = {
                "offerte_con_clausola":confusion(extracted & allowed, relevant, ids),
                "sconti_numerati_con_requisito":confusion({k for k in discounts if k.split("/")[0] in allowed},true_discounts,{i+"/"+t for i in ids for t in sample[i]["structured"]["discounts"]}),
                "abbinamento_per_aderire":confusion(bundles & allowed, true_bundles, ids),
                "sconti_00_in_conflitto":confusion({k for k in conflicts if k.split('/')[0] in allowed},true_conflicts,discount_ids),
            }
            if extraction_filename == "estrazioni-api.json":
                stats[name]["clausola_pertinente_identificata"] = confusion((extracted - ungrounded_ids) & allowed, relevant, ids)
        output[split] = stats
    return output

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--extraction", default="extraction.json")
    args = parser.parse_args()
    print(json.dumps(evaluate(args.extraction),indent=2,ensure_ascii=False))
