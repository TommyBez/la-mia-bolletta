"""Ripete le prove del 30/11/2026. Eseguire dalla cartella delle prove con NumPy."""
import csv
import json
from pathlib import Path

import numpy as np


def euro_vendita(file):
    row = json.loads(Path(file).read_text())["rows"][0]
    assert row.startswith("Vendita di gas naturale € ")
    return float(row.split("€ ")[1].replace(".", "").replace(",", "."))


def prova_gas():
    with Path("profili-sii.csv").open() as stream:
        records = list(csv.reader(stream))[1:]
    weights = {
        name: (np.array(months, dtype=float) / 100).reshape(4, 3).sum(axis=1)
        for name, *months in records
    }
    cases = [
        ("Palermo-risc", "C1-B"), ("Roma-riscaldamento", "C1-D"),
        ("Milano-riscaldamento", "C1-E"), ("Bologna-cottura", "C2"),
        ("Napoli-riscaldamento", "C1-C"), ("Belluno-riscaldamento", "C1-F"),
    ]
    sales = np.array([euro_vendita(f"forwardgas-{city}.json") for city, _ in cases])
    matrix = np.array([weights[profile] for _, profile in cases])
    # Spesa di vendita = fisso + spread sul volume + componente PSV.
    base = 96 + 1000 * 0.0495
    psv = np.linalg.solve(matrix[:4], (sales[:4] - base) / 1000)
    print("PSV trimestrali in €/Smc", psv)
    for (city, _), predicted, actual in zip(cases[4:], base + 1000 * (matrix[4:] @ psv), sales[4:]):
        print(city, "vendita stimata/osservata in euro", round(predicted, 6), actual)


def prova_luce():
    kwh = np.array([[2400, 150, 150], [150, 2400, 150], [150, 150, 2400]])
    sales = np.array([763.82, 791.21, 718.60])
    extra = 0.005500 + 0.016776
    prices = np.linalg.solve(1.1 * kwh, sales - 120 - extra * kwh.sum(axis=1))
    print("Medie annue F1/F2/F3 in €/MWh", prices * 1000)
    for profile, actual in [([891, 837, 972], 755.66), ([1056, 992, 1152], 873.38)]:
        predicted = 120 + sum(profile) * extra + 1.1 * (profile @ prices)
        print(profile, "vendita stimata/osservata in euro", round(predicted, 6), actual)


if __name__ == "__main__":
    prova_luce()
    prova_gas()
