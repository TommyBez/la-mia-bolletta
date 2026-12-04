export const catalogSlots = ["primary", "retry"] as const;
export type Slot = (typeof catalogSlots)[number];
