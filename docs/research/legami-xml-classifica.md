# Quali legami deve conservare l’import per consigliare il fornitore giusto

Il 3 dicembre 2026 abbiamo importato in un database SQLite temporaneo tutte le **1.823 offerte domestiche luce e 1.538 gas** dei due file del mercato libero. Rileggendo le tabelle abbiamo ricostruito ciascuna delle 3.361 schede con tutti i valori e i legami osservati. Le interrogazioni sul database mostrano tre effetti distinti sul risultato per il cliente. [XML luce](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_12/PO_Offerte_E_MLIBERO_20261203.xml) · [XML gas](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_12/PO_Offerte_G_MLIBERO_20261203.xml)

## Uno sconto appartiene al suo requisito

*TOP LUCE DOMESTICI 2* (`000852ESVFL02XXTOPLUCEDOMESTICI2`) è riservata ai clienti domestici provenienti dalla Maggior Tutela. Nel primo anno riconosce 50 € all’attivazione, 6 € per la bolletta elettronica e 6 € per la domiciliazione. Accetta anche il bollettino. Ogni riga sotto rappresenta lo stesso cliente ammissibile che cambia soltanto queste due preferenze.

| Bolletta | Pagamento | Sconto spettante nel primo anno |
|---|---|---:|
| Cartacea | Bollettino | 50 € |
| Digitale | Bollettino | 56 € |
| Cartacea | Addebito | 56 € |
| Digitale | Addebito | 62 € |

