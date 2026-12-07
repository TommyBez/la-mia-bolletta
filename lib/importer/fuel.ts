export const fuels = ["E", "G"] as const;
export type Fuel = (typeof fuels)[number];
