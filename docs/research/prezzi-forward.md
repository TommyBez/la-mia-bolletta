# Quali forward del Portale si ricavano da preventivi pubblici?

Prova del 30 novembre 2026, offerte domestiche esistenti, simulazioni anonime. È possibile ricavare i quattro valori trimestrali impliciti del PSV e tre valori elettrici annuali distinti per fascia per una tariffa trioraria. Le due ricostruzioni hanno gradi di libertà diversi. I numeri sono approssimazioni ottenute da importi arrotondati al centesimo.

## Qual è la fonte

Acquirente Unico distribuisce agli operatori SII i riferimenti per la stima, nella sezione Trasmissione Offerte di Mercato. Il periodo è costituito dal trimestre solare della consultazione e dai tre successivi. La periodicità dell’indice in bolletta può essere mensile anche quando il parametro usato per la simulazione è trimestrale. Il 30 novembre il periodo di calcolo è ottobre 2026–settembre 2027. La gara G01329 per la definizione e il calcolo dei parametri forward elettrici è stata aggiudicata il 3 agosto 2026 a Ne Nomisma Energia S.r.l. L’avviso riguarda la luce. L’accesso alla stessa serie completa e i diritti di utilizzo per un comparatore indipendente restano da accertare con AU o con il fornitore. [Regole SII v4.3, §5][sii] · [Specifica v4.6, p. 51][spec] · [Regolamento, artt. 13 e 17][reg] · [Avviso di aggiudicazione][gara] · [Contatti AU][contatti]

## Luce: tre ricerche e due preventivi di controllo

Pescara, residente, 3 kW, 2.700 kWh annui. Per SuperPromoWeb Black Friday 2026, codice `034939ESVFL01XXDWSUPERWEW1126W1X`, cambiamo soltanto la ripartizione tra fasce. Dal dettaglio usiamo la voce «Vendita di energia elettrica», prima degli sconti esposti separatamente, della rete e delle imposte. La ripartizione è stata letta dal modulo della ricerca. Il PDF esportato riporta il totale annuo dei kWh.

| kWh in F1 | kWh in F2 | kWh in F3 | Vendita | Totale annuo |
|---:|---:|---:|---:|---:|
| 2.400 | 150 | 150 | 763,82 € | [978,00 €][f1] |
| 150 | 2.400 | 150 | 791,21 € | [1.008,13 €][f2] |
| 150 | 150 | 2.400 | 718,60 € | [928,26 €][f3] |

Ogni riga fornisce un’equazione. Dal prezzo di vendita togliamo 120 € di quota fissa e 0,022276 €/kWh (0,005500 di vendita e 0,016776 di dispacciamento). Il residuo è 1,1 volte la somma dei consumi delle tre fasce moltiplicati per i tre prezzi ignoti. La maggiorazione per perdite di rete è esplicitata nella scheda. Il sistema ha rango tre. Si ottengono **196,924 €/MWh in F1, 207,990 in F2 e 178,653 in F3**, prima delle perdite. Variando un solo volume totale e mantenendo invariate le percentuali si otterrebbe una sola media ponderata. [Scheda e componenti][f1]

| Controllo escluso dalla calibrazione | Vendita calcolata | Vendita osservata |
|---|---:|---:|
| 891 / 837 / 972 kWh | 755,6627 € | [755,66 €][c2700] |
| 1.056 / 992 / 1.152 kWh | 873,3780 € | [873,38 €][c3200] |

Per la combinazione standard 33/31/36 la media è circa **193,78 €/MWh**. Un ulteriore controllo su 720/900/1.080 kWh ha restituito 967,48 € lordi nella pagina risultati, coerenti con la previsione ottenuta mantenendo le altre voci del profilo da 2.700 kWh. In alcune prove, modificando ripetutamente le fasce dalla lista dei risultati, il Portale riproponeva lo stesso importo. Abbiamo ripetuto la prova F3 e il controllo misto partendo da una nuova ricerca. I PDF in tabella e i due controlli a consumi standard sono i riferimenti conservati.

**Che cosa basta al comparatore.** Le tre medie sono sufficienti per la componente indicizzata di un’offerta trioraria che applica l’indice allo stesso modo per tutto l’anno con i pesi stagionali del Portale. La [verifica delle monorarie e biorarie](forward-luce-monorarie-biorarie.md) documenta le calibrazioni F0 e F23 e i controlli su altri venditori. Il modello non si estende automaticamente a offerte miste o a clienti con pesi mensili personalizzati.

