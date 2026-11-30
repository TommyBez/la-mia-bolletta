"""Riproduce gli importi della voce vendita prima delle imposte, in euro."""
from decimal import Decimal as D

PERDITE = D("1.10")
DISPACCIAMENTO = D("0.016776")
CENTESIMO = D("0.01")


def verifica(nome, calcolato, osservato):
    arrotondato = calcolato.quantize(CENTESIMO)
    print(f"{nome}: calcolo {arrotondato}, Portale {osservato}")
    if arrotondato != D(osservato):
        raise ValueError(f"Scostamento per {nome}")


def monoraria():
    f0 = ((D("764.93") - 150) / 2700 - DISPACCIAMENTO) / PERDITE
    print(f"F0 {1000 * f0:.6f} €/MWh")
    for nome, kwh, spread, osservato in [
        ("A2A", 4000, "0", "1061.01"),
        ("AGESP", 2700, "0.033", "854.03"),
        ("AGESP", 4000, "0.033", "1193.01"),
    ]:
        vendita = 150 + kwh * (PERDITE * f0 + DISPACCIAMENTO + D(spread))
        verifica(f"{nome} {kwh} kWh", vendita, osservato)


def bioraria():
    # Per PLACET il fattore per le perdite si applica anche allo spread.
    spread_placet = PERDITE * D("0.008")
    altre_voci = 72 + 2700 * (DISPACCIAMENTO + spread_placet)
    # I due profili hanno lo stesso consumo totale. Tra A e B, 2250 kWh
    # passano da F1 a F23. La differenza di vendita isola F1 meno F23.
    differenza_fasce = (D("723.40") - D("704.54")) / (PERDITE * 2250)
    f23 = ((D("704.54") - altre_voci) / PERDITE - 150 * differenza_fasce) / 2700
    f1 = f23 + differenza_fasce
    print(f"F1 {1000 * f1:.6f}, F23 {1000 * f23:.6f} €/MWh")
    for nome, consumi, fisso, spread, osservato in [
        ("Ecogreen C", (150, 150, 2400), 72, spread_placet, "704.54"),
        ("Ecogreen D", (891, 837, 972), 72, spread_placet, "710.75"),
        ("ForGreen A", (2400, 150, 150), 84, D("0"), "711.64"),
        ("ForGreen D", (891, 837, 972), 84, D("0"), "698.99"),
        ("Ecogreen 3300", (330, 1780, 1190), 72, spread_placet, "846.33"),
        ("Astea 3300", (330, 1780, 1190), 144, D("0.045"), "1037.79"),
    ]:
        kwh1, kwh2, kwh3 = consumi
        indicizzata = PERDITE * (kwh1 * f1 + (kwh2 + kwh3) * f23)
        vendita = fisso + sum(consumi) * (spread + DISPACCIAMENTO) + indicizzata
        verifica(nome, vendita, osservato)


if __name__ == "__main__":
    monoraria()
    bioraria()
