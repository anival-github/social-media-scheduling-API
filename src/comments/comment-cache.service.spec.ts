import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { SocialPlatform } from '@prisma/client';
import { CommentCacheService } from './comment-cache.service';
import { CommentCacheRepository } from './repositories/comment-cache.repository';

describe('CommentCacheService', () => {
  let service: CommentCacheService;

  const commentCacheRepository = {
    upsert: jest.fn(),
  };

  const configService = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        COMMENTS_CACHE_TTL_MS: '300000',
        COMMENTS_CACHE_TTL_MS_YOUTUBE: '120000',
      };
      return values[key];
    }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentCacheService,
        { provide: CommentCacheRepository, useValue: commentCacheRepository },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<CommentCacheService>(CommentCacheService);
  });

  it('returns false when cache metadata is missing', () => {
    expect(service.isValid({ commentsCache: null })).toBe(false);
  });

  it('returns true when cache has not expired', () => {
    expect(
      service.isValid({
        commentsCache: { expiresAt: new Date(Date.now() + 60_000) },
      }),
    ).toBe(true);
  });

  it('uses per-platform TTL when touching cache', async () => {
    await service.touch('post-id', SocialPlatform.YOUTUBE);

    expect(commentCacheRepository.upsert).toHaveBeenCalledWith(
      'post-id',
      expect.any(Date),
      expect.any(Date),
    );

    const [, fetchedAt, expiresAt] = commentCacheRepository.upsert.mock
      .calls[0] as [string, Date, Date];
    expect(expiresAt.getTime() - fetchedAt.getTime()).toBe(120_000);
  });
});
