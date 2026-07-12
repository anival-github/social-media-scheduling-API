import { Injectable } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { BaseStubCommentAdapter } from './base-stub-comment.adapter';

@Injectable()
export class FacebookCommentAdapter extends BaseStubCommentAdapter {
  readonly platform = SocialPlatform.FACEBOOK;
}
