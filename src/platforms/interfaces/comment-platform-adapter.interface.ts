import { SocialPlatform } from '@prisma/client';
import { PlatformComment } from '../types/platform-comment.types';

export interface FetchCommentsOptions {
  limit?: number;
  cursor?: string;
}

export interface FetchCommentsResult {
  comments: PlatformComment[];
  nextCursor?: string;
}

export interface ICommentPlatformAdapter {
  readonly platform: SocialPlatform;
  supportsComments(): boolean;
  fetchComments(
    externalPostId: string,
    accessToken: string,
    options?: FetchCommentsOptions,
  ): Promise<FetchCommentsResult>;
  postReply(
    externalCommentId: string,
    content: string,
    accessToken: string,
  ): Promise<PlatformComment>;
}
