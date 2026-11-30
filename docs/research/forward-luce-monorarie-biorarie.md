# Verifica dei prezzi impliciti per offerte luce monorarie e biorarie

Il 30 novembre 2026 il Portale ha restituito preventivi coerenti con tre medie annue del PUN prima delle perdite: **191,80 €/MWh per F0**, **196,92 per F1** e **189,30 per F23**. Sono prezzi impliciti della finestra ottobre 2026–settembre 2027, ricavati dalla voce «Vendita di energia elettrica» nei PDF ufficiali. L’edizione e il profilo di confronto contano. La [ricerca precedente](prezzi-forward.md) documenta come si formano le medie sui quattro trimestri e la prova separata sulle triorarie.

## Monorarie

Pescara, cliente domestico residente, non vulnerabile, potenza 3 kW, ricerca a prezzo variabile monorario. La sonda è A2A Easy Luce, codice `000294ESVML01XXA2AEasyL261134704`. Il sito del venditore identifica separatamente le varianti monoraria e multioraria. A2A indica una quota fissa di 150 €/anno, zero spread, 0,016776 €/kWh di dispacciamento e un fattore 1,1 per le perdite sull’indice. [Offerta del venditore](https://www.a2a.it/casa/a2a-easy) · [PDF ufficiale della calibrazione][a27]

A 2.700 kWh la vendita osservata è 764,93 €. Il prezzo implicito F0 si ottiene da `(764,93 − 150 − 2.700 × 0,016776) / (2.700 × 1,1)`, ossia 0,191796229 €/kWh. Dal solo arrotondamento al centesimo dell’importo osservato deriva un’incertezza di circa ±0,0017 €/MWh su questa stima.

| Controllo escluso dalla calibrazione | kWh annui | Vendita calcolata | Vendita del Portale |
|---|---:|---:|---:|
| A2A Easy Luce | 4.000 | 1.061,01 € | [1.061,01 €][a40] |
| AGESP miaDinamica mono | 2.700 | 854,03 € | [854,03 €][g27] |
| AGESP miaDinamica mono | 4.000 | 1.193,01 € | [1.193,01 €][g40] |

Il controllo AGESP usa il codice `000446ESVML23XXXXXXXEEMIADINF0AG`. I PDF espongono 150 €/anno, lo stesso dispacciamento e uno spread di 0,033 €/kWh. Per i 4.000 kWh le previsioni sono state formulate prima della lettura degli importi di controllo.

## Biorarie

Stesso comune, potenza e tipo di cliente. Nel percorso «Fasce» abbiamo scelto offerte in cui valgono F1 e F23. I consumi immessi sono tre, ma F2 e F3 vengono sommati per queste offerte. La sonda è Ecogreen *PLACET per la tua casa*, codice `028866ESVFP01XXPL166491567262400`. Le componenti sono 72 €/anno, 0,016776 €/kWh di dispacciamento e uno spread PLACET α di 0,008 €/kWh. In questa formula il fattore 1,1 si applica anche ad α. Per le offerte di mercato libero si usa invece lo spread come esposto nella rispettiva scheda. [Regole ufficiali, §3.1.1.3](https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf#page=12) · [Catalogo PLACET del giorno](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerte/2026_11/PO_Offerte_E_PLACET_20261130.csv)

| Calibrazione Ecogreen | F1 | F2 | F3 | Vendita del Portale |
|---|---:|---:|---:|---:|
| A | 2.400 | 150 | 150 | [723,40 €][bioa] |
| B | 150 | 2.400 | 150 | [704,54 €][biob] |

A ciascuna riga corrisponde un’equazione: `vendita = 72 + (0,016776 + 1,1 × 0,008) × kWh totali + 1,1 × (F1 × kWh₁ + F23 × (kWh₂ + kWh₃))`, con prezzi in €/kWh. Le due soluzioni in €/MWh sono **196,922379** e **189,302177**. Le cifre oltre il secondo decimale servono a rifare i controlli e risentono dell’arrotondamento delle due schede. Per F1 la sonda trioraria indipendente dava 196,923726 €/MWh.

| Offerta e consumi in F1/F2/F3 (kWh) | Vendita calcolata | Vendita del Portale |
|---|---:|---:|
| Ecogreen PLACET, 150 / 150 / 2.400 (C) | 704,54 € | [704,54 €][bioc] |
| Ecogreen PLACET, 891 / 837 / 972 (D) | 710,75 € | [710,75 €][biod] |
| WeForGreen EcoHome Luce – Prosumer DOM, 2.400 / 150 / 150 (A) | 711,64 € | [711,64 €][fga] |
| WeForGreen EcoHome Luce – Prosumer DOM, 891 / 837 / 972 (D) | 698,99 € | [698,99 €][fgd] |
| Ecogreen PLACET, 330 / 1.780 / 1.190 | 846,33 € | [846,33 €][e33] |
| Astea GIUSTA LUCE BIO DOMESTICA, 330 / 1.780 / 1.190 | 1.037,79 € | [1.037,79 €][as33] |

Lo scambio tra F2 e F3 a parità di F1 e di consumo annuo (profili B e C) lascia identici sia la vendita Ecogreen sia il totale in graduatoria di 1.044,79 €. Accade lo stesso per il totale mostrato dal Portale per le tre offerte di mercato libero ForGreen, Illumia e Astea. ForGreen applica 84 €/anno e zero spread nel codice `014830ESVFL02XXSHTDF2726SDBAPNXX`. Il vincolo di adesione dell’offerta Prosumer va valutato separatamente per il singolo cliente. [Profili e totali osservati in graduatoria][ric2700]

Il profilo da 3.300 kWh verifica anche un venditore di mercato libero. Astea, codice `001046ESVFL01XXGIUE1AB2261261029`, espone 144 €/anno e uno spread di 0,045 €/kWh in F1 e in F23. Il preventivo conserva le componenti e i 3.300 kWh totali. La [ripartizione per fascia era visibile nel modulo dei risultati][ric3300]. Gli importi confrontati sono la vendita prima di eventuali sconti contabilizzati separatamente, rete, oneri, accise e IVA.

## Utilizzo nel comparatore

Per le offerte domestiche verificate basta associare il codice offerta alla corretta configurazione e all’indice applicato, usare le medie implicite dell’edizione e aggiungere le componenti contrattuali. Per la bioraria servono i kWh in F1 e i kWh complessivi in F23. F23 può essere misurata direttamente senza ipotizzare una ripartizione tra F2 e F3. Questa verifica riguarda il PUN applicato con le stesse condizioni durante l’anno. Altri indici, fasce personalizzate e periodi con formule diverse richiedono una verifica propria.

[Calcolo riproducibile in Python, senza dipendenze][script] · [Dettagli ufficiali esportati dal Portale][ev]

[a27]: evidenze/2026-11-30-fasce/A2A-2700.pdf
[a40]: evidenze/2026-11-30-fasce/A2A-4000.pdf
[g27]: evidenze/2026-11-30-fasce/AGESP-2700.pdf
[g40]: evidenze/2026-11-30-fasce/AGESP-4000.pdf
[bioa]: evidenze/2026-11-30-fasce/ecogreen-A.pdf
[biob]: evidenze/2026-11-30-fasce/ecogreen-B.pdf
[bioc]: evidenze/2026-11-30-fasce/ecogreen-C.pdf
[biod]: evidenze/2026-11-30-fasce/ecogreen-D.pdf
[fga]: evidenze/2026-11-30-fasce/forgreen-A.pdf
[fgd]: evidenze/2026-11-30-fasce/forgreen-D.pdf
[ric2700]: evidenze/2026-11-30-fasce/profili-2700.json
[e33]: evidenze/2026-11-30-fasce/Ecogreen-3300.pdf
[as33]: evidenze/2026-11-30-fasce/Astea-3300.pdf
[ric3300]: evidenze/2026-11-30-fasce/risultati-3300.json
[script]: evidenze/2026-11-30-fasce/verifica.py
[ev]: evidenze/2026-11-30-fasce
