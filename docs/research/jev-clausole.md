# Individuazione di clausole negli open data del Portale Offerte

L'esperimento verifica se un filtro Jev può ridurre le offerte da sottoporre a un LLM senza perdere vincoli che possono cambiare la scelta di una famiglia. Misura separatamente il riconoscimento dei requisiti e il conflitto tra una clausola e uno sconto classificato incondizionato. La verifica dei prezzi applicati o delle posizioni in graduatoria richiede ulteriori riscontri.

## Prova principale con Jev e GPT-5.4 mini

Il gateway del progetto ha eseguito Jev 1.14.0 sulle 36 offerte. Ha inoltrato 25 offerte a GPT-5.4 mini, una richiesta per codice. Solo dopo il completamento del secondo stadio abbiamo usato lo stesso LLM sulle 11 escluse, con lo stesso prompt, per misurare l'effetto del filtro. Tutte le chiamate sono riuscite. Quattro delle 36 offerte sono controlli scelti a mano, i cui risultati sono riportati separatamente.

| Risultato sulle 32 offerte estratte | Jev e GPT-5.4 mini | GPT-5.4 mini su tutte |
|---|---:|---:|
| Chiamate al modello di estrazione | 21 | 32 |
| Offerte con almeno una clausola pertinente effettivamente individuata e citata | 12 su 15 | 12 su 15 |
| Offerte prive di clausole pertinenti ma segnalate | 1 su 17 | 2 su 17 |
| Nodi sconto con requisito individuato, citazione letterale e target corretto | 16 su 19 | 16 su 19 |
| Nodi 00 incoerenti riconosciuti | 1 su 1 | 1 su 1 |
| Costi registrati, filtro compreso ove usato | 0,047676246 USD | 0,058602750 USD |

Sul campione il filtro ha risparmiato il 34,4% delle chiamate al secondo modello e il 18,6% del costo complessivo rispetto all'uso del solo GPT-5.4 mini. Il costo effettivo di tutto l'esperimento API, compresi i quattro controlli e l'audit degli scartati, è 0,068893302 USD. Gli impieghi degli agenti Codex per il riferimento e il controllo aggiuntivo sono esterni a questi costi.

La distinzione fra trovare una clausola e produrre testo su un'offerta conta. Nel controllo senza filtro GPT-5.4 mini produce una citazione letterale su Gasway (R17), ma riporta il controllo di affidabilità creditizia e manca la polizza addebitata. L'intersezione meccanica per ID in [metriche-api.json][api-metrics] conta quell'ID come positivo; la metrica `clausola_pertinente_identificata` lo esclude in base al [controllo sul contenuto](evidenze/2026-11-30-jev/verifica-contenuto-api.json). Nella cascata Jev scarta già R17.

**Altri due casi mancati.** Per SUPERDINAMICO GAS CASA (R07) l'LLM comprende che lo sconto richiede il RID, ma fonde due passaggi e produce una citazione non presente letteralmente. Il controllo la respinge. Per GAS CASA SPRINT2 (R33), che Jev inoltra, GPT-5.4 mini restituisce un elenco vuoto malgrado i nodi dedicati a fattura via mail e presentazione di un amico. L'unica offerta negativa segnalata dalla cascata (R15) riguarda la permanenza in fornitura nel mese di maturazione, esclusa dal perimetro della prova.

**Riscontro positivo emerso dal campione.** Newtec (R19) pubblica con codice 00 lo sconto associato alla connettività. La nota lo subordina esplicitamente alla connessione attiva nel mese di fatturazione. La cascata ha associato la frase allo sconto corretto. Il risultato dimostra l'incoerenza nell'XML; per questo codice non è stata verificata un'inversione di classifica sul Portale.

**Quattro controlli aggiunti a mano.** La cascata ha trovato le clausole in tutti e quattro, inclusi i pannelli Plenitude. Ha segnalato tutti e tre i nodi 00 effettivamente in conflitto: uno Argos Flex 40 e due WINDTRE. Su Argos Flex Store ha letto correttamente il requisito SEPA, ma ha usato l'etichetta «Bonus 1» invece dell'identificatore «Sconto 1». Le due clausole WINDTRE sono state etichettate come bonus generici, pur nominando correttamente il requisito telefonia o assicurazione. Riconoscere un conflitto non basta per ricostruire ogni dettaglio utile al calcolo. Su 35 estrazioni grezze complessive, una è stata scartata per citazione non letterale.

