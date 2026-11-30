# Quando la tariffa luce richiede anche l’acquisto di pannelli

Il 15 novembre 2025 **Trend Casa Luce Plus** dichiarava nella descrizione che per aderire occorreva sottoscrivere anche un contratto per acquistare pannelli fotovoltaici da Plenitude Energy Services. Due record corrispondono all’indizio, entrambi senza prodotto aggiuntivo codificato. È un riscontro del meccanismo descritto dal cliente. Per identificare l’offerta che vide servirebbe almeno il suo codice o una copia della pagina. [Archivio luce del 15 novembre 2025][nov] · [Domanda di ricerca #8](https://github.com/TommyBez/la-mia-bolletta/issues/8)

## Cosa si legge nei record

| Offerta e codice nel file del 15 novembre | Condizione di adesione | Dove compare |
|---|---|---|
| Trend Casa Luce Plus, `026160ESVML38XX0LTCASAVPLU111125` e `026160ESVFL38XX0LTCASAVPLU111125`, dall’11 novembre all’11 dicembre 2025 | La descrizione riserva l’offerta a chi sottoscrive contestualmente un «contratto per l'acquisto di pannelli fotovoltaici con Plenitude Energy Services». | Solo in `DettaglioOfferta/DESCRIZIONE`. Entrambi hanno `OFFERTA_SINGOLA=SI`, nessuna offerta congiunta e nessun nodo `ProdottiServiziAggiuntivi`. L’unica condizione contrattuale codificata riguarda il rinnovo e ha `LIMITANTE=02`. |
| A2A Bonus 10 Luce, `000294ESVML01XXBON10ELE251024001`, dal 4 novembre al 9 dicembre 2025 | Contratto contestuale per acquisto e installazione. L’installazione verificata dà diritto a 10 €/mese per un massimo di 120 mesi. | La descrizione generale e il dettaglio del prodotto SOLARE A2A esplicitano il requisito. Il nodo prodotto è presente senza `MACROAREA`. Un filtro sul solo codice fotovoltaico lo perderebbe. |
| E.ON Luce Solar Dream, `000362ESFFL01XXZH35X0DSD0000V000`, dall’11 novembre all’11 dicembre 2025 | Sottoscrizione contestuale dell’offerta per l’impianto chiavi in mano. | Il requisito ricorre nella descrizione, in una condizione di tipo 99 con `LIMITANTE=01` e nella condizione del bonus. Qui il requisito riguarda sia l’accesso alla tariffa sia il bonus. Manca il nodo prodotto. |

Fonte per codici, finestre e campi della tabella: [Portale Offerte, XML del 15 novembre][nov]. Nel catalogo del 30 novembre 2026 ricompare Trend Casa Luce Plus, con la stessa condizione nella descrizione e senza nodo prodotto. I codici sono `026160ESVML58XX0LTCASAVPLU241126` e `026160ESVFL58XX0LTCASAVPLU241126`. Anche A2A ripropone il requisito nel prodotto SOLARE A2A, per esempio nel record `000294ESVML01XXBON10ELE261126001`. [XML del 30 novembre 2026][oggi]

## Quali campi avrebbero potuto rappresentare il vincolo

Per novembre 2025 il riferimento reperito è la specifica SII **v4.6 del 26 novembre 2024**. La v5.0 è datata 15 dicembre 2025. Le pp. 22–23 della v4.6 spiegano che l’abbinamento strutturato collega offerte luce e gas. Un impianto fotovoltaico non ha un codice di offerta gas da inserire in quel campo. Quindi «singola» risponde alla domanda se la luce sia disponibile separatamente dal gas. [Specifica storica v4.6][spec] · [Versioni pubblicate dal SII](https://siiportale.acquirenteunico.it/processi/trasversali/mercato-retail)

La p. 57 prevede un indicatore obbligatorio per ciascuna condizione contrattuale descritta, 01 se limitante, 02 altrimenti. È il punto in cui si potrebbe descrivere l’acquisto come requisito, come fa E.ON. Lo 02 di Trend qualifica soltanto il rinnovo. La p. 59 prevede inoltre una sezione prodotto facoltativa e ripetibile, con nome e dettaglio obbligatori quando presente e macroarea facoltativa (04 per fotovoltaico). La sezione non contiene un indicatore dedicato di acquisto obbligatorio o un prezzo obbligatorio. L’assenza del nodo, da sola, non dimostra una violazione della specifica. [Tracciato SII v4.6, pp. 57 e 59][spec]

Un controllo distinto riguarda la **Scheda sintetica** per il cliente. L’art. 20.1, lett. g, del Codice di condotta commerciale prevede la descrizione dei prodotti e servizi aggiuntivi, degli eventuali corrispettivi e delle condizioni di recesso. Per valutare la documentazione commerciale occorre la scheda della specifica edizione. Il PDF Plenitude reperito, valido dall’11 ottobre all’11 novembre **2024**, prevedeva anche wallbox e iniziative promozionali tra le vie di accesso. Trasferire quelle alternative al codice del novembre 2025 sarebbe un errore. [ARERA, Codice di condotta commerciale 2025](https://www.arera.it/fileadmin/allegati/docs/18/CCC25.pdf) · [Plenitude, condizioni economiche 2024](https://eniplenitude.com/content/dam/plenitude-it/documenti/pdf/info/fotovoltaico/CE_POWER_PLUS_LTCASAV.pdf)

## Come distinguere un requisito dagli altri casi

Leggere la frase intera e verificare **che cosa dipende dall’acquisto**. Per Trend la condizione regola chi può sottoscrivere l’offerta. Per chi cerca soltanto energia, il prezzo pubblicato non documenta una tariffa accessibile a quelle condizioni. Nel record manca il prezzo dell’impianto. Per stimare la spesa complessiva del primo anno servono il preventivo, gli eventuali costi di installazione, il calendario dei pagamenti e i bonus effettivamente maturati. Per A2A, ad esempio, attribuire subito tutti i 1.200 € anticiperebbe fino a dieci anni di accrediti. [Archivio luce 2025][nov]

Tre controlli sullo stesso file illustrano perché una parola chiave o un nodo prodotto possono dare falsi positivi. [Archivio luce 2025][nov]

- **Opzione.** FLEX BUSINESS VIVACISSIMA PLUS, `003450ESVOL01XX00000010064011025`, descrive Opzione Verde come servizio opzionale a 0,013 €/kWh. L’onere riguarda la scelta del servizio.
- **Solo sconto.** Il record `000432ESVFL01XXAPEFOSMART2025S20` lega 9 €/anno per POD a bolletta elettronica e addebito SEPA. Precisa che, se uno dei due cessa, si perde lo sconto. Questa clausola determina il prezzo.
- **Semplice menzione.** Nel record Metamer `000670ESVFL36XXXEECASAFIDELITY24` il fotovoltaico compare nell’elenco delle fonti di produzione certificate. La frase non richiede al cliente di installare un impianto.

## Copertura e ripetibilità

Sono stati letti tutti gli elementi offerta di sei XML luce del mercato libero, prima di filtrare per clientela. La terza colonna conta una volta ciascun record con almeno un valore XML testuale che contiene, senza distinzione di maiuscole, una delle sequenze `fotovolta`, `pannell` o `solar`. Include anche nomi, URL, esempi di fonti rinnovabili e parole come «solare» riferite al calendario. La quarta colonna conta le descrizioni Trend Casa Plus con il riferimento ai pannelli.

| Fotografia ufficiale | Record | Corrispondenze testuali | Trend con pannelli |
|---|---:|---:|---:|
| [15/10/2025](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2025_10/PO_Offerte_E_MLIBERO_20251015.xml) | 3027 | 149 | 2 |
| [01/11/2025](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2025_11/PO_Offerte_E_MLIBERO_20251101.xml) | 3097 | 150 | 2 |
| [15/11/2025](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2025_11/PO_Offerte_E_MLIBERO_20251115.xml) | 3277 | 150 | 2 |
| [30/11/2025](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2025_11/PO_Offerte_E_MLIBERO_20251130.xml) | 3343 | 155 | 2 |
| [15/12/2025](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2025_12/PO_Offerte_E_MLIBERO_20251215.xml) | 3422 | 165 | 2 |
| [30/11/2026](https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml) | 3417 | 238 | 2 |

I conteggi descrivono fotografie giornaliere, con possibili ripetizioni di codice tra date. Il campione non misura la prevalenza degli acquisti obbligatori e può perdere sinonimi o offerte attive soltanto fra due date. Il confronto riguarda quanto pubblicato negli XML. Restano sconosciuti la pagina vista dal cliente, il contratto effettivamente proposto e il preventivo per i pannelli. La scelta di come trattare queste offerte in graduatoria resta al ticket dedicato. [Archivio ufficiale del Portale Offerte](https://www.ilportaleofferte.it/portaleOfferte/it/open-data.page)

[nov]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2025_11/PO_Offerte_E_MLIBERO_20251115.xml
[oggi]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml
[spec]: https://siiportale.acquirenteunico.it/documents/11387888/11426823/Specifiche+Tecniche_Trasmissione+Offerte+Mercato+Retail_v4.6.pdf/dd114e23-dd36-e5fb-e462-332df8a18442
