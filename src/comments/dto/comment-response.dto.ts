import { SocialPlatform } from '@prisma/client';

export class CommentResponseDto {
  id: string;
  externalCommentId: string;
  authorName: string;
  authorExternalId?: string;
  content: string;
  platformCreatedAt: string;
  isReply: boolean;
  replyCount: number;
}

export class CommentsListMetaDto {
  postId: string;
  platform: SocialPlatform;
  cached: boolean;
  cachedAt?: string;
  nextCursor?: string;
}

export class CommentsListResponseDto {
  data: CommentResponseDto[];
  meta: CommentsListMetaDto;
}
