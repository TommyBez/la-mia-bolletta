export function* batches<T>(rows: readonly T[], size: number) {
  for (let offset = 0; offset < rows.length; offset += size) {
    yield rows.slice(offset, offset + size);
  }
}