**Implicazione per il prodotto.** Jev è utile per dare priorità all'analisi. Lasciar passare automaticamente un'offerta dopo un esito negativo ha già perso un costo associato alla fornitura. Il successivo test su offerte nuove può verificare un percorso che inoltri sempre i prodotti aggiuntivi con addebito e faccia selezionare all'LLM identificatori e passaggi originali per ciascuno sconto.

[Richieste, risposte e consumi API][receipts] · [Estrazioni di GPT-5.4 mini][api-result] · [Metriche per offerta e nodo sconto][api-metrics]

## Campione e riferimento

Il [campione congelato][sample] contiene 32 offerte domestiche ML estratte dai cataloghi del 30 novembre 2026 e quattro controlli positivi per la presenza di clausole. Tra i 32 codici estratti, 16 sono luce e 16 gas. In ciascuna fornitura, otto codici hanno almeno un nodo sconto e otto ne sono privi. La selezione dipende dall'hash del codice con seme fisso. Due codici Tea Zen Gas, per esempio, contengono descrizioni simili. Il campione misura il comportamento per codice offerta e sovracampiona le offerte con sconti rispetto alla loro frequenza in catalogo. [XML luce][luce] · [XML gas][gas] · [Criteri e metodo][protocollo]

Il riferimento è una lettura indipendente delle 36 offerte tramite GPT-6.2 Astra, con accesso alle codifiche e senza vedere le previsioni. Nel controllo aggiuntivo un altro agente dello stesso modello ha ricevuto soltanto ID e testi per l'estrazione. Nella prova principale l'estrattore è GPT-5.4 mini e riceve un'offerta alla volta. Le misure indicano l'accordo con questo riferimento. Errori condivisi tra i due agenti rimangono possibili. Le categorie riguardano sconti commerciali con requisiti e prodotti o servizi collegati. Ogni citazione viene controllata come sottostringa esatta del record prima di accettare la relativa estrazione. Gli importi delle clausole e l'applicabilità contrattuale non sono stati validati sistematicamente.

## Controllo aggiuntivo con GPT-6.2 Astra senza filtro

| Unità di misura sulle 32 offerte estratte | Rilevate su presenti | Falsi positivi | Negativi corretti |
|---|---:|---:|---:|
| Offerte con almeno una clausola pertinente | 14/15 | 0 | 17 |
| Singoli nodi Sconto con requisito nel testo | 19/19 | 0 | 10 |
| Offerte con un prodotto richiesto per aderire | 2/3 | 0 | 29 |
| Nodi Sconto con codice 00 in conflitto con le note | 1/1 | 0 | 7 |

Le metriche per offerta premiano il ritrovamento di almeno una clausola. Le metriche per sconto verificano l'associazione al singolo nodo; non misurano la completezza di ogni dettaglio estratto. R26, per esempio, contiene anche un buono regalo promozionale che il riferimento ha elencato e l'estrattore ha omesso. Il perimetro del suo impatto sul costo annuo va considerato separatamente.

- **Newtec, R19.** L'offerta richiede una connessione allo stesso indirizzo. Il testo subordina lo sconto alla connessione attiva nel mese di fatturazione, mentre il primo nodo sconto reca il codice 00. L'estrattore ha collegato la nota contrattuale al bonus corretto. È un caso emerso dal campione estratto.
- **Gasway DUAL GAS FIX ASSISTENZA, R17.** Il riferimento considera vincolante la polizza perché il venditore dichiara che addebiterà 20 € di pratica e 3 € al mese, prima dell'IVA. Il testo non usa la parola «obbligatoria». L'estrattore ha restituito una lista vuota. L'interpretazione del requisito di adesione deriva dalla formulazione dell'addebito nel record XML e va distinta dalla verifica delle condizioni contrattuali.
- **Semplice Gas e Luce, R32.** L'estrattore ha collegato la sottoscrizione della fornitura all'acquisto iniziale di Logicard Casa da 168 €/anno oltre IVA e ha distinto i due sconti per addebito e per fattura elettronica.

