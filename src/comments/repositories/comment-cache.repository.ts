import { Injectable } from '@nestjs/common';
import { CommentCache } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CommentCacheRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsert(
    publishedPostId: string,
    fetchedAt: Date,
    expiresAt: Date,
  ): Promise<CommentCache> {
    return this.prisma.commentCache.upsert({
      where: { publishedPostId },
      create: {
        publishedPostId,
        fetchedAt,
        expiresAt,
        lastSyncedAt: fetchedAt,
      },
      update: {
        fetchedAt,
        expiresAt,
        lastSyncedAt: fetchedAt,
      },
    });
  }
}
