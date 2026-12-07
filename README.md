# La mia bolletta

## Importare i cataloghi luce e gas

L’importatore TypeScript fa parte dell’app Next.js. Un Vercel Cron invoca `GET /api/cron/import-catalog` alle 22:00 UTC. La route verifica il bearer token e avvia un Vercel Workflow identificato dalla data dell’edizione. Il workflow attende le **01:30 in Europe/Rome** e controlla i due cataloghi separatamente. Alle **08:00** riprova le sole forniture incomplete. Se manca ancora un’edizione, il workflow fallisce. In Production invia al gestore un’unica email con la causa e la data disponibile. [Configurazione del cron](vercel.json) · [Workflow](workflows/import-catalog.ts)

### Configurazione

Usare Node 24 e pnpm. Impostare le variabili nell’ambiente Vercel di destinazione e, per lo sviluppo, in `.env.local`.

| Variabile | Uso |
| --- | --- |
| `DATABASE_URL` | Connessione PostgreSQL con pooling al branch Neon dell’ambiente. |
| `DATABASE_URL_UNPOOLED` | Connessione diretta allo stesso branch per le migrazioni Drizzle. |
| `CRON_SECRET` | Segreto del progetto che Vercel invia nella richiesta cron. |
| `RESEND_API_KEY`, `IMPORT_ALERT_FROM`, `IMPORT_ALERT_TO` | Richieste solo in Production per inviare gli avvisi tramite Resend. |
| `REVIEW_ACCESS_TOKEN` | Chiave casuale di almeno 32 caratteri per accedere all’area di revisione. Impostarla negli ambienti in cui si vuole abilitare l’accesso. |
| `REVIEW_OPERATOR` | Nome registrato per le decisioni prese con la chiave dell’ambiente. Il valore predefinito è «Gestore del catalogo». |

In CI, `pnpm build` applica le migrazioni Drizzle al database dell’ambiente prima di compilare Next.js. Vale anche per Preview, Production e gli ambienti personalizzati di Vercel. Due build sullo stesso database attendono il proprio turno per le migrazioni. Se una migrazione fallisce, la build si ferma. [Schema Drizzle](lib/db/schema.ts)

In locale le migrazioni si eseguono esplicitamente.

```sh
pnpm install --frozen-lockfile
pnpm db:migrate
```

### Ricariche e consultazione

Gli strumenti interni usano lo stesso lettore e la stessa transazione Drizzle del workflow. Per ricaricare un giorno storico, usare `pnpm catalogo import`. Con `--source-dir DIRECTORY` si usano XML e CSV con i nomi originali già scaricati. Con `--fuel E` o `--fuel G` si limita l’importazione alla fornitura scelta. [Fonte dei cataloghi e archivio](https://www.ilportaleofferte.it/portaleOfferte/it/open-data.page)

```sh
pnpm catalogo import --date 2026-12-02
pnpm catalogo import --date 2026-12-03
pnpm catalogo status
pnpm catalogo diff --date 2026-12-03 --fuel E
pnpm catalogo exclusions --fuel G
```

Dopo una modifica ai controlli strutturati, il workflow `recheckCatalogs` li riapplica agli XML archiviati dei due cataloghi correnti nell’ambiente del deployment. Registra i nuovi motivi di esclusione e conserva le decisioni manuali già prese per lo stesso motivo e la stessa revisione. Per avviarlo in Preview:

```sh
pnpm exec workflow start 'workflow//./workflows/import-catalog//recheckCatalogs' -b vercel -e preview --deployment "$PREVIEW_DEPLOYMENT_ID"
```

Ogni edizione conserva i file compressi con URL e SHA-256, i parametri e le presenze delle offerte. Le sezioni ripetute della revisione mantengono il riferimento al padre. Zod valida identità, perimetro, campi commerciali e parametri. Un file illeggibile lascia corrente l’ultima edizione completa della fornitura. Un prezzo ambiguo o illeggibile con identità valida produce un’esclusione per la singola offerta. Un reimport identico aggiorna il registro dei tentativi.

`diff` confronta l’edizione richiesta con la data precedente più vicina e restituisce P.IVA e codice di ogni offerta entrata, uscita o modificata. Un recupero storico conserva l’edizione corrente.

### Controllo delle note

Dopo l’acquisizione di ogni catalogo il workflow esamina le revisioni correnti ancora in attesa. Jev analizza le note tramite il Vercel AI SDK e AI Gateway. Per le offerte segnalate, `openai/gpt-6-luna` estrae le condizioni e cita il testo del venditore. Se individua un possibile acquisto obbligatorio, rilegge le citazioni nel contesto dell’offerta prima della decisione. L’importatore verifica le citazioni nei campi di origine e confronta la durata iniziale individuata dal modello con il campo XML `DURATA`. Su Vercel le chiamate si autenticano con l’OIDC del progetto.

In `catalogo status`, `pending` indica una revisione in attesa, `admitted` una revisione che ha superato i controlli dell’importatore e `excluded` un’offerta esclusa. Il comando `catalogo exclusions` restituisce anche la citazione e il percorso XML per le esclusioni basate sulle note. Un errore del modello lascia la revisione in attesa dei tentativi automatici. L’import successivo riprende le revisioni ancora pendenti e riutilizza le verifiche già concluse.

Per verificare le note di una singola revisione corrente, il workflow `reviewCatalogNotes` accetta `{"revisionId":123,"dryRun":true}`. In questa modalità restituisce esito e prove e conserva la decisione già registrata.

### Revisione delle esclusioni

Aprire `/interno/revisioni` e accedere con la chiave dell’ambiente. Cercare l’offerta per nome o codice. La scheda mostra la causa dell’esclusione, i campi XML dell’edizione esaminata e le decisioni precedenti.

Il gestore può confermare l’esclusione o riammettere l’offerta per quel motivo. In entrambi i casi registra una motivazione. Il reimport della stessa revisione conserva la decisione. L’offerta torna ammessa quando tutti i motivi di esclusione sono stati risolti e i controlli previsti sono conclusi.

### Test

`pnpm test` esegue le prove sul lettore e sulla programmazione in ora italiana. Per includere la prova d’integrazione Drizzle, impostare `CATALOG_TEST_ADMIN_URL` su un server PostgreSQL di test. La suite crea un database dedicato, applica la migrazione ed elimina quel database al termine.

## Sviluppo locale

Avviare l’app con `pnpm dev` e aprire [localhost:3000](http://localhost:3000).
