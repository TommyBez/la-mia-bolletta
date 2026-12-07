import { open } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { Fuel } from "./fuel";
import { fuelSchema } from "./fuel-schema";

const baseUrl =
  "https://www.ilportaleofferte.it/portaleOfferte/resources/opendata/csv";
export type CatalogSource = { url: string; data: Buffer };

export type CatalogSources = { xml: CatalogSource; csv: CatalogSource };

async function readSource(
  url: string,
  maxBytes: number,
  sourceDir?: string,
): Promise<CatalogSource> {
  const checkSize = (length: number) => {
    if (length > maxBytes)
      throw new Error(
        `Fonte troppo grande per il passo di importazione: ${url} (limite ${maxBytes} byte)`,
      );
  };
  if (sourceDir !== undefined) {
    const file = url.slice(url.lastIndexOf("/") + 1);
    const handle = await open(join(sourceDir, file), "r");
    try {
      checkSize((await handle.stat()).size);
      return { url, data: await handle.readFile() };
    } finally {
      await handle.close();
    }
  }
  const response = await fetch(url, {
    headers: { "User-Agent": "la-mia-bolletta/importer" },
    signal: AbortSignal.timeout(60000),
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(`Download di ${url} fallito (HTTP ${response.status})`);
  if (!response.body) throw new Error(`Fonte vuota: ${url}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      checkSize(length);
      chunks.push(value);
    }
    return { url, data: Buffer.concat(chunks, length) };
  } finally {
    await reader.cancel();
  }
}

export async function loadSources(
  day: string,
  fuel: Fuel,
  sourceDir?: string,
): Promise<CatalogSources> {
  z.iso.date().parse(day);
  fuelSchema.parse(fuel);
  const folder = day.slice(0, 7).replace("-", "_");
  const stamp = day.replaceAll("-", "");
  // Both sources and their normalized records share a serverless step's memory.
  const [xml, csv] = await Promise.all([
    readSource(
      `${baseUrl}/offerteML/${folder}/PO_Offerte_${fuel}_MLIBERO_${stamp}.xml`,
      128 * 1024 * 1024,
      sourceDir,
    ),
    readSource(
      `${baseUrl}/parametriML/${folder}/PO_Parametri_Mercato_Libero_${fuel}_${stamp}.csv`,
      2 * 1024 * 1024,
      sourceDir,
    ),
  ]);
  return { xml, csv };
}