**Perché i singoli trimestri restano indeterminati.** Per la stessa fascia, aumentare il primo trimestre di 10 €/MWh e diminuire di 10 €/MWh il secondo lascia invariata la media dei quattro e tutti i preventivi annuali con gli stessi pesi trimestrali. Cambiare i kWh per fascia aumenta il rango tra fasce, ma lascia immutati i pesi nel tempo. Per la matrice completa luce servirebbero dati diretti o offerte con esposizioni trimestrali effettivamente diverse. Nel file domestico del mercato libero esaminato non è emersa una serie di offerte sufficiente da questo punto di vista. [Regole SII, §§3.1 e 3.4][sii] · [Archivio luce][xml]

## Gas: i profili d’uso distinguono i quattro trimestri

Per *Casa Web Gas Variabile PO*, codice `014850GSVML01XX000CECREGA2611DGV`, la voce vendita per 1.000 Smc comprende 96 € annui di quota fissa, 49,50 € di spread e il PSV. La specifica SII fornisce i consumi mensili percentuali per uso e zona climatica. Sommando i mesi a gruppi di tre si ottengono i coefficienti delle quattro equazioni. [Profili ufficiali, p. 45][sii] · [Estratti delle schede e dati di riproduzione][prove]

| Profilo da 1.000 Smc | Vendita sul Portale | PSV ponderato implicito |
|---|---:|---:|
| Palermo, riscaldamento | 1.101,98 € | 0,95648 €/Smc |
| Roma, riscaldamento | 1.090,08 € | 0,94458 €/Smc |
| Milano, riscaldamento | 1.094,90 € | 0,94940 €/Smc |
| Bologna, cottura | 1.029,62 € | 0,88412 €/Smc |

Le quattro righe sono indipendenti. Il risultato di quattro ricerche e quello ricavato separatamente dal foglio ARERA sono riportati nello stesso ordine cronologico. Le ultime cifre dipendono dall’arrotondamento dei prezzi di partenza.

| Trimestre | Sonda sul Portale, €/Smc | Stima su 36 celle ARERA, €/Smc |
|---|---:|---:|
| IV 2026 | 0,965119 | 0,965124 |
| I 2027 | 0,953311 | 0,953311 |
| II 2027 | 0,766102 | 0,766003 |
| III 2027 | 0,727208 | 0,727308 |

**Controlli sul Portale esclusi dal calcolo.** Per il riscaldamento a Napoli, la curva delle quattro sonde stima 1.094,76 € di vendita contro 1.094,75 € osservati. A Belluno il valore stimato e quello osservato coincidono a 1.085,47 €. Il massimo scarto assoluto prima di arrotondare le previsioni è di 0,0052 €. Le sei interrogazioni riguardano la medesima offerta nella stessa data. [Dettaglio esportato a Belluno](evidenze/2026-11-30-forward/forwardgas-Belluno-riscaldamento.pdf) · [Script di triangolazione per entrambe le forniture](evidenze/2026-11-30-forward/triangolazione.py)

**Prova indipendente con dati pubblici.** Nel foglio ARERA «dicembre 2026» si ricavano i quattro prezzi dalle celle B8, B12, E12 e F12, sottraendo le altre componenti con i parametri tariffari applicabili e la componente CCR del TIVG. Lo scarto massimo sulle **32 celle lasciate fuori da questa calibrazione è 0,00752 € di spesa annua**. L’ultima colonna della tabella utilizza invece tutte e 36 le celle per ridurre l’effetto degli arrotondamenti. Per Pescara, profilo riscaldamento, si ottiene una componente PSV di circa 944,58 € a 1.000 Smc, coerente anche con le precedenti esportazioni per Alperia e Metamer. Questo risultato riguarda il PSV. Altri indici come il TTF richiedono verifiche proprie. [Foglio ARERA][arera-g] · [Parametri gas del 30 novembre][param] · [TIVG, tabella 1][tivg] · [PDF Alperia][alperia]

Con Python, NumPy e openpyxl, nella [cartella delle prove][prove] eseguire:

