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
