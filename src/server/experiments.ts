import "server-only";
// Server side of experiments: which are active (owner console setting) and
// which variant this visitor sees. Pages call getVariant() while rendering and
// pass the result to <ExperimentTracker>, which saves it in the cookie.

import { cookies } from "next/headers";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { EXPERIMENTS, EXPERIMENT_COOKIE, controlOf, decodeAssignments, pickVariant } from "@/lib/experiments";

const SETTING_KEY = "experiments.active";

// Read on every homepage and pricing view: cached across requests, cleared
// when the owner console saves (setActiveExperiments).
export const activeExperiments = unstable_cache(readActiveExperiments, ["active-experiments"], {
  revalidate: 300,
  tags: ["platform-settings"],
});

async function readActiveExperiments(): Promise<string[]> {
  try {
    const row = await prisma.platformSetting.findUnique({ where: { key: SETTING_KEY } });
    const list = row ? (JSON.parse(row.value) as unknown) : [];
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === "string" && EXPERIMENTS.some((e) => e.id === id)) : [];
  } catch {
    return [];
  }
}

export async function setActiveExperiments(ids: string[]) {
  const clean = ids.filter((id) => EXPERIMENTS.some((e) => e.id === id));
  await prisma.platformSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: JSON.stringify(clean) },
    create: { key: SETTING_KEY, value: JSON.stringify(clean) },
  });
}

export type VariantResult = { experiment: string; variant: string; active: boolean };

/** The visitor's variant (control when the experiment is off). */
export async function getVariant(id: string): Promise<VariantResult> {
  const active = (await activeExperiments()).includes(id);
  const exp = EXPERIMENTS.find((e) => e.id === id);
  if (!exp || !active) return { experiment: id, variant: controlOf(id), active: false };
  const jar = await cookies();
  const current = decodeAssignments(jar.get(EXPERIMENT_COOKIE)?.value)[id];
  return { experiment: id, variant: current ?? pickVariant(exp, Math.random()), active: true };
}
