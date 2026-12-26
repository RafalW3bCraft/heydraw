export type Award = {
  mode: "prize" | "rehearsal";
  operator: string;
  sponsor: string;
  prize: string;
  value: string;
  eligibility: string;
  delivery: string;
  hours: number;
  version: string;
  url: string;
};
export function awardOf(rules: string): Award | null {
  return rules.startsWith("award-v1:") ? JSON.parse(rules.slice(9)) : null;
}
export function label(rules: string) {
  const a = awardOf(rules);
  return !a
    ? "Practice"
    : a.mode === "prize"
      ? "Real prize"
      : "Rehearsal · no prize";
}
export const phases = {
  invited: "Action needed",
  submitted: "Under review",
  correction: "Correction requested",
  approved: "Ready for dispatch",
  shipped: "Dispatched",
  disputed: "Delivery issue",
  received: "Received",
  declined: "Declined",
  expired: "Expired",
  rejected: "Ineligible",
  resolved: "Case closed",
};
export type Phase = keyof typeof phases;
export type Claim = {
  campaign: string;
  phase: Phase;
  deadline: number;
  version: number;
  updated: number;
  tracking: string | null;
  contact: string | null;
};
export type History = {
  campaign: string;
  phase: Phase;
  version: number;
  at_time: number;
  note: string;
};
export type Desk = {
  claims: Claim[];
  history: History[];
  notices: {
    id: string;
    campaign: string | null;
    message: string;
    has_case: number;
    seen: number;
    at_time: number;
  }[];
  email: string | null;
  pending: boolean;
  mailFailures: number;
  queued: number;
  enabled: boolean;
  mailAvailable: boolean;
  optedIn: boolean;
};
