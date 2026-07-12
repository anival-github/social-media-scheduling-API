import { Injectable } from '@nestjs/common';
import { PublishedPostRepository } from './repositories/published-post.repository';
import { PublishedPostWithAccount } from './types/published-post.types';

@Injectable()
export class PostsService {
  constructor(
    private readonly publishedPostRepository: PublishedPostRepository,
  ) {}

  getByIdWithAccountOrThrow(postId: string): Promise<PublishedPostWithAccount> {
    return this.publishedPostRepository.findByIdWithAccountOrThrow(postId);
  }
}
