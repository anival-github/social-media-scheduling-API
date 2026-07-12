import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { CommentsService } from './../src/comments/comments.service';
import {
  CommentResponseDto,
  CommentsListResponseDto,
} from './../src/comments/dto/comment-response.dto';
import { SocialPlatform } from '@prisma/client';
import { PrismaService } from './../src/prisma/prisma.service';

const mockPrismaService = {
  onModuleInit: jest.fn().mockResolvedValue(undefined),
  onModuleDestroy: jest.fn().mockResolvedValue(undefined),
};

describe('CommentsController (e2e)', () => {
  let app: INestApplication<App>;

  const commentsService = {
    getComments: jest.fn(),
    replyToComment: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrismaService)
      .overrideProvider(CommentsService)
      .useValue(commentsService)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /api/v1/posts/:postId/comments returns comment list', () => {
    commentsService.getComments.mockResolvedValue({
      data: [
        {
          id: 'comment-uuid',
          externalCommentId: 'yt-1',
          authorName: 'Alice',
          content: 'Great!',
          platformCreatedAt: '2026-07-10T10:00:00Z',
          isReply: false,
          replyCount: 0,
        },
      ],
      meta: {
        postId: 'post-uuid',
        platform: SocialPlatform.YOUTUBE,
        cached: false,
        cachedAt: '2026-07-12T10:00:00Z',
      },
    });

    return request(app.getHttpServer())
      .get('/api/v1/posts/550e8400-e29b-41d4-a716-446655440000/comments')
      .expect(200)
      .expect((res) => {
        const body = res.body as CommentsListResponseDto;
        expect(body.data).toHaveLength(1);
        expect(body.meta.platform).toBe(SocialPlatform.YOUTUBE);
      });
  });

  it('POST /api/v1/posts/:postId/comments/:commentId/replies creates reply', () => {
    commentsService.replyToComment.mockResolvedValue({
      id: 'reply-uuid',
      externalCommentId: 'yt-reply-1',
      authorName: 'API',
      content: 'Thanks!',
      platformCreatedAt: '2026-07-12T10:00:00Z',
      isReply: true,
      replyCount: 0,
    });

    return request(app.getHttpServer())
      .post(
        '/api/v1/posts/550e8400-e29b-41d4-a716-446655440000/comments/660e8400-e29b-41d4-a716-446655440001/replies',
      )
      .send({ content: 'Thanks!' })
      .expect(201)
      .expect((res) => {
        const body = res.body as CommentResponseDto;
        expect(body.content).toBe('Thanks!');
        expect(body.isReply).toBe(true);
      });
  });

  it('POST reply rejects empty content', () => {
    return request(app.getHttpServer())
      .post(
        '/api/v1/posts/550e8400-e29b-41d4-a716-446655440000/comments/660e8400-e29b-41d4-a716-446655440001/replies',
      )
      .send({ content: '' })
      .expect(400);
  });
});
