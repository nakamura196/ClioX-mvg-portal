import { paidJobCost, paidJobDuration } from '@utils/paidCompute'

/**
 * Seconds to use for a job's footprint estimate (energy, water, carbon), so that it
 * matches the cost shown next to it.
 *
 * A paid job is ordered for paidJobDuration (300 s inside the env's limits) and its cost
 * upper bound is computed from that. The footprint used env.maxJobDuration (900 s), so the
 * same row showed 5 minutes of cost and 15 minutes of carbon (seen 2026-11-30 with two
 * paid environments). Free envs keep the fallback (the env's upper bound).
 */
export function estimateSeconds(env: any, fallback: number): number {
  if (env && paidJobCost(env)) return paidJobDuration(env)
  return fallback
}
