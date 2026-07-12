import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PlatformTokenService } from '../auth/platform-token.service';
import { PlatformAdapterFactory } from '../platforms/factory/platform-adapter.factory';
import { PostsService } from '../posts/posts.service';
import { CommentCacheService } from './comment-cache.service';
import { CreateCommentReplyDto } from './dto/create-comment-reply.dto';
import {
  CommentResponseDto,
  CommentsListResponseDto,
} from './dto/comment-response.dto';
import { ListCommentsQueryDto } from './dto/list-comments-query.dto';
import { toCommentDto } from './mappers/comment.mapper';
import { CommentRepository } from './repositories/comment.repository';

@Injectable()
export class CommentsService {
  constructor(
    private readonly postsService: PostsService,
    private readonly commentRepository: CommentRepository,
    private readonly commentCacheService: CommentCacheService,
    private readonly adapterFactory: PlatformAdapterFactory,
    private readonly platformTokenService: PlatformTokenService,
  ) {}

  async getComments(
    postId: string,
    query: ListCommentsQueryDto,
  ): Promise<CommentsListResponseDto> {
    const post = await this.postsService.getByIdWithAccountOrThrow(postId);
    const adapter = this.adapterFactory.getAdapter(post.platform);

    if (!adapter.supportsComments()) {
      throw new UnprocessableEntityException(
        `Platform ${post.platform} does not support comments`,
      );
    }

    const useCache = !query.refresh && this.commentCacheService.isValid(post);
    let nextCursor: string | undefined;
    let cached = false;
    let cachedAt: string | undefined;

    if (useCache) {
      cached = true;
      cachedAt = this.commentCacheService.getCachedAt(post);
    } else {
      const accessToken = await this.platformTokenService.getValidAccessToken(
        post.platformAccount,
      );
      const result = await adapter.fetchComments(
        post.externalPostId,
        accessToken,
        {
          limit: query.limit,
          cursor: query.cursor,
        },
      );
      await this.commentRepository.upsertFromPlatform(post.id, result.comments);
      await this.commentCacheService.touch(post.id, post.platform);
      nextCursor = result.nextCursor;
      cachedAt = new Date().toISOString();
    }

    const comments = await this.commentRepository.findTopLevelByPostId(
      post.id,
      query.limit ?? 50,
    );

    return {
      data: comments.map(toCommentDto),
      meta: {
        postId: post.id,
        platform: post.platform,
        cached,
        cachedAt,
        nextCursor,
      },
    };
  }

  async replyToComment(
    postId: string,
    commentId: string,
    dto: CreateCommentReplyDto,
  ): Promise<CommentResponseDto> {
    const post = await this.postsService.getByIdWithAccountOrThrow(postId);
    const parent = await this.commentRepository.findByIdForPostOrThrow(
      commentId,
      post.id,
    );
    const adapter = this.adapterFactory.getAdapter(post.platform);

    if (!adapter.supportsComments()) {
      throw new UnprocessableEntityException(
        `Platform ${post.platform} does not support comments`,
      );
    }

    const accessToken = await this.platformTokenService.getValidAccessToken(
      post.platformAccount,
    );
    const platformReply = await adapter.postReply(
      parent.externalCommentId,
      dto.content,
      accessToken,
    );

    const reply = await this.commentRepository.createReply(
      post.id,
      parent.id,
      platformReply,
    );

    return toCommentDto(reply);
  }
}
