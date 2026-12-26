import { createContext, useContext } from "react";
import { hindi } from "@/lib/language";
export const Language = createContext("en");
const english = (s: string) => s;
export function useText(override?: string) {
  const lang = useContext(Language);
  return (override || lang) === "hi" ? hindi : english;
}
