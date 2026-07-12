import { Module } from '@nestjs/common';
import { PublishedPostRepository } from './repositories/published-post.repository';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';

@Module({
  controllers: [PostsController],
  providers: [PostsService, PublishedPostRepository],
  exports: [PostsService],
})
export class PostsModule {}
