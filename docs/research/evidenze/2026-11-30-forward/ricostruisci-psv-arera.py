"""Reproduce the October 2026–September 2027 estimate using public ARERA totals.

Input 1: ARERA Stima_spesa_annua_tutela_vulnerabilita.xlsx.
Input 2: PO_Parametri_G_20261130.csv. Requires Python, openpyxl and numpy.
The tariff parameters, CCR, workbook layout and test apply to these editions.
"""

import argparse
import csv

import numpy as np
from openpyxl import load_workbook


def regulated_cost_before_ccr(params, volume, area):
    """Costs in euros for one domestic meter < G6, excluding CCR, PSV and tax."""
    fixed = (
        params["qvd_f_d"] + params["ug2s"] + params[f"tau1_cc1_a{area}"]
        + params[f"st_a{area}"] + params[f"vr_a{area}"]
    )
    unit_charge = sum(params[k] for k in ("qt", "qvd_v_d", "ug1", "ug3", "rs", "re"))
    tier_charge = 0.0
    # Domestic rows in this workbook range from 120 to 5,000 Smc.
    for tier, (low, high) in enumerate(((0, 120), (120, 480), (480, 1560), (1560, 5000)), start=1):
        amount = max(0, min(volume, high) - low)
        tier_charge += amount * (params[f"tau3_f{tier}_a{area}"] + params[f"ug2p_d_f{tier}"])
    return fixed + unit_charge * volume + tier_charge


def analyze_sheet(sheet, params):
    # Rows from A32:E36 in these sheets: cooking/DHW, heating C, heating D, heating E.
    weights = np.array([[sheet.cell(row, col).value for col in range(2, 6)]
                        for row in range(33, 37)], dtype=float)
    # TIVG, table 1, energy unit €/GJ converted at 0.03852 GJ/Smc.
    quarterly_ccr = np.array([0.654512, 0.654512, 0.707871, 0.707871]) * 0.03852
    coords, rows, balance = [], [], []
    for row in range(7, 13):
        volume = sheet.cell(row, 1).value
        for area in range(1, 7):
            # Source A23:G30: all <=480 Smc use cooking/DHW. Heating zones by tariff area.
            profile = 0 if volume <= 480 else (3, 3, 3, 1, 2, 1)[area - 1]
            cell = sheet.cell(row, area + 1)
            quarterly_volume = volume * weights[profile]
            coords.append(cell.coordinate)
            rows.append(quarterly_volume)
            balance.append(cell.value - regulated_cost_before_ccr(params, volume, area)
                           - quarterly_volume @ quarterly_ccr)
    matrix = np.array(rows)
    observed = np.array(balance)
    # One observation per distinct profile; the remaining 32 totals form the hold-out set.
    calibration = np.isin(coords, ["B8", "B12", "E12", "F12"])
    four = np.linalg.solve(matrix[calibration], observed[calibration])
    error = np.max(np.abs(matrix[~calibration] @ four - observed[~calibration]))
    refined = np.linalg.lstsq(matrix, observed, rcond=None)[0]
    print(sheet.title)
    print("4 annual totals -> quarterly PSV (EUR/Smc)", np.round(four, 7))
    print("Maximum absolute error on 32 unseen annual totals (EUR)", round(error, 6))
    print("36 annual totals -> quarterly PSV (EUR/Smc)", np.round(refined, 7))
    print("Annual PSV by profile, cooking/DHW, heating C, D, E", np.round(weights @ refined, 7))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook")
    parser.add_argument("parameter_csv")
    args = parser.parse_args()
    workbook = load_workbook(args.workbook, read_only=True, data_only=True)
    with open(args.parameter_csv, encoding="utf-8-sig", newline="") as stream:
        params = {r["nome_parametro"]: float(r["valore"]) for r in csv.DictReader(stream)}
    for name in ("novembre 2026", "dicembre 2026"):
        analyze_sheet(workbook[name], params)


if __name__ == "__main__":
    main()
