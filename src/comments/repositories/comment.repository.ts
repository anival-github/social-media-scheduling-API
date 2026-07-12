import { Injectable, NotFoundException } from '@nestjs/common';
import { Comment } from '@prisma/client';
import { PlatformComment } from '../../platforms/types/platform-comment.types';
import { PrismaService } from '../../prisma/prisma.service';
import { CommentWithReplyCount } from '../mappers/comment.mapper';

@Injectable()
export class CommentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findTopLevelByPostId(
    publishedPostId: string,
    limit: number,
  ): Promise<CommentWithReplyCount[]> {
    return this.prisma.comment.findMany({
      where: {
        publishedPostId,
        parentCommentId: null,
      },
      orderBy: { platformCreatedAt: 'desc' },
      take: limit,
      include: {
        _count: { select: { replies: true } },
      },
    });
  }

  async findByIdForPostOrThrow(
    commentId: string,
    publishedPostId: string,
  ): Promise<Comment> {
    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, publishedPostId },
    });

    if (!comment) {
      throw new NotFoundException(`Comment ${commentId} not found`);
    }

    return comment;
  }

  async upsertFromPlatform(
    publishedPostId: string,
    platformComments: PlatformComment[],
  ): Promise<void> {
    const externalIds = platformComments.map((c) => c.externalCommentId);
    const existing = await this.prisma.comment.findMany({
      where: {
        publishedPostId,
        externalCommentId: { in: externalIds },
      },
    });
    const existingByExternalId = new Set(
      existing.map((c) => c.externalCommentId),
    );

    for (const platformComment of platformComments) {
      const parentCommentId = await this.resolveParentId(
        publishedPostId,
        platformComment.parentExternalId,
      );

      const data = {
        authorName: platformComment.authorName,
        authorExternalId: platformComment.authorExternalId,
        content: platformComment.content,
        platformCreatedAt: platformComment.createdAt,
        isReply: platformComment.isReply,
        parentCommentId,
      };

      if (existingByExternalId.has(platformComment.externalCommentId)) {
        await this.prisma.comment.update({
          where: {
            publishedPostId_externalCommentId: {
              publishedPostId,
              externalCommentId: platformComment.externalCommentId,
            },
          },
          data,
        });
      } else {
        await this.prisma.comment.create({
          data: {
            publishedPostId,
            externalCommentId: platformComment.externalCommentId,
            ...data,
          },
        });
      }
    }
  }

  async createReply(
    publishedPostId: string,
    parentCommentId: string,
    platformReply: PlatformComment,
  ): Promise<CommentWithReplyCount> {
    return this.prisma.comment.create({
      data: {
        publishedPostId,
        externalCommentId: platformReply.externalCommentId,
        parentCommentId,
        authorName: platformReply.authorName,
        authorExternalId: platformReply.authorExternalId,
        content: platformReply.content,
        platformCreatedAt: platformReply.createdAt,
        isReply: true,
      },
      include: {
        _count: { select: { replies: true } },
      },
    });
  }

  private async resolveParentId(
    publishedPostId: string,
    parentExternalId?: string,
  ): Promise<string | undefined> {
    if (!parentExternalId) {
      return undefined;
    }

    const parent = await this.prisma.comment.findUnique({
      where: {
        publishedPostId_externalCommentId: {
          publishedPostId,
          externalCommentId: parentExternalId,
        },
      },
    });

    return parent?.id;
  }
}
