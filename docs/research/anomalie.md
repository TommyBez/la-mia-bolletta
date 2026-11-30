# Quando una quota discordante può cambiare la prima offerta

Nel catalogo domestico del mercato libero del 30 novembre 2026, tre offerte riportano due importi annui diversi per la stessa componente di vendita. Il segno cambia da un caso all’altro. L’evidenza stabilisce una discordanza interna al catalogo. Per identificare il prezzo dovuto occorre la condizione economica del venditore per quel codice e quel periodo. [Catalogo ufficiale luce](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml) · [Catalogo ufficiale gas](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_G_MLIBERO_20261130.xml)

## Tre casi riproducibili

Cercare il codice offerta nel rispettivo XML e confrontare la descrizione della componente con il suo unico intervallo prezzi. In ciascuna riga l’unità strutturata è 01 (euro/anno). Il delta indica quanto cambia l’imponibile della componente nei primi dodici mesi usando il numero strutturato al posto dell’importo scritto, a parità di tutte le altre condizioni. [Specifiche SII v4.6, campi ComponenteImpresa/IntervalloPrezzi](https://siiportale.acquirenteunico.it/documents/11387888/11426823/Specifiche+Tecniche_Trasmissione+Offerte+Mercato+Retail_v4.6.pdf/dd114e23-dd36-e5fb-e462-332df8a18442)

| Fornitura e codice | Componente | Testo €/anno | PREZZO €/anno | Delta |
|---|---|---:|---:|---:|
| Luce `040350ESVFL01XXEGREENDXELIT202XX` | Corrispettivo di commercializzazione e vendita | 170,88 | 171,88 | +1,00 € |
| Gas `040350GSVML01XXGGREENDXELIT202XX` | Corrispettivo di commercializzazione e vendita | 170,88 | 171,88 | +1,00 € |
| Gas `041483GSVML01XX0GSBILANCIATAHOME` | Onere commerciale | 196,20 | 192,20 | −4,00 € |

Per il terzo caso, se la stima basata sul numero strutturato precedesse un’altra offerta di 3 € prima delle imposte, usare il testo la porterebbe 1 € dietro. È un esempio di sensibilità. La graduatoria effettiva richiede due offerte sottoscrivibili dallo stesso cliente, consumi, luogo, imposte, sconti e componenti applicabili. La verifica non ha misurato inversioni sul Portale, confrontato contratti o bollette, né stabilito la causa delle discrepanze.

## Come ripetere il controllo

Nei due XML indicati sopra ci sono 3.417 record luce e 2.722 gas. Filtrando `DettaglioOfferta/TIPO_CLIENTE = 01` rimangono 1.830 e 1.555 record. Per ogni `ComponenteImpresa`, cercare nella sua `DESCRIZIONE` una sola occorrenza dell’espressione seguente, ignorando maiuscole e minuscole.

```regex
(\d+(?:[.,]\d+)?)\s*€\s*/\s*anno\b
```

Tenere solo componenti con un unico `IntervalloPrezzi` costituito dai soli `PREZZO` e `UNITA_MISURA`, con unità 01. Convertire la virgola decimale in punto e confrontare i due decimali. Su 29 componenti luce e 49 gas confrontabili risultano rispettivamente una e due differenze. Sono conteggi del controllo letterale. Descrizioni senza cifra, altri modi di scrivere l’unità, sconti e componenti articolate sfuggono al filtro. Due righe della tabella condividono venditore e importi. Questi dati non stimano la prevalenza degli errori nel mercato.

SHA-256 dei file scaricati dal [Portale Offerte](https://www.ilportaleofferte.it/portaleOfferte/it/open-data.page):

- Luce `c7d6bf2cbfc05c78587d9edf53b1a1d6a2a70d90ec14b9750c06bee1781ed146`
- Gas `755c752793c2784e854fda23fcb2e2963957ea8c1880c82d99983ea401042159`

## Falsi positivi e rischi di interpretazione

- **Canone mensile espresso su base annua, osservato.** In `030384ESVFL01XXLUCECASAWEBxx0126` il testo indica 9,90 €/mese e il prezzo strutturato vale 118,80 €/anno. I due valori coincidono su dodici mesi. Usare 9,90 € come spesa annua toglierebbe indebitamente 108,90 €. [XML luce](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml)
- **Spread e quota fissa, osservati.** In `001686GSVML00XXCG1026DO000000000` coesistono riferimento PSV, spread di 0,25 €/Smc e quota di 144 €/anno. A 1.000 Smc le ultime due voci valgono insieme 394 € prima delle imposte. Trattarle come costo totale ometterebbe, tra l’altro, il valore della materia prima indicizzata. [XML gas](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_G_MLIBERO_20261130.xml)
- **Prezzi alternativi, rischio ipotetico.** Con scaglioni o periodi promozionali il SII richiede anche un prezzo di default per la parte scoperta. Sommarlo alla tariffa dello stesso periodo gonfierebbe la stima. Per una FLAT la regola usa il limite superiore della taglia e lascia eventuali compensazioni descritte nel testo fuori dal calcolo standard. Confrontare il risultato con il semplice prodotto del consumo effettivo per il prezzo unitario può quindi produrre un falso allarme. [Specifiche SII v4.6, punti 17, 18 e 21, pp. 26–27](https://siiportale.acquirenteunico.it/documents/11387888/11426823/Specifiche+Tecniche_Trasmissione+Offerte+Mercato+Retail_v4.6.pdf/dd114e23-dd36-e5fb-e462-332df8a18442)

Per decidere se una discordanza modifica la scelta del cliente, conservare entrambi i valori con codice e data, calcolare la differenza sul suo profilo e verificare la condizione economica applicabile. Il ticket di ricerca lascia al [ticket #6](https://github.com/TommyBez/la-mia-bolletta/issues/6) la decisione su segnalazioni ed esclusioni.
