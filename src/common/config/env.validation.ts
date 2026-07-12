const HEX_32_BYTES = /^[0-9a-fA-F]{64}$/;

function isValidEncryptionKey(raw: string): boolean {
  if (HEX_32_BYTES.test(raw)) {
    return true;
  }

  try {
    return Buffer.from(raw, 'base64').length === 32;
  } catch {
    return false;
  }
}

/**
 * Fails fast at boot when the environment is misconfigured, rather than
 * surfacing errors on the first request. Wired into ConfigModule.forRoot.
 */
export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const errors: string[] = [];

  if (!config.DATABASE_URL) {
    errors.push('DATABASE_URL is required');
  }

  const mode = config.YOUTUBE_ADAPTER_MODE;
  if (mode !== undefined && mode !== 'stub' && mode !== 'live') {
    errors.push('YOUTUBE_ADAPTER_MODE must be "stub" or "live"');
  }

  const liveRequested = mode === 'live' || Boolean(config.GOOGLE_CLIENT_ID);
  if (liveRequested) {
    if (!config.GOOGLE_CLIENT_ID) {
      errors.push('GOOGLE_CLIENT_ID is required for live YouTube integration');
    }
    if (!config.GOOGLE_CLIENT_SECRET) {
      errors.push(
        'GOOGLE_CLIENT_SECRET is required for live YouTube integration',
      );
    }
    if (!config.TOKEN_ENCRYPTION_KEY) {
      errors.push('TOKEN_ENCRYPTION_KEY is required to encrypt OAuth tokens');
    }
  }

  const encryptionKey = config.TOKEN_ENCRYPTION_KEY;
  if (
    typeof encryptionKey === 'string' &&
    !isValidEncryptionKey(encryptionKey)
  ) {
    errors.push(
      'TOKEN_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64-encoded)',
    );
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n- ${errors.join('\n- ')}`,
    );
  }

  return config;
}