Il pagamento accettato è dichiarato a livello di offerta. Il requisito per ottenere lo sconto sta sotto il singolo nodo `Sconto`. Qui i tre codici sono rispettivamente `00`, `01` e `99` con descrizione `DOMICILIAZIONE`. Applicare tutti gli sconti a chi paga con bollettino e riceve la bolletta cartacea gli prometterebbe 12 € in più. Il calcolo applica le condizioni al profilo secondo la specifica del nostro comparatore. [Dizionario SII, pp. 60–62](https://siiportale.acquirenteunico.it/documents/11387888/11426817/Funzionamento+e+Specifiche+del+Processo+di+Trasmissione+Offerte+Mercato+Retail_v5.0.pdf/c7fb0256-ce8d-0977-3356-227cfaa91443#page=60)

## Perdere le fasce cambia il fornitore che arriva primo

Confronto fra due offerte luce fisse per un cliente domestico a Pescara che cambia venditore, 3 kW, bolletta digitale, addebito e avvio della fornitura a gennaio 2027. Nei dodici mesi consuma 600 kWh in F1, 450 in F2 e 1.950 in F3. Entrambe le finestre di adesione comprendono il 3 dicembre. I 3.000 kWh annui rispettano il limite di Casa Serena. Per ognuna calcoliamo materia energia e quota commerciale annua prima delle imposte. Entrambe indicano lo stesso codice di dispacciamento e nessuno sconto.

| Offerta | Prezzi applicati alle rispettive fasce | Controprova con F1 applicata a tutti i kWh |
|---|---:|---:|
| Gas Sales, Casa Serena Luce Web trioraria | **568,41 €** | 592,42 € |
| Octopus Fissa 24M monoraria | 580,20 € | **580,20 €** |

Gas Sales (`000788ESFFL01XXFWEBE07426X3X0000`) prevede 96 €/anno più 0,165473, 0,177749 e 0,150326 €/kWh rispettivamente nelle tre fasce. Le tre righe valide fino a dicembre 2028 coprono l’intero periodo della prova. Le righe ordinarie coprono eventuali intervalli scoperti. Octopus (`000129ESFML08XXXXOCTOFIXVIN24v08`) prevede 72 €/anno più 0,1694 €/kWh in ogni fascia. Abbiamo introdotto deliberatamente l’errore nella seconda colonna di importi per misurare l’effetto. Il confronto riguarda queste due offerte e le loro componenti commerciali. Non abbiamo interrogato la graduatoria del Portale per questa coppia. [Regole SII sulle fasce e sul prezzo ordinario, pp. 27–29](https://siiportale.acquirenteunico.it/documents/11387888/11426817/Funzionamento+e+Specifiche+del+Processo+di+Trasmissione+Offerte+Mercato+Retail_v5.0.pdf/c7fb0256-ce8d-0977-3356-227cfaa91443#page=27)

## Vendibilità singola e contraddizioni nell’XML

- **Solo in abbinamento.** 39 schede luce e 40 gas dichiarano `OFFERTA_SINGOLA=NO` pur senza un codice collegato nella propria scheda. Usare soltanto l’elenco degli abbinamenti farebbe passare queste 79 schede attraverso il filtro per la singola fornitura. Il SII consente che il rinvio compaia nell’offerta dual. Viceversa *Start Luce* (`026658ESVML01XX000000STARTLUCE26`) dichiara `SI` e riporta un codice gas. Può essere proposta anche da sola. [Specifica SII, pp. 23–24](https://siiportale.acquirenteunico.it/documents/11387888/11426817/Funzionamento+e+Specifiche+del+Processo+di+Trasmissione+Offerte+Mercato+Retail_v5.0.pdf/c7fb0256-ce8d-0977-3356-227cfaa91443#page=23)
- **Due indicazioni incompatibili sull’accesso.** Metamer *LUCE START* (`000670ESVFL57XXXXXXEELUCESTART24`) e *GAS START* (`000670GSVML57XXXXXGMGASSTART2024`) ammettono cambio venditore e voltura nei campi strutturati. La clausola «Limitazioni» di entrambe riserva l’offerta a nuova attivazione o riattivazione, anche se il venditore ha marcato quella stessa clausola come non limitante. L’import conserva operazione, indicatore e testo, così si può applicare la regola di esclusione per dubbio già concordata. Qui il contrasto è stato verificato leggendo i testi. [Regola sulle incoerenze](https://github.com/TommyBez/la-mia-bolletta/issues/6)
- **Prezzo fisso con indice valorizzato.** 13 offerte luce e 4 gas hanno sia `TIPO_OFFERTA=01` sia un `IDX_PREZZO_ENERGIA` compilato. La specifica vieta questa combinazione. Il conflitto è rilevabile con una query e ricade nel controllo delle offerte dubbie prima dell’ammissione. Deducendo il tipo di prezzo dalla sola presenza dell’indice si perderebbe la dichiarazione originale del venditore. [Tutti i 17 codici](evidenze/2026-12-03-legami-xml/fisse-con-indice.csv) · [Specifica SII v5, p. 22](https://siiportale.acquirenteunico.it/documents/11387888/11426817/Funzionamento+e+Specifiche+del+Processo+di+Trasmissione+Offerte+Mercato+Retail_v5.0.pdf/c7fb0256-ce8d-0977-3356-227cfaa91443#page=22)

## Riproduzione e portata della verifica

La matrice associa tutti i 94 percorsi XML osservati, compresa la radice della singola offerta, a tabella, colonna, padre e uso nel confronto. Per ciascuna fornitura riporta occorrenze, offerte interessate e massimo di ripetizioni sotto uno stesso padre. Ad esempio, le 1.943 sezioni sconto contengono 1.950 righe di importi. Le 6.738 componenti del venditore contengono 9.006 intervalli di prezzo. La matrice copre anche tutti i testi delle clausole e dei prodotti. Un tag come `VALIDO_FINO` ha significati diversi secondo il percorso. In `PrezziSconto` è un limite di consumo, in `IntervalloPrezzi/PeriodoValidita` è un mese di calendario. [Matrice dei campi](evidenze/2026-12-03-legami-xml/matrice.csv)

Scaricare i due XML collegati in apertura in una stessa directory. Nella directory degli script eseguire il comando seguente con Python 3 e la libreria standard.

```sh
python3 -B verifica.py DIRECTORY_XML DIRECTORY_RISULTATI
```

Il programma verifica le impronte SHA-256 dei file e seleziona `TIPO_CLIENTE=01`. Crea 31 tabelle in memoria con chiavi esterne. Confronta ogni scheda XML con la ricostruzione dalle sole tabelle, inclusi campi assenti e vuoti, decimali originali, zeri iniziali, testi, ripetizioni e ordine fra elementi dello stesso tipo. Il confronto ignora l’indentazione e l’ordine fra sezioni di tipo diverso. Controlla l’integrità delle chiavi esterne e applica ai dati riletti i casi descritti sopra con aritmetica decimale. [Verifica dell’importazione](evidenze/2026-12-03-legami-xml/verifica.py) · [Interrogazioni e controlli degli importi](evidenze/2026-12-03-legami-xml/casi.py)

La prova riguarda un’edizione reale e un modello di ricerca temporaneo. Campi opzionali del tracciato come il mese specifico di validità o il calendario settimanale personalizzato richiederanno una verifica quando saranno rappresentati. Il test misura la conservazione delle informazioni e il loro utilizzo nei casi indicati. L’accuratezza di Jev e dell’LLM sulle note e la verifica dell’importatore di produzione restano verifiche distinte.
