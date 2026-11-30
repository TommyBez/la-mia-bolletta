# Incoerenze che cambiano la scelta di una tariffa domestica

## Campione e metodo

Fotografia del 30 novembre 2026. Nei due file del mercato libero ci sono 3.417 record luce e 2.722 gas. Il filtro DettaglioOfferta/TIPO_CLIENTE=01 lascia 1.830 record luce e 1.555 gas. In questi record ricorrono 1.948 nodi Sconto, distribuiti su 621 offerte luce e 572 gas. Sono stati analizzati condizioni di accesso, soglie di potenza e consumi, importi e calendario degli sconti, quote fisse e corrispettivi per unità di consumo. Si sono cercate divergenze tra campi strutturati e testo e, sui casi indicati sotto, si sono letti i documenti commerciali identificati dal codice offerta. I conteggi misurano il perimetro della scansione automatica. La verifica documentale è mirata, con più record talvolta riconducibili alla stessa offerta commerciale. [Archivio XML luce][E] · [Archivio XML gas][G] · [Regole SII per la spesa annua v4.3][SII]

## Potenza ammessa e risultato pubblicato da un comparatore

Lenergia LUCE CASA SPRINT (`003007ESVFL01XXEECASASPR00000000`) e SPRINT PLUS (`003007ESVFL01XXEECASASPRPL000000`) dichiarano entrambe 1–10 kW e fino a 10.000 kWh/anno nei campi numerici. Nelle rispettive CondizioniContrattuali, entrambe marcate LIMITANTE=01, SPRINT ammette attivazioni web fino a 6 kW e PLUS oltre 6 kW. Indice, quota di 160 €/anno e sconto web di 50 € coincidono. Lo spread nelle tre fasce è zero per SPRINT e 0,019 €/kWh per PLUS. Per un cliente web da 7 kW e 4.000 kWh il filtro numerico ammette entrambe e SPRINT appare più conveniente di 76 € sulla componente variabile, pur essendo inaccessibile secondo la clausola. [XML luce][E]

