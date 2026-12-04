# Decisioni sul refactoring dell’importatore

Il riferimento per il confronto è il commit `24395c5`. I casi che hanno guidato la separazione dei moduli sono riportati qui per chi dovrà modificarli.

| Decisione | Problema osservato | Dove intervenire ora |
| --- | --- | --- |
| Usare lo stesso percorso di importazione dalla CLI e dal workflow | Entrambi caricavano i file, gestivano gli errori e registravano il fallimento. Una modifica a uno solo dei due cambiava il registro a seconda del punto di ingresso. | `lib/importer/run-import.ts` per il singolo tentativo, `workflows/import-catalog.ts` per il calendario dei tentativi |
| Decidere sotto lo stesso lock se una fornitura richiede un tentativo | Dopo aver ricevuto un booleano da `claimSlot`, il workflow doveva interrogare nuovamente il database per distinguere un’edizione completa da un tentativo già avviato. | `lib/importer/import-slots.ts` e `lib/importer/catalog-transaction.ts` |
| Separare il tracciato XML, i controlli commerciali e la rappresentazione delle sezioni | Il lettore dei parametri CSV condivideva il modulo con le regole commerciali. Il normalizzatore modificava l’elenco di anomalie costruito dal chiamante. | `parameters.ts` per il CSV, `parse.ts` e `xml.ts` per le offerte, `offer-checks.ts` per le anomalie, `sections.ts` per la gerarchia, tutti in `lib/importer` |
| Pubblicare un’edizione in una sola transazione e distinguere identità, revisioni e presenze | Lo stesso modulo implementava sia le interrogazioni della CLI sia tutte le scritture. Il limite di un lotto era espresso in numero di identità, ma una sola identità può avere più revisioni nello stesso XML. | `catalog.ts` per la transazione, `edition-offers.ts` per varianti e lotti, `catalog-queries.ts` per le letture |
| Tenere le costanti del dominio utilizzabili nel workflow | Importare l’elenco delle forniture dal modulo che costruiva lo schema Zod caricava il validatore anche nel bundle di orchestrazione. | `fuel.ts` definisce le forniture, `fuel-schema.ts` le valida ai punti di ingresso |
| Verificare effetti osservabili nei test | La prova di una data impossibile poteva passare per un errore di rete. Il test delle differenze contava le offerte senza controllarne l’identità. | `sources.test.ts` controlla che non parta alcuna richiesta, `tests/catalog-postgres.test.ts` controlla identità, tentativi e stato corrente |

Il calendario mantiene due finestre in ora italiana, con recupero della sola fornitura incompleta. Le offerte con la stessa identità vengono confrontate sull’intera edizione prima di dividere le scritture in lotti. Un recupero storico conserva le anomalie osservate in quella data e lascia in vigore le esclusioni del catalogo corrente.
