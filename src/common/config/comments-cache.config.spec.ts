import { SocialPlatform } from '@prisma/client';
import {
  DEFAULT_COMMENTS_CACHE_TTL_MS,
  parseCommentsCacheTtlMs,
  resolveCommentsCacheTtlMs,
} from './comments-cache.config';

describe('parseCommentsCacheTtlMs', () => {
  it('returns default when env is unset', () => {
    expect(parseCommentsCacheTtlMs(undefined)).toBe(
      DEFAULT_COMMENTS_CACHE_TTL_MS,
    );
  });

  it('parses valid milliseconds', () => {
    expect(parseCommentsCacheTtlMs('60000')).toBe(60_000);
  });

  it('returns default for invalid values', () => {
    expect(parseCommentsCacheTtlMs('not-a-number')).toBe(
      DEFAULT_COMMENTS_CACHE_TTL_MS,
    );
    expect(parseCommentsCacheTtlMs('-1')).toBe(DEFAULT_COMMENTS_CACHE_TTL_MS);
  });
});

describe('resolveCommentsCacheTtlMs', () => {
  const env: Record<string, string> = {};

  beforeEach(() => {
    Object.keys(env).forEach((key) => delete env[key]);
  });

  const getEnv = (key: string) => env[key];

  it('uses platform-specific TTL when set', () => {
    env.COMMENTS_CACHE_TTL_MS_TWITTER = '60000';
    env.COMMENTS_CACHE_TTL_MS = '300000';

    expect(resolveCommentsCacheTtlMs(SocialPlatform.TWITTER, getEnv)).toBe(
      60_000,
    );
  });

  it('falls back to global TTL when platform key is unset', () => {
    env.COMMENTS_CACHE_TTL_MS = '120000';

    expect(resolveCommentsCacheTtlMs(SocialPlatform.YOUTUBE, getEnv)).toBe(
      120_000,
    );
  });

  it('falls back to default when nothing is set', () => {
    expect(resolveCommentsCacheTtlMs(SocialPlatform.INSTAGRAM, getEnv)).toBe(
      DEFAULT_COMMENTS_CACHE_TTL_MS,
    );
  });

  it('falls back to global when platform value is invalid', () => {
    env.COMMENTS_CACHE_TTL_MS_TWITTER = 'bad';
    env.COMMENTS_CACHE_TTL_MS = '180000';

    expect(resolveCommentsCacheTtlMs(SocialPlatform.TWITTER, getEnv)).toBe(
      180_000,
    );
  });
});
