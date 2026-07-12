import { Injectable } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { BaseStubCommentAdapter } from './base-stub-comment.adapter';

@Injectable()
export class TwitterCommentAdapter extends BaseStubCommentAdapter {
  readonly platform = SocialPlatform.TWITTER;
}
