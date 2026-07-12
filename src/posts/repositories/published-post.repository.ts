import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { PublishedPostWithAccount } from '../types/published-post.types';

@Injectable()
export class PublishedPostRepository {
  constructor(private readonly prisma: PrismaService) {}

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
}
