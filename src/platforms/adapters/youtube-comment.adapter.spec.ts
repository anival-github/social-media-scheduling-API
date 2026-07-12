import { Test, TestingModule } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { SocialPlatform } from '@prisma/client';
import { PlatformHttpClient } from '../http/platform-http.client';
import { YoutubeCommentAdapter } from './youtube-comment.adapter';

describe('YoutubeCommentAdapter', () => {
  let adapter: YoutubeCommentAdapter;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => ({ YOUTUBE_ADAPTER_MODE: 'stub' })],
        }),
      ],
      providers: [YoutubeCommentAdapter, PlatformHttpClient],
    }).compile();

    adapter = module.get(YoutubeCommentAdapter);
  });

  it('returns stub comments in stub mode', async () => {
    const result = await adapter.fetchComments('video-id', 'token', {
      limit: 10,
    });

    expect(result.comments.length).toBeGreaterThan(0);
    expect(result.comments[0].externalCommentId).toContain('youtube-comment');
  });

  it('returns stub reply in stub mode', async () => {
    const reply = await adapter.postReply('parent-id', 'Thanks!', 'token');

    expect(reply.isReply).toBe(true);
    expect(reply.content).toBe('Thanks!');
    expect(reply.externalCommentId).toContain('youtube-reply');
  });

  it('supports comments', () => {
    expect(adapter.supportsComments()).toBe(true);
    expect(adapter.platform).toBe(SocialPlatform.YOUTUBE);
  });
});

describe('YoutubeCommentAdapter (live mode)', () => {
  let adapter: YoutubeCommentAdapter;
  const http = { request: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => ({ YOUTUBE_ADAPTER_MODE: 'live' })],
        }),
      ],
      providers: [
        YoutubeCommentAdapter,
        { provide: PlatformHttpClient, useValue: http },
      ],
    }).compile();

    adapter = module.get(YoutubeCommentAdapter);
  });

  it('maps commentThreads response to PlatformComment[]', async () => {
    http.request.mockResolvedValue({
      items: [
        {
          id: 'thread-1',
          snippet: {
            topLevelComment: {
              id: 'comment-1',
              snippet: {
                authorDisplayName: 'Alice',
                authorChannelId: { value: 'channel-alice' },
                textDisplay: 'Great video!',
                publishedAt: '2026-07-10T10:00:00Z',
              },
            },
          },
        },
      ],
      nextPageToken: 'next-page',
    });

    const result = await adapter.fetchComments('video-id', 'access-token', {
      limit: 25,
    });

    expect(http.request).toHaveBeenCalledWith(
      SocialPlatform.YOUTUBE,
      expect.objectContaining({
        method: 'GET',
        accessToken: 'access-token',
        params: {
          part: 'snippet',
          videoId: 'video-id',
          maxResults: 25,
          pageToken: undefined,
          order: 'time',
          textFormat: 'plainText',
        },
      }),
    );
    expect(result.nextCursor).toBe('next-page');
    expect(result.comments).toEqual([
      {
        externalCommentId: 'comment-1',
        authorName: 'Alice',
        authorExternalId: 'channel-alice',
        content: 'Great video!',
        createdAt: new Date('2026-07-10T10:00:00Z'),
        isReply: false,
      },
    ]);
  });

  it('skips malformed threads without a published comment', async () => {
    http.request.mockResolvedValue({
      items: [{ id: 'thread-bad', snippet: {} }],
    });

    const result = await adapter.fetchComments('video-id', 'access-token');

    expect(result.comments).toHaveLength(0);
  });

  it('maps an inserted reply from comments.insert', async () => {
    http.request.mockResolvedValue({
      id: 'reply-1',
      snippet: {
        parentId: 'comment-1',
        authorDisplayName: 'V A',
        textDisplay: 'Thanks!',
        publishedAt: '2026-07-11T09:00:00Z',
      },
    });

    const reply = await adapter.postReply(
      'comment-1',
      'Thanks!',
      'access-token',
    );

    expect(http.request).toHaveBeenCalledWith(
      SocialPlatform.YOUTUBE,
      expect.objectContaining({
        method: 'POST',
        data: { snippet: { parentId: 'comment-1', textOriginal: 'Thanks!' } },
      }),
    );
    expect(reply).toEqual({
      externalCommentId: 'reply-1',
      parentExternalId: 'comment-1',
      authorName: 'V A',
      authorExternalId: undefined,
      content: 'Thanks!',
      createdAt: new Date('2026-07-11T09:00:00Z'),
      isReply: true,
    });
  });
});
