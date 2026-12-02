import { formatInr } from "@repo/types";

export { formatInr };
/** Admin forms take rupees; the API stores paise. */
export const toPaise = (rupees: string | number) => Math.round(Number(rupees) * 100);
export const toRupees = (paise: number) => (paise / 100).toString();
export const fmt = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
