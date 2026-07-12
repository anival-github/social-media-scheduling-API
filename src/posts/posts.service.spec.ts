import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { SocialPlatform } from '@prisma/client';
import { PublishedPostRepository } from './repositories/published-post.repository';
import { PostsService } from './posts.service';

describe('PostsService', () => {
  let service: PostsService;

  const publishedPostRepository = {
    findByIdWithAccountOrThrow: jest.fn(),
    createFromAccount: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostsService,
        {
          provide: PublishedPostRepository,
          useValue: publishedPostRepository,
        },
      ],
    }).compile();

    service = module.get<PostsService>(PostsService);
  });

  it('delegates to repository to load post with account', async () => {
    const post = {
      id: 'post-uuid',
      platform: SocialPlatform.YOUTUBE,
      platformAccount: { accessToken: 'token' },
      commentsCache: null,
    };
    publishedPostRepository.findByIdWithAccountOrThrow.mockResolvedValue(post);

    await expect(service.getByIdWithAccountOrThrow('post-uuid')).resolves.toBe(
      post,
    );
    expect(
      publishedPostRepository.findByIdWithAccountOrThrow,
    ).toHaveBeenCalledWith('post-uuid');
  });

  it('propagates not found from repository', async () => {
    publishedPostRepository.findByIdWithAccountOrThrow.mockRejectedValue(
      new NotFoundException('Published post missing not found'),
    );

    await expect(service.getByIdWithAccountOrThrow('missing')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('delegates createPublishedPost to repository', async () => {
    const created = {
      id: 'post-uuid',
      platformAccountId: 'account-uuid',
      platform: SocialPlatform.YOUTUBE,
      externalPostId: 'video-id',
      content: 'My video',
      publishedAt: new Date(),
    };
    publishedPostRepository.createFromAccount.mockResolvedValue(created);

    await expect(
      service.createPublishedPost({
        platformAccountId: 'account-uuid',
        externalPostId: 'video-id',
        content: 'My video',
      }),
    ).resolves.toBe(created);
  });
});
