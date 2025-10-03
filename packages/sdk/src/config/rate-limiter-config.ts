/**
 * Rate limiter configuration management
 */

import { RateLimiterConfig, DEFAULT_RATE_LIMITER_CONFIGS } from "../utils/rate-limiter";

export type RateLimiterPreset = "conservative" | "moderate" | "aggressive" | "custom";

export interface RateLimiterSettings {
  /**
   * Preset configuration to use
   */
  preset: RateLimiterPreset;

  /**
   * Custom configuration (only used when preset is 'custom')
   */
  custom?: RateLimiterConfig;
}

/**
 * Environment variable names for rate limiter configuration
 */
export const RATE_LIMITER_ENV_VARS = {
  PRESET: "CRUNCH_RATE_LIMITER_PRESET",
  MAX_REQUESTS: "CRUNCH_RATE_LIMITER_MAX_REQUESTS",
  WINDOW_MS: "CRUNCH_RATE_LIMITER_WINDOW_MS",
  DELAY_MS: "CRUNCH_RATE_LIMITER_DELAY_MS",
} as const;

/**
 * Get rate limiter configuration from environment variables or defaults
 */
export function getRateLimiterConfig(): RateLimiterConfig {
  // Check for preset from environment
  const presetEnv = process.env[RATE_LIMITER_ENV_VARS.PRESET] as RateLimiterPreset;

  // If custom config is specified via env vars
  const maxRequestsEnv = process.env[RATE_LIMITER_ENV_VARS.MAX_REQUESTS];
  const windowMsEnv = process.env[RATE_LIMITER_ENV_VARS.WINDOW_MS];
  const delayMsEnv = process.env[RATE_LIMITER_ENV_VARS.DELAY_MS];

  if (maxRequestsEnv || windowMsEnv || delayMsEnv) {
    // Use custom configuration from environment
    return {
      maxRequests: maxRequestsEnv ? parseInt(maxRequestsEnv, 10) : 20,
      windowMs: windowMsEnv ? parseInt(windowMsEnv, 10) : 5000,
      delayMs: delayMsEnv ? parseInt(delayMsEnv, 10) : 50,
    };
  }

  // Use preset configuration
  switch (presetEnv) {
    case "conservative":
      return DEFAULT_RATE_LIMITER_CONFIGS.conservative;
    case "aggressive":
      return DEFAULT_RATE_LIMITER_CONFIGS.aggressive;
    case "moderate":
      return DEFAULT_RATE_LIMITER_CONFIGS.moderate;
    default:
      return DEFAULT_RATE_LIMITER_CONFIGS.conservative;
  }
}

/**
 * Create rate limiter settings from configuration
 */
export function createRateLimiterSettings(
  preset: RateLimiterPreset = "moderate",
  customConfig?: RateLimiterConfig
): RateLimiterSettings {
  return {
    preset,
    custom: preset === "custom" ? customConfig : undefined,
  };
}

/**
 * Resolve rate limiter configuration from settings
 */
export function resolveRateLimiterConfig(settings: RateLimiterSettings): RateLimiterConfig {
  if (settings.preset === "custom" && settings.custom) {
    return settings.custom;
  }

  switch (settings.preset) {
    case "conservative":
      return DEFAULT_RATE_LIMITER_CONFIGS.conservative;
    case "aggressive":
      return DEFAULT_RATE_LIMITER_CONFIGS.aggressive;
    case "moderate":
      return DEFAULT_RATE_LIMITER_CONFIGS.moderate;
    default:
      return DEFAULT_RATE_LIMITER_CONFIGS.moderate;
  }
}
