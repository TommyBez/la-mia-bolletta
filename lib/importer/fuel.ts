export const fuels = ["E", "G"] as const;
export type Fuel = (typeof fuels)[number];

export const fuelLabels = { E: "Luce", G: "Gas" } satisfies Record<
  Fuel,
  string
>;
