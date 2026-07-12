import { Prisma } from '@prisma/client';

export type PublishedPostWithAccount = Prisma.PublishedPostGetPayload<{
  include: { platformAccount: true; commentsCache: true };
}>;
