# La mia bolletta

## Importare i cataloghi luce e gas

Dalla radice del progetto, con Python 3.10 o successivo, questi comandi importano due edizioni del mercato libero domestico e mostrano cosa è cambiato.

```sh
python3 -m importer import --date 2026-12-02
python3 -m importer import --date 2026-12-03
python3 -m importer status
python3 -m importer diff --date 2026-12-03 --fuel E
python3 -m importer exclusions --fuel G
```

Il database SQLite persistente si trova in `data/catalogo.sqlite3`. Ogni comando accetta `--db PERCORSO`. L’import scarica l’XML delle offerte e il CSV dei parametri del giorno indicato. Con `--source-dir DIRECTORY` legge gli stessi file da disco con i nomi originali. L’opzione `--fuel E` o `--fuel G` limita l’importazione alla fornitura scelta. [Fonte dei cataloghi e archivio](https://www.ilportaleofferte.it/portaleOfferte/it/open-data.page)

Luce e gas vengono aggiornati separatamente. Se uno dei file manca o risulta illeggibile, il comando registra il motivo, restituisce un codice di uscita diverso da zero e mantiene l’ultima edizione completa della fornitura interessata. Una ricarica identica produce `unchanged` nel registro dei tentativi. I file originali sono conservati compressi con impronta SHA-256 e URL della fonte.

`diff` confronta l’ultima versione importata del giorno richiesto con l’edizione disponibile della data precedente più vicina. Mostra P.IVA e codice di ogni offerta entrata, uscita o modificata. Un recupero storico conserva l’edizione corrente. I parametri sono legati all’edizione, quindi un loro aggiornamento può riutilizzare le stesse revisioni delle offerte.

`status` mostra le offerte presenti nel catalogo interno. `excluded` indica un’esclusione per anomalia. L’elenco `exclusions` riporta il motivo e la prima edizione in cui ha determinato l’esclusione. Il vincolo segue la coppia venditore e codice per la stessa fornitura anche dopo un ritiro e una ricomparsa. `pending` indica che l’offerta attende il controllo delle note prima di poter entrare nella classifica cliente. Questa versione si esegue a richiesta.

Le prove della CLI usano un database temporaneo.

```sh
python3 -m unittest discover -s tests -v
```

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
