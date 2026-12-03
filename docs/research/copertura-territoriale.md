# Dove si può sottoscrivere un’offerta e come incide il comune sul gas

Verifica del 3 dicembre 2026 sui due XML del mercato libero domestico e sulle graduatorie pubbliche del Portale Offerte. La località di riferimento è il **comune della fornitura** indicato in bolletta. Un CAP può appartenere a più comuni. Per esempio, nella ricerca ufficiale il CAP 24010 restituisce 31 voci, fra cui Algua e Averara. [Risposte geografiche del Portale](evidenze/2026-12-03-territorio/geografia-portale.json)

## Dove il venditore propone l’offerta

Nell’elemento `offerta/ZoneOfferta` si possono ripetere `REGIONE`, `PROVINCIA` e `COMUNE`. Basta che il comune della fornitura rientri in **uno** dei territori elencati. I codici sono stringhe di 2, 3 e 6 cifre con eventuali zeri iniziali. L’assenza di zone indica l’intero territorio nazionale per la dichiarazione del venditore. Il SII può sostituire tutti i comuni di una provincia con la provincia stessa, tutte le province di una regione con la regione, e tutte le regioni con l’assenza di zone. [Specifiche SII v5.0, pp. 22 e 60](https://siiportale.acquirenteunico.it/documents/11387888/11426817/Funzionamento+e+Specifiche+del+Processo+di+Trasmissione+Offerte+Mercato+Retail_v5.0.pdf/c7fb0256-ce8d-0977-3356-227cfaa91443#page=22)

| XML domestico, `TIPO_CLIENTE=01` | Nodo assente | Nodo vuoto | Una o più zone | Totale |
|---|---:|---:|---:|---:|
| Luce | 1.640 | 15 | 168 | 1.823 |
| Gas | 1.297 | 10 | 231 | 1.538 |

Il conteggio precede i filtri di adesione. Conservare il nodo originale permette di distinguere una dichiarazione nazionale da un elenco presente con codici illeggibili o sconosciuti. [XML luce](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_12/PO_Offerte_E_MLIBERO_20261203.xml) · [XML gas](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_12/PO_Offerte_G_MLIBERO_20261203.xml)

### Prova nelle classifiche

*Reale Luce Domestica* (`000039ESVOL01XXREAE1002261261029`) e *Giusta Gas* (`000039GSVML01XXGIUG10B2261261029`) contengono esattamente tre valori. Le due offerte compaiono nelle stesse tre località.

| Comune della fornitura | Corrispondenza nell’XML | Esito nella graduatoria luce e in quella gas |
|---|---|---|
| Bologna | Regione Emilia-Romagna, `08` | Presente |
| Pesaro | Provincia di Pesaro e Urbino, `041` | Presente |
| Potenza Picena | Comune, `043043` | Presente |
| Recanati | Comune `043044`, nella stessa provincia di Potenza Picena | Assente |
| Roma e Pescara | Nessuna delle tre zone | Assente |

Abbiamo eseguito 12 ricerche, una per fornitura in ciascuno dei sei comuni, cambiando solo la località. Offerte variabili, cliente domestico non vulnerabile, nessun filtro venditore. Per la luce, residente con 3 kW e 2.700 kWh/anno (891 F1, 837 F2, 972 F3). Per il gas, riscaldamento, 1.000 Smc/anno e contatore di gruppo 1. La ricerca diretta per codice ha confermato separatamente gli otto esiti di Bologna, Pesaro, Potenza Picena e Recanati. [Parametri delle ricerche, impronte delle risposte ed esiti](evidenze/2026-12-03-territorio/riscontri-portale.json)

Per misurare il filtro abbiamo selezionato i codici domestici dell’XML trovati in almeno una graduatoria della propria fornitura. Per i **154 codici con il nodo, anche vuoto**, il confronto tra comuni previsti e comuni osservati coincide in **924 casi su 924**. I **1.910 codici con nodo assente** compaiono in tutti e sei i comuni, per un totale di 11.460 presenze. Il campione consente di verificare la disponibilità geografica di queste offerte a parità di profilo. Le offerte assenti da tutte le ricerche e le altre località restano fuori dalla misura. [Luce con nodo](evidenze/2026-12-03-territorio/verifica-codici-E.csv) · [Gas con nodo](evidenze/2026-12-03-territorio/verifica-codici-G.csv) · [Luce senza nodo](evidenze/2026-12-03-territorio/assenza-zona-E.csv) · [Gas senza nodo](evidenze/2026-12-03-territorio/assenza-zona-G.csv)

### Eccezioni che cambiano il risultato per il cliente

**Il Portale verifica anche la fornitura disponibile per il comune.** Il servizio geografico del modulo pubblico espone due indicatori distinti. A Cagliari, Sassari e Olbia il servizio consente la ricerca luce ed esclude il gas. A Lampedusa e Linosa esclude entrambe le ricerche. Questi indicatori descrivono il perimetro del comparatore. Per verificare la presenza di distributori esiste anche l’anagrafica territoriale ARERA. [Risposte del servizio](evidenze/2026-12-03-territorio/geografia-portale.json) · [Modulo del Portale](https://www.ilportaleofferte.it/portaleOfferte/resources/static/js/confrontaOfferte.js) · [Anagrafica ARERA](https://www.arera.it/area-operatori/ricerca-operatori)

**I codici cambiano nel tempo.** Nell’edizione esaminata, 13 offerte luce e 13 gas contengono almeno un codice territoriale storico. Per Aggius l’ISTAT documenta il passaggio da `090001` a `113001`. Il raccordo conserva il medesimo territorio. Diverso il caso delle offerte *PiuControllo Active Casa Luce Small SL* (`000502ESVFL01XXPNPCCLS0611260200`) e *Active Casa Gas Medium* (`000502GSVML01XXPNPCCGM0611260000`). Entrambe elencano fra le località ammesse l’ex Vighizzolo d’Este, mentre l’ex Carceri resta fuori. Dal 2024 i due territori formano Santa Caterina d’Este. Estendere automaticamente queste offerte all’intero comune includerebbe anche Carceri. [Elenco e variazioni ISTAT](https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/) · [Raccordo Sardegna, ISTAT](https://www.istat.it/wp-content/uploads/2024/09/Codici-statistici-e-denominazioni-delle-unita-amministrative-della-Sardegna.zip) · [Atto del Comune di Santa Caterina d’Este](https://www.comune.santacaterinadeste.pd.it/novita/avviso-pubblico-2/)

Per l’import, conservare livello, codice originale e data dell’edizione. Applicare i raccordi ISTAT con la rispettiva validità. Se una fusione dà un territorio coperto solo in parte e la bolletta identifica soltanto il comune attuale, la disponibilità per quella ricerca rimane indeterminata. Una zona storica irrisolta conserva il suo perimetro di dubbio. Un’altra regione o provincia esplicitamente ammessa continua a fornire una corrispondenza certa.

## Quali dati territoriali servono al prezzo del gas

| Informazione da associare al comune della fornitura | Come si usa |
|---|---|
| Ambito tariffario di rete | Seleziona le componenti di distribuzione dell’edizione, insieme a classe del contatore e scaglione. Nel CSV del 3 dicembre, la quota fissa `tau1_cc1` vale 69,60 €/anno nell’ambito 2 (Belluno) e 67,78 €/anno nell’ambito 4 (Pescara). |
| Zona climatica e uso del gas | Con riscaldamento il Portale distribuisce gli Smc annui sui mesi secondo il profilo della zona e dell’anno termico. Per sola cottura e acqua calda usa un profilo comune. La ripartizione incide sulla spesa di vendita quando i prezzi cambiano nel corso dell’anno. |
| Territorio fiscale e aliquote in vigore | L’accisa nazionale dipende dagli scaglioni e dall’appartenenza ai territori ex Cassa del Mezzogiorno. Per l’addizionale regionale contano le regole locali. Ad esempio, in Abruzzo esistono aliquote agevolate per le zone climatiche E e F. Il CSV riporta le aliquote IVA, mentre le aliquote di accisa e addizionale vanno acquisite separatamente. |

Fonti per rete e profili. Le regole SII elencano sei ambiti per il calcolo del Portale e pubblicano i profili mensili dell’anno termico. ARERA contempla anche un ambito Sardegna. Un ambito aggiuntivo richiede i suoi parametri specifici. Le zone climatiche comunali si ricavano dall’allegato A del D.P.R. 412/1993, da raccordare alle variazioni comunali successive. [Regole SII v4.3, pp. 32–35](https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf#page=32) · [Profili mensili, p. 45](https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf#page=45) · [CSV gas del 3 dicembre](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/parametri/2026_12/PO_Parametri_G_20261203.csv) · [Ambiti ARERA](https://www.arera.it/area-operatori/prezzi-e-tariffe/tariffe-di-distribuzione-misura-oneri-generali) · [Allegato A, classificazione climatica](https://def.giustiziatributaria.gov.it/DocTribFrontend/getAttoNormativoDetail.do?ACTION=getArticolo&articolo=Allegato+A&codiceOrdinamento=60A+++++0000000&id=%7B0E4DC3BD-3B00-45E2-9CA6-B4DECB631C36%7D)

Fonti fiscali. ADM pubblica le aliquote nazionali e le Regioni disciplinano le addizionali. La delimitazione storica comprende anche porzioni di comuni. Per queste serve una corrispondenza territoriale più precisa del solo nome della regione. La verifica ha individuato fonti e casi riproducibili. Resta da validare la copertura nazionale delle eccezioni comunali per una stima comprensiva di imposte. [Aliquote ADM](https://www.adm.gov.it/portale/documents/20182/43975520/Aliquote%2Bnazionali%2B%2Baggiornamento%2Bal%2B18%2Bsettembre%2B2026.pdf/059466a2-2c62-b667-6dd8-9474d215f88a#page=4) · [Territori ex Cassa, art. 1](https://def.finanze.it/DocTribFrontend/getAttoNormativoDetail.do?ACTION=getArticolo&articolo=Articolo+1&codiceOrdinamento=200000100000000&id=%7B09F49C4B-089D-4756-87BD-4D15FAA7A4AD%7D) · [Regione Abruzzo](https://www.regione.abruzzo.it/argomenti/bilanci-tributi-e-tasse/tributi-e-tasse-regionali/altri-tributi/addizionale-regionale-all-accisa-sul-gas-naturale)

**Riscontro sul prezzo.** Il 30 novembre 2026, per *Casa Web Gas Variabile PO* (`014850GSVML01XX000CECREGA2611DGV`), il Portale stima 1.741,01 € a Belluno e 1.844,85 € a Napoli. Stesso giorno, stesso codice, famiglia con riscaldamento, 1.000 Smc e contatore di gruppo 1. Della differenza annua di 103,84 €, 9,28 € riguardano la sola vendita del gas (1.085,47 € e 1.094,75 €). La differenza residua comprende rete, oneri e imposte. [Dettaglio Belluno](https://github.com/TommyBez/la-mia-bolletta/blob/3902d263c653707a20d89961182eba2d5c6afe4c/docs/research/evidenze/2026-11-30-forward/forwardgas-Belluno-riscaldamento.json) · [Dettaglio Napoli](https://github.com/TommyBez/la-mia-bolletta/blob/3902d263c653707a20d89961182eba2d5c6afe4c/docs/research/evidenze/2026-11-30-forward/forwardgas-Napoli-riscaldamento.json)

### Identificazione dell’edizione

| File del 3 dicembre 2026 | SHA-256 |
|---|---|
| XML offerte luce ML | `576515baec6c231818005471f92122de3dafe81958ce995e4dbe2d0d0fe6e5d2` |
| XML offerte gas ML | `c6d139c7f1e1dac7a38aeedf5cb3d0e2d8bb6e94cf8bfa2656136a6c5c2e3093` |
| CSV parametri gas ML | `961f3013002f5dd0a06432d2cd868255e2d423aeda6baa1239190c8af1c3c643` |
