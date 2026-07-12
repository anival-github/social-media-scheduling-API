import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialPlatform } from '@prisma/client';
import {
  FetchCommentsOptions,
  FetchCommentsResult,
  ICommentPlatformAdapter,
} from '../interfaces/comment-platform-adapter.interface';
import { PlatformHttpClient } from '../http/platform-http.client';
import { PlatformComment } from '../types/platform-comment.types';
import { BaseStubCommentAdapter } from './base-stub-comment.adapter';

interface YoutubeCommentThreadListResponse {
  items?: YoutubeCommentThread[];
  nextPageToken?: string;
}

interface YoutubeCommentThread {
  id: string;
  snippet?: {
    topLevelComment?: YoutubeCommentResource;
  };
}

interface YoutubeCommentResource {
  id: string;
  snippet?: {
    authorDisplayName?: string;
    authorChannelId?: { value?: string };
    textDisplay?: string;
    publishedAt?: string;
    parentId?: string;
  };
}

interface YoutubeCommentInsertResponse {
  id: string;
  snippet?: {
    authorDisplayName?: string;
    authorChannelId?: { value?: string };
    textDisplay?: string;
    publishedAt?: string;
    parentId?: string;
  };
}

@Injectable()
export class YoutubeCommentAdapter implements ICommentPlatformAdapter {
  private readonly stubFallback = new YoutubeStubFallback();

  constructor(
    private readonly http: PlatformHttpClient,
    private readonly config: ConfigService,
  ) {}

  readonly platform = SocialPlatform.YOUTUBE;

  supportsComments(): boolean {
    return true;
  }

  fetchComments(
    externalPostId: string,
    accessToken: string,
    options?: FetchCommentsOptions,
  ): Promise<FetchCommentsResult> {
    if (!this.isLiveMode()) {
      return this.stubFallback.fetchComments(
        externalPostId,
        accessToken,
        options,
      );
    }

    return this.fetchLiveComments(externalPostId, accessToken, options);
  }

  postReply(
    externalCommentId: string,
    content: string,
    accessToken: string,
  ): Promise<PlatformComment> {
    if (!this.isLiveMode()) {
      return this.stubFallback.postReply(
        externalCommentId,
        content,
        accessToken,
      );
    }

    return this.postLiveReply(externalCommentId, content, accessToken);
  }

  private isLiveMode(): boolean {
    const mode = this.config.get<string>('YOUTUBE_ADAPTER_MODE');
    if (mode === 'stub') {
      return false;
    }
    if (mode === 'live') {
      return true;
    }

    return Boolean(this.config.get<string>('GOOGLE_CLIENT_ID'));
  }

  private async fetchLiveComments(
    videoId: string,
    accessToken: string,
    options?: FetchCommentsOptions,
  ): Promise<FetchCommentsResult> {
    const response = await this.http.request<YoutubeCommentThreadListResponse>(
      SocialPlatform.YOUTUBE,
      {
        method: 'GET',
        url: 'https://www.googleapis.com/youtube/v3/commentThreads',
        accessToken,
        params: {
          part: 'snippet',
          videoId,
          maxResults: options?.limit ?? 50,
          pageToken: options?.cursor,
          order: 'time',
          textFormat: 'plainText',
        },
      },
    );

    const comments = (response.items ?? [])
      .map((thread) => this.mapTopLevelComment(thread))
      .filter((comment): comment is PlatformComment => comment !== null);

    return {
      comments,
      nextCursor: response.nextPageToken,
    };
  }

  private async postLiveReply(
    parentCommentId: string,
    content: string,
    accessToken: string,
  ): Promise<PlatformComment> {
    const response = await this.http.request<YoutubeCommentInsertResponse>(
      SocialPlatform.YOUTUBE,
      {
        method: 'POST',
        url: 'https://www.googleapis.com/youtube/v3/comments',
        accessToken,
        params: { part: 'snippet' },
        data: {
          snippet: {
            parentId: parentCommentId,
            textOriginal: content,
          },
        },
      },
    );

    return this.mapInsertedComment(response, content);
  }

  private mapTopLevelComment(
    thread: YoutubeCommentThread,
  ): PlatformComment | null {
    const comment = thread.snippet?.topLevelComment;
    const snippet = comment?.snippet;
    if (!comment?.id || !snippet?.publishedAt) {
      return null;
    }

    return {
      externalCommentId: comment.id,
      authorName: snippet.authorDisplayName ?? 'Unknown',
      authorExternalId: snippet.authorChannelId?.value,
      content: snippet.textDisplay ?? '',
      createdAt: new Date(snippet.publishedAt),
      isReply: Boolean(snippet.parentId),
    };
  }

  private mapInsertedComment(
    comment: YoutubeCommentInsertResponse,
    fallbackContent: string,
  ): PlatformComment {
    const snippet = comment.snippet;

    return {
      externalCommentId: comment.id,
      parentExternalId: snippet?.parentId,
      authorName: snippet?.authorDisplayName ?? 'YouTube Channel',
      authorExternalId: snippet?.authorChannelId?.value,
      content: snippet?.textDisplay ?? fallbackContent,
      createdAt: snippet?.publishedAt
        ? new Date(snippet.publishedAt)
        : new Date(),
      isReply: true,
    };
  }
}

class YoutubeStubFallback extends BaseStubCommentAdapter {
  readonly platform = SocialPlatform.YOUTUBE;
}
