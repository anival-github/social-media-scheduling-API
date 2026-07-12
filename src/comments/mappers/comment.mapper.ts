import { Comment } from '@prisma/client';
import { CommentResponseDto } from '../dto/comment-response.dto';

export type CommentWithReplyCount = Comment & {
  _count?: { replies: number };
};

export function toCommentDto(
  comment: CommentWithReplyCount,
): CommentResponseDto {
  return {
    id: comment.id,
    externalCommentId: comment.externalCommentId,
    authorName: comment.authorName,
    authorExternalId: comment.authorExternalId ?? undefined,
    content: comment.content,
    platformCreatedAt: comment.platformCreatedAt.toISOString(),
    isReply: comment.isReply,
    replyCount: comment._count?.replies ?? 0,
  };
}
