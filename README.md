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

Applicare la migrazione sul branch Neon scelto prima di attivare il cron con il deploy di produzione. Le variabili della connessione e dell’email sono server-side. [Schema Drizzle](lib/db/schema.ts) · [Configurazione Cron su Vercel](https://vercel.com/docs/cron-jobs)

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

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
