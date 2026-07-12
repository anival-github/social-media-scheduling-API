export interface PlatformComment {
  externalCommentId: string;
  parentExternalId?: string;
  authorName: string;
  authorExternalId?: string;
  content: string;
  createdAt: Date;
  isReply: boolean;
}
