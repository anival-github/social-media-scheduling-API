import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'crypto';

const ENCRYPTED_PREFIX = 'enc:v1:';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

@Injectable()
export class TokenCryptoService {
  private readonly key: Buffer | null;

  constructor(private readonly config: ConfigService) {
    const raw = this.config.get<string>('TOKEN_ENCRYPTION_KEY');
    this.key = raw ? this.parseKey(raw) : null;
  }

  encrypt(plaintext: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    const payload = Buffer.concat([iv, authTag, encrypted]).toString(
      'base64url',
    );

    return `${ENCRYPTED_PREFIX}${payload}`;
  }

  decryptIfNeeded(value: string): string {
    if (!value.startsWith(ENCRYPTED_PREFIX)) {
      return value;
    }

    const key = this.requireKey();
    const payload = Buffer.from(
      value.slice(ENCRYPTED_PREFIX.length),
      'base64url',
    );
    const iv = payload.subarray(0, IV_LENGTH);
    const authTag = payload.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const ciphertext = payload.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString('utf8');
  }

  signState(nonce: string): string {
    const key = this.requireKey();
    const signature = createHmac('sha256', key)
      .update(nonce)
      .digest('base64url');

    return `${nonce}.${signature}`;
  }

  verifyState(state: string): boolean {
    const key = this.requireKey();
    const separator = state.lastIndexOf('.');
    if (separator <= 0) {
      return false;
    }

    const nonce = state.slice(0, separator);
    const signature = state.slice(separator + 1);
    const expected = createHmac('sha256', key)
      .update(nonce)
      .digest('base64url');

    return signature === expected;
  }

  private requireKey(): Buffer {
    if (!this.key) {
      throw new Error(
        'TOKEN_ENCRYPTION_KEY is required for token encryption and OAuth state',
      );
    }

    return this.key;
  }

  private parseKey(raw: string): Buffer {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }

    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32) {
      return decoded;
    }

    throw new Error(
      'TOKEN_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64-encoded)',
    );
  }
}