```sh
python triangolazione.py
python ricostruisci-psv-arera.py Stima_spesa_annua_tutela_vulnerabilita.xlsx PO_Parametri_G_20261130.csv
```

Il programma usa i parametri, le righe e gli scaglioni di queste edizioni. Il foglio ARERA è conservato per la verifica poiché il file pubblicato allo stesso URL cambia nel tempo. Le sue impronte SHA-256 e quelle del CSV sono rispettivamente `d164b0c9f98e49f33c3e4bf158637b05c603cec90981f785638118a18a5d7472` e `961f3013002f5dd0a06432d2cd868255e2d423aeda6baa1239190c8af1c3c643`. [Archivio locale][prove]

## Come scegliere l’edizione

La riga Maggior Tutela mostrata il 30 novembre per 2.700 e 3.200 kWh coincide al centesimo con il foglio elettrico ARERA «dicembre 2026», pubblicato il 19 novembre. A 3.200 kWh sono 1.139,68 € lordi, rispetto a 1.111,46 € nell’edizione precedente. È un riscontro sul riferimento regolato. Il controllo sulle offerte del mercato libero è quello descritto sopra. [Archivio ARERA delle stime][arera] · [Graduatoria con il riferimento di tutela][graduatoria]

Enjoy pubblica una tabella di forward attribuita ad Acquirente Unico. Il 30 novembre la pagina mostrava «nov-26». Per la luce, pesando i valori di quella tabella al 33/31/36 si ottengono 186,41 €/MWh, contro i 193,78 impliciti nel Portale. Per il gas di novembre i quattro numeri corrispondono approssimativamente a quelli ricavati dal foglio ARERA omonimo quando si ruotano le intestazioni di un trimestre. Usandoli nell’ordine stampato si ottiene 0,80896 €/Smc per il riscaldamento in zona D anziché 0,91614. Prima di adottare una fonte servono un confronto sull’edizione effettiva e un profilo escluso dalla calibrazione. [Tabella del venditore][enjoy] · [Foglio ARERA][arera-g]

[f1]: evidenze/2026-11-30-forward/luce-F1-prevalente.pdf
[f2]: evidenze/2026-11-30-forward/luce-F2-prevalente.pdf
[f3]: evidenze/2026-11-30-forward/luce-F3-prevalente.pdf
[c2700]: evidenze/2026-11-30-forward/controllo-luce-2700.pdf
[c3200]: https://github.com/TommyBez/la-mia-bolletta/blob/8e40aec/docs/research/evidenze/2026-11-30-luce/3200-Enjoy.pdf
[prove]: evidenze/2026-11-30-forward
[alperia]: https://github.com/TommyBez/la-mia-bolletta/blob/d536881/docs/research/evidenze/2026-11-30-pescara/Alperia.pdf
[graduatoria]: https://github.com/TommyBez/la-mia-bolletta/blob/8e40aec/docs/research/evidenze/2026-11-30-luce/3200-graduatoria.png
[sii]: https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf
[spec]: https://siiportale.acquirenteunico.it/documents/11387888/11426823/Specifiche+Tecniche_Trasmissione+Offerte+Mercato+Retail_v4.6.pdf/dd114e23-dd36-e5fb-e462-332df8a18442#page=51
[gara]: https://gareappalti.acquirenteunico.it/PortaleAppalti/do/FrontEnd/DocDig/downloadDocumentoPubblico.action?codice=G01329&id=3304&idprg=
[reg]: https://www.arera.it/fileadmin/allegati/docs/18/51-18_Allegato_A__valido_dall_1_aprile_2026.pdf#page=20
[contatti]: https://www.acquirenteunico.it/contatti
[param]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/parametri/2026_11/PO_Parametri_G_20261130.csv
[tivg]: https://www.arera.it/fileadmin/allegati/docs/26/161-2026-R-gas_Testo_integrato_100-23-AllegatoA-NuovoTIVG.pdf
[arera]: https://www.arera.it/dati-e-statistiche/dettaglio/it/dati/stimaspesa
[arera-g]: https://www.arera.it/fileadmin/allegati/operatori/gas/Stima_spesa_annua_tutela_vulnerabilita.xlsx
[xml]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml
[enjoy]: https://www.enjoyenergy.it/guide/guida-luce-gas/guida-indici-energetici-italia/
