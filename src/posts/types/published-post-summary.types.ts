export interface PublishedPostSummary {
  id: string;
  platformAccountId: string;
  platform: string;
  externalPostId: string;
  content: string | null;
  publishedAt: Date;
}
