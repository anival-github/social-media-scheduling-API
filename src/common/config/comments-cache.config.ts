import { SocialPlatform } from '@prisma/client';

export const COMMENTS_CACHE_TTL_MS_KEY = 'COMMENTS_CACHE_TTL_MS';

/** Fallback when env is unset or invalid (5 minutes). */
export const DEFAULT_COMMENTS_CACHE_TTL_MS = 5 * 60 * 1000;

export function platformCacheTtlEnvKey(platform: SocialPlatform): string {
  return `COMMENTS_CACHE_TTL_MS_${platform}`;
}

export function parseCommentsCacheTtlMs(raw: string | undefined): number {
  if (raw === undefined || raw === '') {
    return DEFAULT_COMMENTS_CACHE_TTL_MS;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_COMMENTS_CACHE_TTL_MS;
  }

  return parsed;
}

/**
 * Resolves TTL for a platform: platform-specific env → global env → default.
 * Env keys: COMMENTS_CACHE_TTL_MS_YOUTUBE, COMMENTS_CACHE_TTL_MS_INSTAGRAM, etc.
 */
export function resolveCommentsCacheTtlMs(
  platform: SocialPlatform,
  getEnv: (key: string) => string | undefined,
): number {
  const platformValue = getEnv(platformCacheTtlEnvKey(platform));
  if (platformValue !== undefined && platformValue !== '') {
    const parsed = Number(platformValue);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return parseCommentsCacheTtlMs(getEnv(COMMENTS_CACHE_TTL_MS_KEY));
}
