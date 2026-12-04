# La mia bolletta

## Importare i cataloghi luce e gas

L’importatore TypeScript fa parte dell’app Next.js. Un Vercel Cron invoca `GET /api/cron/import-catalog` alle 22:00 UTC. La route verifica il bearer token e avvia un Vercel Workflow identificato dalla data dell’edizione. Il workflow attende le **01:30 in Europe/Rome** e controlla i due cataloghi separatamente. Alle **08:00** riprova le sole forniture incomplete. Se manca ancora un’edizione, invia al gestore un’unica email con la causa e la data disponibile. [Configurazione del cron](vercel.json) · [Workflow](workflows/import-catalog.ts)

### Configurazione

Usare Node 24 e pnpm. Impostare le variabili nell’ambiente Vercel di destinazione e, per lo sviluppo, in `.env.local`.

| Variabile | Uso |
| --- | --- |
| `DATABASE_URL` | Connessione PostgreSQL con pooling al branch Neon dell’ambiente. |
| `DATABASE_URL_UNPOOLED` | Connessione diretta allo stesso branch per le migrazioni Drizzle. |
| `CRON_SECRET` | Segreto del progetto che Vercel invia nella richiesta cron. |
| `RESEND_API_KEY`, `IMPORT_ALERT_FROM`, `IMPORT_ALERT_TO` | Invio dell’email dopo il secondo tentativo fallito, con mittente verificato su Resend e destinatario operativo. |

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

Ogni edizione conserva i file compressi con URL e SHA-256, i parametri e le presenze delle offerte. Le sezioni ripetute della revisione mantengono il riferimento al padre. Zod valida identità, perimetro, campi commerciali e parametri. Un file illeggibile lascia corrente l’ultima edizione completa della fornitura. Un prezzo ambiguo o illeggibile con identità valida produce un’esclusione per la singola offerta. Un reimport identico aggiorna il registro dei tentativi.

`diff` confronta l’edizione richiesta con la data precedente più vicina e restituisce P.IVA e codice di ogni offerta entrata, uscita o modificata. Un recupero storico conserva l’edizione corrente. In `status`, `excluded` indica un’esclusione persistente per anomalia. `pending` indica che l’offerta attende il controllo delle note prima dell’ammissione in classifica.

### Test

`pnpm test` esegue le prove sul lettore e sulla programmazione in ora italiana. Per includere la prova d’integrazione Drizzle, impostare `CATALOG_TEST_ADMIN_URL` su un server PostgreSQL di test. La suite crea un database dedicato, applica la migrazione ed elimina quel database al termine.

## Sviluppo locale

Avviare l’app con `pnpm dev` e aprire [localhost:3000](http://localhost:3000).