Nei quattro controlli aggiunti, il solo LLM ha riconosciuto una clausola in tutti i record e l'acquisto contestuale dei pannelli Plenitude. Ha individuato due delle tre voci con codice 00 incoerente, con zero falsi positivi. Per WINDTRE 50 SPECIAL il requisito di telefonia o assicurazione era riportato su due sconti distinti. L'estrattore ha agganciato la clausola al primo, perdendo il secondo. I due importi hanno basi diverse, quota fissa e corrispettivo sul consumo. Quindi un controllo per sola offerta avrebbe nascosto l'errore.

[Annotazioni di riferimento][reference] · [Estrazioni con citazioni][extraction] · [Metriche con ID dei casi][metriche]

## Risultato del primo passaggio Jev

Jev ha ricevuto tutte e 36 le offerte. Sulle sole 32 estratte ha promosso 21 record: 14 con clausole pertinenti e sette senza, secondo il riferimento. Gli undici scarti comprendono dieci negativi e un positivo. Pertanto il filtro risparmia 11 chiamate su 32 (34,4%) a costo di perdere una delle 15 offerte pertinenti (richiamo 93,3%). I quattro controlli mirati passano tutti. I sette falsi positivi del filtro comportano semplicemente una chiamata aggiuntiva all'estrattore.

Nel record Gasway R17, la probabilità Jev per il requisito di prodotto è 0,24, appena sotto la soglia 0,25. Newtec R19 riceve 0,97 sulla stessa domanda. Abbassare la soglia dopo aver osservato R17 non costituisce una validazione su nuove offerte. Le ricevute indicano il provider TypeSafe per tutte le 36 chiamate e un costo complessivo del filtro di 0,001576302 USD (37.531 token in ingresso). [Risposte effettive per ID](evidenze/2026-11-30-jev/jev.json)

## Impostazioni del primo passaggio

Il [programma del primo passaggio][jev] prepara una richiesta al modello TypeSafe `jev-1.14.0` per ogni offerta. Le due domande valutano la presenza di un requisito sul bonus e quella di un prodotto o servizio distinto necessario all'adesione o allo sconto. La soglia è stata fissata a 0,25 prima dell'esecuzione. Basta raggiungerla su una delle due domande per inoltrare il record. Il secondo modello vede il testo italiano e i singoli blocchi sconto. Per il confronto con l'estrattore senza filtro abbiamo raccolto le sue risposte sull'intero campione. [API TypeSafe compatibile tramite Vercel](https://vercel.com/changelog/ai-gateway-now-supports-typesafe-clients-and-http-api-for-jev)

## Riproduzione

I programmi di campionamento, filtro e valutazione usano Python 3.10 o successivo e la libreria standard. Il secondo stadio usa Node 22 o successivo. Da questa [cartella][ev], i comandi seguenti verificano il campione, eseguono il filtro con le credenziali Vercel AI Gateway fornite tramite ambiente e ricalcolano le metriche. La prima riga è facoltativa se si usa direttamente il JSON congelato. Il campione ha SHA-256 `18226b38b72f06ba4f2f000c0ca472db6203c37fe3401bfaffeb30415f26a6fc`. Le risposte LLM sono conservate per permettere di ricalcolare i risultati senza una nuova generazione.

```sh
python3 sample.py /percorso/PO_Offerte_E_MLIBERO_20261130.xml /percorso/PO_Offerte_G_MLIBERO_20261130.xml
python3 jev.py
python3 evaluate.py --extraction estrazioni-api.json
```

[luce]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml
[gas]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_G_MLIBERO_20261130.xml
[ev]: evidenze/2026-11-30-jev
[sample]: evidenze/2026-11-30-jev/sample.json
[protocollo]: evidenze/2026-11-30-jev/protocollo.md
[reference]: evidenze/2026-11-30-jev/reference.json
[extraction]: evidenze/2026-11-30-jev/extraction.json
[metriche]: evidenze/2026-11-30-jev/metriche.json
[jev]: evidenze/2026-11-30-jev/jev.py

Per una nuova esecuzione API, usare una copia dei programmi e del campione senza i precedenti checkpoint. Dalla radice del progetto Vercel collegato, eseguire `node /percorso/estrai.mjs` e al termine `node /percorso/estrai.mjs --audit`. Il programma richiede una credenziale OIDC development del progetto. I file congelati permettono di ricalcolare le metriche con il solo Python, senza credenziali.

[receipts]: evidenze/2026-11-30-jev/api-usage.json
[api-result]: evidenze/2026-11-30-jev/estrazioni-api.json
[api-metrics]: evidenze/2026-11-30-jev/metriche-api.json
