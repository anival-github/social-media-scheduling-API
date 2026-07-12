import { Logger } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import {
  FetchCommentsOptions,
  FetchCommentsResult,
  ICommentPlatformAdapter,
} from '../interfaces/comment-platform-adapter.interface';
import { PlatformComment } from '../types/platform-comment.types';

export abstract class BaseStubCommentAdapter implements ICommentPlatformAdapter {
  protected readonly logger = new Logger(this.constructor.name);

  abstract readonly platform: SocialPlatform;

  supportsComments(): boolean {
    return true;
  }

  fetchComments(
    externalPostId: string,
    _accessToken: string,
    options?: FetchCommentsOptions,
  ): Promise<FetchCommentsResult> {
    void _accessToken;
    this.logger.log(
      `fetchComments stub: post=${externalPostId}, limit=${options?.limit ?? 50}`,
    );

    const comments = this.buildStubComments(externalPostId);
    const limit = options?.limit ?? 50;

    return Promise.resolve({
      comments: comments.slice(0, limit),
      nextCursor: comments.length > limit ? 'stub-next-cursor' : undefined,
    });
  }

  postReply(
    externalCommentId: string,
    content: string,
    _accessToken: string,
  ): Promise<PlatformComment> {
    void _accessToken;
    this.logger.log(
      `postReply stub: parent=${externalCommentId}, content="${content}"`,
    );

    return Promise.resolve({
      externalCommentId: `${this.platform.toLowerCase()}-reply-${Date.now()}`,
      parentExternalId: externalCommentId,
      authorName: 'Scheduling API (stub)',
      authorExternalId: `stub-${this.platform.toLowerCase()}-account`,
      content,
      createdAt: new Date(),
      isReply: true,
    });
  }

  protected buildStubComments(externalPostId: string): PlatformComment[] {
    const prefix = this.platform.toLowerCase();

    return [
      {
        externalCommentId: `${prefix}-comment-1`,
        authorName: 'Alice Johnson',
        authorExternalId: `${prefix}-user-alice`,
        content: `Great post on ${this.platform}! (${externalPostId})`,
        createdAt: new Date('2026-07-10T10:00:00Z'),
        isReply: false,
      },
      {
        externalCommentId: `${prefix}-comment-2`,
        authorName: 'Bob Smith',
        authorExternalId: `${prefix}-user-bob`,
        content: 'Thanks for sharing this.',
        createdAt: new Date('2026-07-10T11:30:00Z'),
        isReply: false,
      },
      {
        externalCommentId: `${prefix}-comment-3`,
        parentExternalId: `${prefix}-comment-1`,
        authorName: 'Carol White',
        authorExternalId: `${prefix}-user-carol`,
        content: 'I agree with Alice!',
        createdAt: new Date('2026-07-10T12:00:00Z'),
        isReply: true,
      },
      {
        externalCommentId: `${prefix}-comment-4`,
        authorName: 'Dave Brown',
        authorExternalId: `${prefix}-user-dave`,
        content: 'Looking forward to more content.',
        createdAt: new Date('2026-07-11T09:15:00Z'),
        isReply: false,
      },
    ];
  }
}
