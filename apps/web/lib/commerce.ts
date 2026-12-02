import type { PlanDto } from "@repo/types";
import { localName } from "./content";

export const planName = (p: Pick<PlanDto, "name" | "nameHi">, locale: string) =>
  localName(p, locale);
