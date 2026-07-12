import { Module } from '@nestjs/common';
import { PublishedPostRepository } from './repositories/published-post.repository';
import { PostsService } from './posts.service';

@Module({
  providers: [PostsService, PublishedPostRepository],
  exports: [PostsService],
})
export class PostsModule {}
