import { Module } from '@nestjs/common';
import { FacebookCommentAdapter } from './adapters/facebook-comment.adapter';
import { InstagramCommentAdapter } from './adapters/instagram-comment.adapter';
import { LinkedinCommentAdapter } from './adapters/linkedin-comment.adapter';
import { TwitterCommentAdapter } from './adapters/twitter-comment.adapter';
import { YoutubeCommentAdapter } from './adapters/youtube-comment.adapter';
import { PlatformAdapterFactory } from './factory/platform-adapter.factory';

@Module({
  providers: [
    YoutubeCommentAdapter,
    InstagramCommentAdapter,
    TwitterCommentAdapter,
    FacebookCommentAdapter,
    LinkedinCommentAdapter,
    PlatformAdapterFactory,
  ],
  exports: [PlatformAdapterFactory],
})
export class PlatformsModule {}
