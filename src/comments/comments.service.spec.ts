import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SocialPlatform } from '@prisma/client';
import { PlatformTokenService } from '../auth/platform-token.service';
import { PlatformAdapterFactory } from '../platforms/factory/platform-adapter.factory';
import { PostsService } from '../posts/posts.service';
import { CommentCacheService } from './comment-cache.service';
import { CommentsService } from './comments.service';
import { CommentRepository } from './repositories/comment.repository';

describe('CommentsService', () => {
  let service: CommentsService;

  const mockPost = {
    id: 'post-uuid',
    platform: SocialPlatform.YOUTUBE,
    externalPostId: 'stub-video-id',
    platformAccount: { accessToken: 'token' },
    commentsCache: null,
  };

  const mockAdapter = {
    supportsComments: jest.fn().mockReturnValue(true),
    fetchComments: jest.fn().mockResolvedValue({
      comments: [
        {
          externalCommentId: 'yt-1',
          authorName: 'Alice',
          content: 'Nice!',
          createdAt: new Date(),
          isReply: false,
        },
      ],
      nextCursor: undefined,
    }),
    postReply: jest.fn().mockResolvedValue({
      externalCommentId: 'yt-reply-1',
      authorName: 'API',
      content: 'Thanks!',
      createdAt: new Date(),
      isReply: true,
    }),
  };

  const postsService = {
    getByIdWithAccountOrThrow: jest.fn(),
  };

  const commentRepository = {
    findTopLevelByPostId: jest.fn(),
    findByIdForPostOrThrow: jest.fn(),
    upsertFromPlatform: jest.fn(),
    createReply: jest.fn(),
  };

  const commentCacheService = {
    isValid: jest.fn(),
    getCachedAt: jest.fn(),
    touch: jest.fn(),
  };

  const adapterFactory = {
    getAdapter: jest.fn().mockReturnValue(mockAdapter),
  };

  const platformTokenService = {
    getValidAccessToken: jest.fn().mockResolvedValue('token'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommentsService,
        { provide: PostsService, useValue: postsService },
        { provide: CommentRepository, useValue: commentRepository },
        { provide: CommentCacheService, useValue: commentCacheService },
        { provide: PlatformAdapterFactory, useValue: adapterFactory },
        { provide: PlatformTokenService, useValue: platformTokenService },
      ],
    }).compile();

    service = module.get<CommentsService>(CommentsService);
  });

  it('fetches from adapter on cache miss', async () => {
    postsService.getByIdWithAccountOrThrow.mockResolvedValue(mockPost);
    commentCacheService.isValid.mockReturnValue(false);
    commentRepository.findTopLevelByPostId.mockResolvedValue([
      {
        id: 'comment-uuid',
        externalCommentId: 'yt-1',
        authorName: 'Alice',
        authorExternalId: null,
        content: 'Nice!',
        platformCreatedAt: new Date(),
        isReply: false,
        _count: { replies: 0 },
      },
    ]);

    const result = await service.getComments('post-uuid', { refresh: false });

    expect(mockAdapter.fetchComments).toHaveBeenCalled();
    expect(commentRepository.upsertFromPlatform).toHaveBeenCalled();
    expect(commentCacheService.touch).toHaveBeenCalled();
    expect(result.meta.cached).toBe(false);
    expect(result.data).toHaveLength(1);
  });

  it('uses cache when valid and refresh is false', async () => {
    postsService.getByIdWithAccountOrThrow.mockResolvedValue({
      ...mockPost,
      commentsCache: {
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    commentCacheService.isValid.mockReturnValue(true);
    commentCacheService.getCachedAt.mockReturnValue('2026-07-12T10:00:00Z');
    commentRepository.findTopLevelByPostId.mockResolvedValue([]);

    const result = await service.getComments('post-uuid', { refresh: false });

    expect(mockAdapter.fetchComments).not.toHaveBeenCalled();
    expect(result.meta.cached).toBe(true);
  });

  it('bypasses cache when refresh is true', async () => {
    postsService.getByIdWithAccountOrThrow.mockResolvedValue({
      ...mockPost,
      commentsCache: {
        fetchedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    commentCacheService.isValid.mockReturnValue(true);
    commentRepository.findTopLevelByPostId.mockResolvedValue([]);

    await service.getComments('post-uuid', { refresh: true });

    expect(mockAdapter.fetchComments).toHaveBeenCalled();
  });

  it('reply flow is write-through via adapter', async () => {
    postsService.getByIdWithAccountOrThrow.mockResolvedValue(mockPost);
    commentRepository.findByIdForPostOrThrow.mockResolvedValue({
      id: 'parent-uuid',
      externalCommentId: 'yt-parent',
    });
    commentRepository.createReply.mockResolvedValue({
      id: 'reply-uuid',
      externalCommentId: 'yt-reply-1',
      authorName: 'API',
      authorExternalId: null,
      content: 'Thanks!',
      platformCreatedAt: new Date(),
      isReply: true,
      _count: { replies: 0 },
    });

    const result = await service.replyToComment('post-uuid', 'parent-uuid', {
      content: 'Thanks!',
    });

    expect(mockAdapter.postReply).toHaveBeenCalledWith(
      'yt-parent',
      'Thanks!',
      'token',
    );
    expect(commentRepository.createReply).toHaveBeenCalled();
    expect(result.content).toBe('Thanks!');
  });

  it('throws when post not found', async () => {
    postsService.getByIdWithAccountOrThrow.mockRejectedValue(
      new NotFoundException('Published post missing not found'),
    );

    await expect(
      service.getComments('missing', { refresh: false }),
    ).rejects.toThrow(NotFoundException);
  });
});
