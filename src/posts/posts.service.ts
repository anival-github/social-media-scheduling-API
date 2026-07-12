import { Injectable } from '@nestjs/common';
import { CreatePublishedPostDto } from './dto/create-published-post.dto';
import { PublishedPostRepository } from './repositories/published-post.repository';
import { PublishedPostSummary } from './types/published-post-summary.types';
import { PublishedPostWithAccount } from './types/published-post.types';

@Injectable()
export class PostsService {
  constructor(
    private readonly publishedPostRepository: PublishedPostRepository,
  ) {}

  getByIdWithAccountOrThrow(postId: string): Promise<PublishedPostWithAccount> {
    return this.publishedPostRepository.findByIdWithAccountOrThrow(postId);
  }

  createPublishedPost(
    dto: CreatePublishedPostDto,
  ): Promise<PublishedPostSummary> {
    return this.publishedPostRepository.createFromAccount(dto);
  }

  getPublishedPost(postId: string): Promise<PublishedPostSummary> {
    return this.publishedPostRepository.findSummaryByIdOrThrow(postId);
  }
}
