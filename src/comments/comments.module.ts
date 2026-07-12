import { Module } from '@nestjs/common';
import { PlatformsModule } from '../platforms/platforms.module';
import { PostsModule } from '../posts/posts.module';
import { CommentCacheService } from './comment-cache.service';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { CommentCacheRepository } from './repositories/comment-cache.repository';
import { CommentRepository } from './repositories/comment.repository';

@Module({
  imports: [PostsModule, PlatformsModule],
  controllers: [CommentsController],
  providers: [
    CommentsService,
    CommentCacheService,
    CommentRepository,
    CommentCacheRepository,
  ],
})
export class CommentsModule {}
