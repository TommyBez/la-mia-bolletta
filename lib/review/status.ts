export const reviewActions = ["confirmed", "readmitted"] as const;
export type ReviewAction = (typeof reviewActions)[number];
export type ReviewStatus = "open" | ReviewAction;

export function canApplyDecision(status: ReviewStatus, action: ReviewAction) {
  return status !== action;
}
