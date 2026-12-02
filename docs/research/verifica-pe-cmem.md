# Come il Portale calcola le offerte PE e Cmem

Verifica del 2 dicembre 2026 su tutti i codici domestici a prezzo variabile con indice PE o Cmem già censiti il 30 novembre. I nodi XML di tutte e otto le offerte coincidono nelle due edizioni, dopo la lettura del namespace e la serializzazione con ElementTree. I preventivi sono stati prodotti il 2 dicembre, prima con profili di riferimento e poi cambiando consumi e fasce. Le voci «Vendita» riportate sotto sono prima delle imposte. I totali della graduatoria includono le imposte. [Catalogo luce](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_12/PO_Offerte_E_MLIBERO_20261202.xml) · [Catalogo gas](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_12/PO_Offerte_G_MLIBERO_20261202.xml)

## Luce · Energienove Massima Tutela Casa

Il contratto 027069ESVFL01XX0000000MTEC202612 prevede PE in F1 e lo stesso prezzo PE per F2 e F3, più 0,0065 €/kWh in entrambe le fasce e 84 €/anno. Le condizioni di sconto e di assistenza restano le stesse scambiando consumi F2 e F3. [Condizioni economiche, pp. 1–2](https://www.energienove.eu/wp-content/uploads/2026/10/4a-CTF-IV-TRIM-2026-domestiche-EE-MASSIMA-TUTELA-CASA.pdf)

Con una fornitura domestica residente a Roma, potenza 3 kW e 2.700 kWh/anno, il Portale ha restituito questi prezzi.

| kWh F1 | kWh F2 | kWh F3 | Vendita | Totale annuo del Portale |
|---:|---:|---:|---:|---:|
| 891 | 837 | 972 | 722,36 € | [1.064,40 €](evidenze/2026-12-02-pe-cmem/energienove-luce-standard.pdf) |
| 2.400 | 150 | 150 | 730,52 € | [1.073,37 €](evidenze/2026-12-02-pe-cmem/energienove-luce-f1.pdf) |
| 150 | 2.400 | 150 | 757,91 € | [1.103,50 €](evidenze/2026-12-02-pe-cmem/energienove-luce-f2.pdf) |
| 150 | 150 | 2.400 | 685,30 € | [1.023,63 €](evidenze/2026-12-02-pe-cmem/energienove-luce-f3.pdf) |

Le ultime due righe differiscono di 79,87 € lordi. Per contratto entrambe hanno 150 kWh al prezzo F1 e 2.550 kWh al prezzo F23. Le componenti di vendita osservate si riproducono al centesimo con la previsione PUN *trioraria* già misurata su altre offerte, senza detrarre lo sconto soci. Il calcolo usa 84 € fissi, 0,0065 + 0,016776 €/kWh di quota variabile e dispacciamento, e 1,1 volte il consumo per fascia moltiplicato per la relativa media PUN. Le tre prove sbilanciate sono controlli fuori calibrazione. Questo identifica una formula numericamente equivalente per questi profili. [Calibrazione indipendente delle tre fasce](https://github.com/TommyBez/la-mia-bolletta/blob/3902d263c653707a20d89961182eba2d5c6afe4c/docs/research/prezzi-forward.md)

**Inversione in graduatoria.** La scheda XML di Energienove classifica le fasce con codice 03 (F1, F2, F3), mentre il contratto stabilisce F1/F23. Sinergas Più Leggera Luce 24, codice 000753ESVFL11XXP0128PB3849261124, applica F1/F23 anche secondo le proprie condizioni. Nelle due ricerche complete senza filtro venditore, Sinergas resta a 1.083,67 €. Energienove passa da 19,83 € più cara a 60,04 € meno cara di Sinergas. Il solo scambio tra F2 e F3 inverte quindi l’ordine di due offerte i cui contratti trattano allo stesso modo i consumi scambiati. Almeno una delle due graduatorie è incompatibile con i contratti. [Estratti delle graduatorie e profili](evidenze/2026-12-02-pe-cmem/graduatorie-luce.json) · [Condizioni Sinergas, p. 1](https://www.sinergas.it/wp-content/uploads/2026/10/SINERGASSpA_P_EE_PlicoEE_PIU-LEGGERA-LUCE-24_000753ESVFL11XXP0128PB3849261124_202611161451.pdf#page=1)

### Controprova sulla Maggior Tutela

Nelle ricerche sul riferimento regolato, cliente vulnerabile residente a Roma, 3 kW e 2.700 kWh, il totale è 981,66 € con prevalenza F1 e 960,90 € sia con prevalenza F2 sia con prevalenza F3. Dalle prime due righe si separano i prezzi medi annui effettivi della PE per una fornitura bioraria. Sottraendo IVA al 10%, accise di 21,792 €, costi fissi di 136,4834 € e altre componenti variabili di 0,055343 €/kWh, risultano circa **0,217494 €/kWh in F1** e **0,209106 €/kWh in F23**. Su 891/837/972 kWh, esclusi dalla calibrazione, la previsione è 967,74 € lordi, come la riga ufficiale. La spesa prima delle imposte di 857,97 € coincide anche con il foglio ARERA di dicembre. La PE così isolata è il corrispettivo finale della materia energia sulla quantità prelevata. Include le perdite convenzionali, gli oneri finanziari e il funzionamento AU. Applicarlo direttamente ai kWh prelevati evita di ricontare le perdite. La prova su un ulteriore profilo da 1.500 kWh restituisce 596,62 €, come il Portale. [Script di verifica su tre profili indipendenti](evidenze/2026-12-02-pe-cmem/verifica-tutela-luce.py) Questi valori si riferiscono all'edizione controllata. [Osservazioni e dati per la riproduzione](evidenze/2026-12-02-pe-cmem/tutela-luce.json) [Stime ARERA](https://www.arera.it/dati-e-statistiche/dettaglio/it/dati/stimaspesa) · [Parametri luce del 2 dicembre](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/parametri/2026_12/PO_Parametri_E_20261202.csv) · [Componenti del trimestre AU, p. 3](https://www.acquirenteunico.it/sites/default/files/documenti/Maggior%20tutela%20bassa%20tensione%20Vulnerabili-%20Novembre_Usi%20Domestici_IV%20trim.pdf#page=3)

## Gas · sette offerte Cmem

Confronto fra due ricerche domestiche a Pescara. Alperia Gas Home Pure, indicizzata al PSV, è il controllo per ricavare il valore dello stesso indice per ciascun profilo. Le sedici schede ufficiali sono raccolte per città, uso e consumi nel [file dei preventivi gas](evidenze/2026-12-02-pe-cmem/preventivi-gas.zip).

| Offerta | Finale del codice | Quota annua XML | Maggiorazione XML €/Smc | Vendita a 1.000 Smc, riscaldamento | Vendita a 500 Smc, cottura |
|---|---|---:|---:|---:|---:|
| Entraco Gas BNI | ENCPSVA0699 | 72 € | 0,099 | 1.041,93 € | 527,03 € |
| Entraco Consumer Symple | ENCPSVA6050 | 72 € | 0,050 | 1.041,93 € | 527,03 € |
| Entraco Gas Exclusive | ENCPSVA0811 | 96 € | 0,114 | 1.065,93 € | 551,03 € |
| Entraco Star Minus | ENCPSVA0813 | 96 € | 0,134 | 1.065,93 € | 551,03 € |
| Entraco Star Minus | ENCPSVA0899 | 96 € | 0,124 | 1.065,93 € | 551,03 € |
| Entraco Consumer 1/Gas | ENCPSVA1010 | 120 € | 0,105 | 1.089,93 € | 575,03 € |
| Energienove Massima Tutela Gas Casa | MTGC202612 | 84 € | 0,095 | 1.123,58 € | 573,56 € |
| Alperia Gas Home Pure (controllo PSV) | 1111XVE | 90 € | 0,050 | 1.084,58 € | 557,06 € |

**Entraco.** Il Portale riproduce tutte e dodici le voci vendita con quota fissa + PSV + CCR. Dal controllo Alperia si ricavano 944,58 € e 442,06 € di PSV. Ponderando la CCR per profilo d'uso si ottengono rispettivamente circa 25,35 € e 12,97 €. A parità di quota fissa le offerte risultano quindi a pari prezzo, anche quando il venditore ha inserito nell'XML spread differenti. Lo sconto tutela è incondizionato e pari a zero in tutti e sei i casi. La formulazione SII della spesa per sconto sulla tutela gas prevede PSV e CCR, con sconto percentuale sulla loro somma o sconto per Smc alternativo. Lo spread del venditore compare nella distinta formula per offerte indicizzate ordinarie. [Regole SII v4.3, pp. 37–38](https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf#page=37)

A 1.000 Smc la graduatoria mostra Star Minus (0813) a 1.839,24 € e Consumer 1/Gas (1010) a 1.868,52 €. Applicando in aggiunta gli spread presenti nell'XML, la voce vendita diventerebbe 1.199,93 € per Star Minus e 1.194,93 € per Consumer 1/Gas, con un vantaggio di 5 € per quest'ultima. Le condizioni economiche Entraco per questi codici non sono state reperite. L'ordine del Portale e l'omissione degli spread dalla stima sono verificati. L'inversione rispetto a quanto pagherebbe il cliente dipende da quali spread si applichino per contratto.

**Energienove.** In entrambi i profili la voce vendita si riproduce con PSV + 84 €/anno + 0,095 €/Smc, senza CCR né sconto soci. Le condizioni del medesimo codice prevedono Cmem,m + 0,095 €/Smc e uno sconto di 0,03 €/Smc riservato ai soci. Distinguono anche uno sconto Smart di 5,40 €/anno e il servizio assistenza da 124 €/anno con possibili riduzioni. [Condizioni economiche, pp. 1–2](https://www.energienove.eu/wp-content/uploads/2026/10/4a-CTF-IV-TRIM-2026-domestiche-GN-MASSIMA-TUTELA-GAS-CASA.pdf)

## Conseguenze per l'importazione

- Per lo sconto tutela di tipologia 04 le regole richiedono condizione 00 (incondizionato). Unità 06 indica una percentuale. Per importi unitari sono previsti 03 per €/kWh e 04 per €/Smc. Verificare anche l'assenza del periodo di validità parziale. Le due offerte Energienove indicano 99, con descrizione «Soci». Si possono escludere dalla graduatoria già all'importazione. [Regole luce, pp. 21–22](https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf#page=21) · [Regole gas, p. 37](https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf#page=37)
- Per i sei record Entraco la combinazione osservata è Cmem, sconto tutela 0% e spread positivo in quota energia. La formula tutela non valorizza quello spread. Conservare il record originale, segnalare l'incompatibilità ed escluderlo dalla graduatoria fino alla verifica manuale. Uno sconto pari a zero, da solo, non giustifica l'esclusione.
- La previsione per la formula Cmem usa il PSV trimestrale del Portale e la CCR ponderati per i consumi di ciascun mese. La Cmem,m pubblicata da ARERA per la fatturazione è consuntiva. Nessuno dei sette casi verifica empiricamente uno sconto percentuale *positivo* e incondizionato. [Regolamento ARERA, art. 17.3](https://www.arera.it/fileadmin/allegati/docs/18/51-18_Allegato_A__valido_dall_1_aprile_2026.pdf#page=20) · [Cmem,m per la fatturazione](https://www.arera.it/area-operatori/prezzi-e-tariffe/valore-cmemm-vulnerabili)
