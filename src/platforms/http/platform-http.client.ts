import { Injectable, Logger } from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import axios, { AxiosRequestConfig, Method } from 'axios';
import { PlatformApiException } from '../../common/exceptions/platform-api.exception';
import { PlatformAuthException } from '../../common/exceptions/platform-auth.exception';

export interface PlatformHttpRequest {
  method: Method;
  url: string;
  accessToken?: string;
  params?: Record<string, string | number | undefined>;
  data?: unknown;
}

@Injectable()
export class PlatformHttpClient {
  private readonly logger = new Logger(PlatformHttpClient.name);

  async request<T>(
    platform: SocialPlatform,
    config: PlatformHttpRequest,
    retries = 2,
  ): Promise<T> {
    const axiosConfig: AxiosRequestConfig = {
      method: config.method,
      url: config.url,
      params: config.params,
      data: config.data,
      headers: config.accessToken
        ? { Authorization: `Bearer ${config.accessToken}` }
        : undefined,
      validateStatus: () => true,
    };

    for (let attempt = 0; attempt <= retries; attempt++) {
      const response = await axios.request<T>(axiosConfig);

      if (response.status >= 200 && response.status < 300) {
        return response.data;
      }

      if (response.status === 401 || response.status === 403) {
        throw new PlatformAuthException(
          platform,
          'Access token is invalid or expired. Reconnect the platform account.',
        );
      }

      if (response.status === 429 && attempt < retries) {
        const delayMs = Math.min(1000 * 2 ** attempt, 8000);
        this.logger.warn(
          `${platform} rate limited (429), retrying in ${delayMs}ms`,
        );
        await this.sleep(delayMs);
        continue;
      }

      const message = this.extractErrorMessage(response.data, response.status);
      throw new PlatformApiException(platform, message);
    }

    throw new PlatformApiException(
      platform,
      'Platform request failed after retries',
    );
  }

  private extractErrorMessage(data: unknown, status: number): string {
    if (typeof data === 'object' && data !== null) {
      const record = data as Record<string, unknown>;
      const error = record.error as Record<string, unknown> | undefined;
      if (typeof error?.message === 'string') {
        return error.message;
      }
      if (typeof record.message === 'string') {
        return record.message;
      }
    }

    return `Upstream request failed with status ${status}`;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
