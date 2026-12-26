export type Member = {
  id: string;
  handle: string;
  nickname: string;
  role: "member" | "admin";
  alerts: number;
  joined: number;
};
export type TicketMessage = {
  id: string;
  body: string;
  answer: string | null;
  at_time: number;
};
export type Audit = {
  action: string;
  subject: string;
  at_time: number;
  actor: string;
};
export type Account = Member & { sessions: number };
export const policies = [
  "terms",
  "privacy",
  "cookies",
  "rules",
  "about",
  "contact",
  "fairness",
] as const;
export const rules = "preview-v1";
export const themes = ["Audio", "Photography", "Outdoors", "Design"] as const;
export const emptyProfile = {
  language: "",
  fullName: "",
  address: "",
  city: "",
  postal: "",
  country: "",
  avatar: "",
};
