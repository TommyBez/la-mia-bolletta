export function compareEconomicDuration(
  xmlDuration: unknown,
  statedMonths: number,
) {
  const value = typeof xmlDuration === "string" && xmlDuration.trim();
  if (!value || !/^(?:-1|\d{1,3})$/.test(value) || Number(value) === 0)
    throw new Error(
      "Durata strutturata delle condizioni economiche non verificabile.",
    );

  const months = Number(value);
  if (months === statedMonths) return undefined;
  const describe = (duration: number) =>
    duration === -1 ? "durata indeterminata" : `${duration} mesi`;
  return `Il campo DURATA indica ${describe(months)} per le condizioni economiche iniziali, la nota dichiara ${describe(statedMonths)}.`;
}
