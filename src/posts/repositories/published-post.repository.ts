import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePublishedPostDto } from '../dto/create-published-post.dto';
import { PublishedPostSummary } from '../types/published-post-summary.types';
import { PublishedPostWithAccount } from '../types/published-post.types';

@Injectable()
export class PublishedPostRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createFromAccount(
    dto: CreatePublishedPostDto,
  ): Promise<PublishedPostSummary> {
    const account = await this.prisma.platformAccount.findUnique({
      where: { id: dto.platformAccountId },
    });

    if (!account) {
      throw new NotFoundException(
        `Platform account ${dto.platformAccountId} not found`,
      );
    }

    try {
      return await this.prisma.publishedPost.create({
        data: {
          platformAccountId: account.id,
          platform: account.platform,
          externalPostId: dto.externalPostId,
          publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : new Date(),
        },
        select: {
          id: true,
          platformAccountId: true,
          platform: true,
          externalPostId: true,
          publishedAt: true,
        },
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code: string }).code === 'P2002'
      ) {
        throw new UnprocessableEntityException(
          `A published post already exists for ${account.platform} post ${dto.externalPostId}`,
        );
      }

      throw error;
    }
  }

  async findByIdWithAccountOrThrow(
    postId: string,
  ): Promise<PublishedPostWithAccount> {
    const post = await this.prisma.publishedPost.findUnique({
      where: { id: postId },
      include: { platformAccount: true, commentsCache: true },
    });

    if (!post) {
      throw new NotFoundException(`Published post ${postId} not found`);
    }

    return post;
  }

  async findSummaryByIdOrThrow(postId: string): Promise<PublishedPostSummary> {
    const post = await this.prisma.publishedPost.findUnique({
      where: { id: postId },
      select: {
        id: true,
        platformAccountId: true,
        platform: true,
        externalPostId: true,
        publishedAt: true,
      },
    });

    if (!post) {
      throw new NotFoundException(`Published post ${postId} not found`);
    }

    return post;
  }
}
