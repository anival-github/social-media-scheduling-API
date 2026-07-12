import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { ICommentPlatformAdapter } from '../interfaces/comment-platform-adapter.interface';
import { FacebookCommentAdapter } from '../adapters/facebook-comment.adapter';
import { InstagramCommentAdapter } from '../adapters/instagram-comment.adapter';
import { LinkedinCommentAdapter } from '../adapters/linkedin-comment.adapter';
import { TwitterCommentAdapter } from '../adapters/twitter-comment.adapter';
import { YoutubeCommentAdapter } from '../adapters/youtube-comment.adapter';

@Injectable()
export class PlatformAdapterFactory {
  private readonly adapters: Map<SocialPlatform, ICommentPlatformAdapter>;

  constructor(
    youtube: YoutubeCommentAdapter,
    instagram: InstagramCommentAdapter,
    twitter: TwitterCommentAdapter,
    facebook: FacebookCommentAdapter,
    linkedin: LinkedinCommentAdapter,
  ) {
    this.adapters = new Map<SocialPlatform, ICommentPlatformAdapter>([
      [SocialPlatform.YOUTUBE, youtube],
      [SocialPlatform.INSTAGRAM, instagram],
      [SocialPlatform.TWITTER, twitter],
      [SocialPlatform.FACEBOOK, facebook],
      [SocialPlatform.LINKEDIN, linkedin],
    ]);
  }

  getAdapter(platform: SocialPlatform): ICommentPlatformAdapter {
    const adapter = this.adapters.get(platform);
    if (!adapter) {
      throw new UnprocessableEntityException(
        `Platform ${platform} is not supported`,
      );
    }
    return adapter;
  }
}
