import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialPlatform } from '@prisma/client';
import { resolveCommentsCacheTtlMs } from '../common/config/comments-cache.config';
import { CommentCacheRepository } from './repositories/comment-cache.repository';
import { PublishedPostWithAccount } from '../posts/types/published-post.types';

@Injectable()
export class CommentCacheService {
  constructor(
    private readonly commentCacheRepository: CommentCacheRepository,
    private readonly config: ConfigService,
  ) {}

  isValid(post: PublishedPostWithAccount): boolean {
    if (!post.commentsCache) {
      return false;
    }

    return post.commentsCache.expiresAt.getTime() > Date.now();
  }

  getCachedAt(post: PublishedPostWithAccount): string | undefined {
    return post.commentsCache?.fetchedAt.toISOString();
  }

  async touch(
    publishedPostId: string,
    platform: SocialPlatform,
  ): Promise<void> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.getTtlMs(platform));

    await this.commentCacheRepository.upsert(publishedPostId, now, expiresAt);
  }

  private getTtlMs(platform: SocialPlatform): number {
    return resolveCommentsCacheTtlMs(platform, (key) =>
      this.config.get<string>(key),
    );
  }
}
