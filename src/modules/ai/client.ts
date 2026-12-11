import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * The one place the app talks to Claude. AI is an enhancement, never a
 * dependency: with no ANTHROPIC_API_KEY every feature falls back to the
 * deterministic planner, the same way Redis degrades to a cache miss.
 */
export const AI_MODEL = "claude-opus-5-5";

/**
 * On a policy decline the API re-runs the request on a fallback model chosen
 * by refusal category, inside the same call.
 */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function aiEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const globalForAi = globalThis as unknown as { __destinyAnthropic?: Anthropic };

/** Cached across hot reloads, like the Postgres pool. */
export function aiClient() {
  globalForAi.__destinyAnthropic ??= new Anthropic({
    // A traveller is waiting on these; fail over to the rules-based path
    // rather than hang the page.
    timeout: 45_000,
    maxRetries: 1,
  });
  return globalForAi.__destinyAnthropic;
}

/** Logs an AI failure without request content, which may hold personal details. */
export function logAiError(where: string, error: unknown) {
  if (error instanceof Anthropic.RateLimitError) {
    console.warn(`[ai:${where}] rate limited`);
  } else if (error instanceof Anthropic.AuthenticationError) {
    console.warn(`[ai:${where}] authentication failed — check ANTHROPIC_API_KEY`);
  } else if (error instanceof Anthropic.APIError) {
    console.warn(`[ai:${where}] API error ${error.status}`);
  } else {
    console.warn(`[ai:${where}] ${error instanceof Error ? error.name : "unknown error"}`);
  }
}
