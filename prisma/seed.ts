import { PrismaClient, SocialPlatform } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const account = await prisma.platformAccount.upsert({
    where: {
      platform_externalId: {
        platform: SocialPlatform.YOUTUBE,
        externalId: 'stub-youtube-channel',
      },
    },
    update: {},
    create: {
      platform: SocialPlatform.YOUTUBE,
      externalId: 'stub-youtube-channel',
      displayName: 'Stub YouTube Channel',
      accessToken: 'stub-access-token',
    },
  });

  const post = await prisma.publishedPost.upsert({
    where: {
      platform_externalPostId: {
        platform: SocialPlatform.YOUTUBE,
        externalPostId: 'stub-video-id',
      },
    },
    update: {},
    create: {
      platformAccountId: account.id,
      platform: SocialPlatform.YOUTUBE,
      externalPostId: 'stub-video-id',
      content: 'Seed video post for comment system testing',
      publishedAt: new Date('2026-07-01T12:00:00Z'),
    },
  });

  const comments = [
    {
      externalCommentId: 'youtube-comment-1',
      authorName: 'Alice Johnson',
      authorExternalId: 'youtube-user-alice',
      content: 'Great video!',
      platformCreatedAt: new Date('2026-07-10T10:00:00Z'),
      isReply: false,
    },
    {
      externalCommentId: 'youtube-comment-2',
      authorName: 'Bob Smith',
      authorExternalId: 'youtube-user-bob',
      content: 'Very helpful, thanks!',
      platformCreatedAt: new Date('2026-07-10T11:00:00Z'),
      isReply: false,
    },
  ];

  for (const comment of comments) {
    await prisma.comment.upsert({
      where: {
        publishedPostId_externalCommentId: {
          publishedPostId: post.id,
          externalCommentId: comment.externalCommentId,
        },
      },
      update: comment,
      create: {
        publishedPostId: post.id,
        ...comment,
      },
    });
  }

  console.log('Seed complete.');
  console.log(`Published post ID: ${post.id}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