Si osserva il problema anche nel verso opposto. PaghiGiusto pubblicava per il codice PLUS una stima per un residente da 3 kW e 2.700 kWh e la posizione 219ª fra 885 offerte variabili. La stessa pagina mostrava il requisito «oltre 6 KW» e indicava l’importazione del 30 novembre alle 01:05. È una posizione osservata su quel servizio terzo. La [verifica successiva sulla graduatoria ufficiale luce](portale-offerte-luce.md) documenta il risultato a 3 kW e il confronto a 7 kW. SHA-256 del corpo HTML della scheda acquisita: `96832e3a0ebdb15eb433fb782557e6b5c5b15ad11475824bd4d87150708d778b`. [Scheda comparatore](https://paghigiusto.com/luce/lenergia/luce-casa-sprint-plus)

## Due prezzi per Ajò Top Flex, risolti con la documentazione dello stesso codice

Il record `030205ESVFL11XXXAJOTOPFLEXXX1126` descrive Top Flex con 72 €/anno e 0,050 €/kWh. Nelle componenti strutturate riporta 174 €/anno e 0,024 €/kWh su tutte le fasce. La descrizione generale e l’URL offerta coincidono con quelli di Leggerissima Ultra, dove 72 e 0,050 sono invece coerenti. Le condizioni economiche Top Flex della medesima edizione confermano 174 e 0,024. [XML luce][E] · [CTE Top Flex](https://ajoenergia.it/wp-content/uploads/2026/11/AJO_TOP_FLEX_1126.pdf)

Un confronto con Ajò Freedom (`030205ESVFL11XX000AJOFREEDOM1126`) rende misurabile la direzione dell’errore. Entrambe usano lo stesso indice per fasce, hanno gli stessi limiti di potenza e la stessa finestra di adesione. Per un residente da 3 kW e 1.500 kWh le due schede sintetiche pubblicano **705,57 € Top Flex e 675,57 € Freedom**, al netto di imposte e tasse. Per Top Flex la sola somma quota più spread è 210 € nei campi verificati e 147 € nella descrizione. Sostituendola, a parità delle altre voci, la stima Top Flex diventerebbe 642,57 €, cioè 33 € sotto Freedom anziché 30 € sopra. Il ribaltamento si ottiene nel ricalcolo. Le schede del venditore danno il vantaggio a Freedom. [Scheda Top Flex](https://ajoenergia.it/wp-content/uploads/2026/11/AJO_TOP_FLEX_1126_SS.pdf) · [Scheda Freedom](https://ajoenergia.it/wp-content/uploads/2026/11/AJO_FREEDOM_1126_SS.pdf)

## Rimborso gas maggiore di quello documentato

Italia Gas e Luce, Gas Promo Flash `027095GSVML03XXGASPROMOFLASHIGLX` e Sottocosto Gas `027095GSVML03XXXIGLSOTTOCOSTOGAS`. Il valore strutturato del rimborso AzzeraComponenti è 0,3301 €/Smc in entrambe. Le condizioni economiche dei due codici, valide fino al 31 dicembre, indicano 0,26 €/Smc al dodicesimo mese. Con 1.000 Smc e requisiti soddisfatti il valore nominale del solo rimborso passa da 330,10 a 260 €, con una sottostima della spesa di 70,10 € se si usa l’XML. Il differenziale isola questa voce prima degli effetti fiscali. Restano separati i bonus iniziali. Per Promo Flash i tre accrediti da 18, 13 e 9 € trovano riscontro nella somma di 40 € del catalogo. Nello stesso record la descrizione dello spread riporta 0,08 mentre il campo numerico vale 0,408514 e la CTE 0,40851: scegliere sistematicamente il testo produrrebbe un secondo errore. [XML gas][G] · [CTE Promo Flash, p. 1](https://www.italiagaseluce.it/wp-content/uploads/2026/11/GAS_GPF_NOVEMBRE_DEF.pdf) · [CTE Sottocosto, p. 1](https://www.italiagaseluce.it/wp-content/uploads/2026/11/GAS_SC_NOVEMBRE_DEF.pdf)

## Il calendario determina quanto vale uno sconto

Italia Gas e Luce, Sprint Monoraria `027095ESVML02XXLUCESPRINTIGL0426`. Testo e CTE dello stesso codice assegnano 0,175 €/kWh al primo mese, 0,145 al secondo, 0,120 al terzo e 0,100 dal quarto al sesto. I quattro nodi XML valorizzano soltanto DURATA con 1, 1, 1 e 3. Le regole SII descrivono DURATA come numero di mesi iniziali dall’attivazione. Con 400 kWh nel primo mese e 100 in ciascuno dei cinque successivi, applicare le quattro durate dall’inizio genera 236 € di sconto, contro 126,50 € seguendo il calendario della CTE. Scarto di 109,50 € sulle quattro voci, ferme tutte le altre. Con consumi mensili identici i due risultati coincidono. Anche il codice per fasce `027095ESVFL02XXLUCESPRINTFASCEXX` presenta quella struttura XML. [XML luce][E] · [Regole SII, §3.4.7][SII] · [CTE Sprint Monoraria, p. 1](https://www.italiagaseluce.it/wp-content/uploads/2026/11/EE_SPRINTMONO_NOVEMBRE_DEF.pdf)

Nuovenergie, Con Noi Plus Domestici `000535GSVML07XXCNPLUSGADOM202604`. Per lo sconto di 0,03 €/Smc il testo e la CTE indicano decorrenza dal settimo mese, mentre il campo DURATA=7 rappresenta i primi sette. Su 800 Smc nei primi sei mesi, 50 nel settimo e 150 nei cinque successivi si ottengono 25,50 € contro 6 €. Il divario dipende da come si distribuisce il consumo nell’anno e può cambiare segno. [XML gas][G] · [Regole SII, sezione sconti gas][SII] · [CTE Con Noi Plus](https://www.nuovenergiespa.it/wp-content/uploads/2026/06/NUOVENERGIESPA_P_GN_PlicoGAS_CON-NOI-PLUS-DOMESTICI_000535GSVML07XXCNPLUSGADOM202604_202611041238.pdf)

## Bonus disponibile soltanto con un metodo di pagamento

Argos Luce Flex 40 `025767ESVFL01XXXXEEDOMVFLEX1126T`. Il record accetta il bonifico, ma il bonus da 40 € prima IVA ha CONDIZIONE_APPLICAZIONE=00. Il testo e la CTE richiedono addebito SEPA valido alla fine dell’anno e pagamenti in regola. Una persona che resta un anno e paga puntualmente con bonifico può scegliere l’offerta, ma perde il bonus. Applicare automaticamente il campo 00 ne sottostima la spesa. La verifica riguarda il vincolo SEPA: la sola maturazione alla fine del primo anno è compatibile con l’inclusione nella stima annuale. [XML luce][E] · [CTE e scheda Argos](https://www.argos.company/wp-content/uploads/2026/10/025767ESVFL01XXXXEEDOMVFLEX1126T.pdf) · [Regole SII, §3.4.7][SII]

La codifica cambia il vincitore in un confronto tra due contratti dello stesso venditore. Flex Store Luce Sconto Black (`025767ESVFL01XXXXXXXXEEDOMV1126T`) ammette il bonifico come Flex 40. Il suo bonus richiede SEPA ed è codificato 99. Entrambi i contratti sono sottoscrivibili dal 29 ottobre all’11 dicembre. Per 2.700 kWh/anno, bollette pagate con bonifico, un anno di permanenza e nessuna opzione verde, l’indice e le componenti comuni si elidono. Flex 40 vale 159 + 0,0198 × 2.700 = 212,46 € prima IVA. Store vale 144 + 0,0132 × 2.700 = 179,64 €. Accreditando i 40 € in base al codice 00, Flex 40 scende a 172,46 € e sembra più economica di 7,18 €. Con le condizioni effettive Store precede Flex 40 di 32,82 €. È un’inversione ricostruita, senza ipotesi sul PUN futuro. [Scheda Flex Store](https://www.argos.company/wp-content/uploads/2026/10/025767ESVFL01XXXXXXXXEEDOMV1126T-1.pdf)

## Graduatoria osservata sul Portale Offerte ufficiale

Il 30 novembre 2026 è stata eseguita una ricerca gas per un cliente domestico non vulnerabile a Pescara, classe contatore riportata nell’esportazione «Portata < G6», 1.000 Smc/anno, cottura, acqua calda e riscaldamento, prezzo variabile. Il Portale mostrava 1.838,73 €/anno per *Metamer Prezzo Netto Zero Gas* e 1.860,25 €/anno per *Alperia Gas Home Pure*. Nel dettaglio, i rispettivi importi prima delle imposte erano 1.433,98 e 1.453,98 €. Le due offerte avevano gli stessi importi di rete (321,23 €) e oneri (48,17 €).

[Esportazione ufficiale Metamer](evidenze/2026-11-30-pescara/Metamer.pdf) · [Esportazione ufficiale Alperia](evidenze/2026-11-30-pescara/Alperia.pdf)

Per Metamer, il dettaglio del Portale applicava spread zero fino a 1.000 Smc. La CTE del codice prevede 0,05 €/Smc sui 500 Smc successivi ai primi 500. Aggiungendo 25 € alla stima prima delle imposte, Metamer passa a 1.458,98 €. Alperia, a 1.453,98 €, diventa la meno cara della coppia per 5 € prima delle imposte. L’ordine osservato sul sito e l’ordine ricavato applicando le condizioni contrattuali sono quindi opposti per questo profilo. La verifica riguarda due posizioni nella graduatoria e non identifica l’offerta più economica in assoluto. [CTE Metamer](https://www.metamer.it/wp-content/uploads/2026/generalizzate/prezzo-netto-zero-gas.pdf) · [CTE Alperia](https://www.alperia.eu/wp-content/uploads/2026/11/condizioni-tecnico-economiche-it-rm-OFF00000101517-1.pdf)

## Due prezzi per lo stesso scaglione gas

Metamer Prezzo Netto Zero Gas, `000670GSVML57XXXXXGMPREZZONETTO0`. Lo spread nel file include un intervallo esplicito 0–1.000 Smc a zero e uno 501–1.000 a 0,05 €/Smc nella medesima componente. La CTE dello stesso codice, valida dal 23 novembre al 20 dicembre, assegna zero ai primi 500 e 0,05 ai 500 successivi. Per un nuovo cliente ammesso e 1.000 Smc, prendere il primo intervallo compatibile sottostima di 25 € il solo spread. Nel controllo delle coppie di intervalli con uguale periodo e fascia sono stati esclusi i prezzi di default. Su 39 intervalli espliciti in 11 offerte luce e 25 in 10 offerte gas, tre record gas mostrano sovrapposizioni di ampiezza positiva con prezzi diversi. Gli altri due codici sono `000670GSVML57XXGASPREZZONETTOAMI` e `000670GSVML57XXXGMCONVENZIONECOR`. La verifica documentale riguarda il primo codice. [XML gas][G] · [CTE Metamer](https://www.metamer.it/wp-content/uploads/2026/generalizzate/prezzo-netto-zero-gas.pdf)

Per una famiglia di Pescara che cambia venditore, accetta la bolletta elettronica, paga con SEPA e consuma 1.000 Smc in dodici mesi, il conflitto cambia l’ordine rispetto ad Alperia Gas Home Pure (codice 000368GSVML02XX2805013X261111XVE). Il 30 novembre entrambe le offerte erano aperte. A pari PSV mensile e condizioni standard di conversione, le componenti commerciali prima delle imposte sono 90 + 1.000 × 0,05 = 140 € per Alperia. Per Metamer la lettura del primo intervallo compatibile dà 120 € e la collocherebbe 20 € davanti ad Alperia. La CTE dà invece 120 + 500 × 0,05 = 145 € e Alperia precede Metamer di 5 €. Il confronto ricostruisce l’ordine fra i due codici sul profilo indicato. [CTE Alperia](https://www.alperia.eu/wp-content/uploads/2026/11/condizioni-tecnico-economiche-it-rm-OFF00000101517-1.pdf) · [CTE Metamer](https://www.metamer.it/wp-content/uploads/2026/generalizzate/prezzo-netto-zero-gas.pdf)

## Altri controlli sull’accesso e sugli importi

- **Fornitura abbinata.** LUCE FLEX STDC, `028693ESVFL01XXLUCEDINDOMSTD0426`, dichiara OFFERTA_SINGOLA=SI, senza OffertaDual. La condizione LIMITANTE=01 richiede esplicitamente entrambe le forniture. È una contraddizione interna su una domanda binaria che decide l’inclusione nella ricerca solo luce. [XML luce][E]
- **Clientela.** DOLOMITI FISSO LUCE 36 AZIENDA, `000139ESFML01XXW78856WR000000000`, presenta TIPO_CLIENTE=01. La descrizione parla sia di uso domestico sia di offerta riservata ai non domestici. Anche la scheda dello stesso codice contiene entrambe le indicazioni. Il reperimento di un PDF, da solo, lascia irrisolta l’ammissibilità. [Scheda Dolomiti, p. 1](https://www.dolomitienergia.it/dam/dolomiti-energia/PortaleOfferteArera_2026-11-27/78856_SCHEDASINT.pdf.coredownload.pdf)
- **Requisito commerciale.** Le CTE WINDTRE 50 SPECIAL per `042411ESVFL01XX00000000000000166` e `042411GSVML01XX00000000000000167` riservano le condizioni a clienti con telefonia o assicurazione WINDTRE, anche in attivazione. Le descrizioni degli sconti richiamano l’abbinamento. Per chi non vi aderisce il problema riguarda l’accesso all’intera tariffa. Per chi ha il requisito, includere il beneficio è legittimo. [CTE luce](https://www.windtre.it/Document/luce-e-gas/energia/condizioni-economiche/Condizioni-Economiche-50-SPECIAL-Luce.pdf) · [CTE gas](https://www.windtre.it/Document/luce-e-gas/energia/condizioni-economiche/Condizioni-Economiche-50-SPECIAL-Gas.pdf)
- **Errore che penalizzerebbe l’offerta.** Central Energy PREMIUM CONSUMER P-FIXA DEP 2, `029332ESFFL02XXPREMCONSUPFIXADP2`, espone 0,119 €/anno e 168,119 €/kWh in tutte e tre le fasce. A 2.700 kWh la sola componente a consumo ammonta a 453.921,30 €. Sono le uniche tre righe oltre 1 €/kWh tra i 4.152 intervalli di ComponenteImpresa domestici luce con questa unità. È un indizio per la revisione umana. L’importo corretto richiede la CTE di questa edizione. [XML luce][E]

## Ripetere l’ispezione

Scaricare i due XML collegati in fondo come E.xml e G.xml. Le impronte SHA-256 sono rispettivamente `c7d6bf2cbfc05c78587d9edf53b1a1d6a2a70d90ec14b9750c06bee1781ed146` e `755c752793c2784e854fda23fcb2e2963957ea8c1880c82d99983ea401042159`. Questo estrattore Python stampa i conteggi domestici e i record integrali dei codici passati sulla riga di comando. Per ripetere la verifica documentale, cercare lo stesso codice e la finestra di adesione nelle schede linkate sopra.

```python
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

requested = set(sys.argv[1:])
for path in (Path("E.xml"), Path("G.xml")):
    root = ET.parse(path).getroot()
    for node in root.iter():
        node.tag = node.tag.split("}")[-1]
    domestic = [o for o in root if o.findtext("DettaglioOfferta/TIPO_CLIENTE") == "01"]
    print(path, len(domestic), sum(len(o.findall("Sconto")) for o in domestic))
    for offer in domestic:
        if offer.findtext("IdentificativiOfferta/COD_OFFERTA") in requested:
            print(ET.tostring(offer, encoding="unicode"))
```

Le verifiche stabiliscono cosa dichiarano le fonti e, nei casi quantificati, l’effetto delle diverse letture sul profilo indicato. Per Lenergia la [verifica successiva](portale-offerte-luce.md) documenta anche la posizione sul Portale ufficiale. Per il confronto gas fra Metamer e Alperia è stata osservata direttamente la graduatoria ufficiale. I casi selezionati non stimano la prevalenza di errori e non consentono di attribuire intenzioni ai venditori. La decisione su segnalazione ed esclusione rimane nel [ticket di prodotto](https://github.com/TommyBez/la-mia-bolletta/issues/6).

[E]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_E_MLIBERO_20261130.xml
[G]: https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv/offerteML/2026_11/PO_Offerte_G_MLIBERO_20261130.xml
[SII]: https://www.ilportaleofferte.it/portaleOfferte/resources/cms/documents/37b138dbbae36c95c7b1945e71e1f998.pdf
