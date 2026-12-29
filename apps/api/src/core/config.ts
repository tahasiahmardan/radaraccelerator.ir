/** Typed environment. Read once; fail fast on unsafe combinations. */
export interface AppConfig {
  /** APP_ENV: where this instance runs. Staging runs a production build with test helpers allowed. */
  env: 'development' | 'test' | 'staging' | 'production';
  port: number;
  databaseUrl: string;
  webOrigin: string;
  /** Content automation is disabled unless both values are configured on the API. */
  contentPublisher?: { actorId: string; keyHash: string };
  /** Dev/test only. */
  otpFixedCode: string | null;
  cookieSecure: boolean;
  sessionDays: number;
  otpResendSeconds: number;
  otpMaxPerHour: number;
  /** Codes one IP address may request per hour, across all numbers (limits SMS abuse on sign-up). */
  otpMaxPerIpHour: number;
  /** Contact-form messages one IP address may send per hour (D-13). */
  contactMaxPerIpHour: number;
  /** Where uploaded files are kept (P-35): a disk folder (a mounted volume in production) or S3-compatible storage. */
  /**
   * Online payments (P-56). The test gateway moves no real money, so it is off on production; secret keys of a
   * real provider come only from the environment and are never stored in the database or shown in the panel.
   */
  payments: { testGatewayAllowed: boolean };
  /**
   * Backups (P-67): a folder on a mounted volume, separate from the files folder. The daily schedule runs inside
   * the API process (one instance); tests turn it off.
   */
  backup: { dir: string; scheduler: boolean };
  files:
    | { driver: 'disk'; dir: string }
    | { driver: 's3'; bucket: string; region: string; endpoint: string | null; accessKeyId: string; secretAccessKey: string; forcePathStyle: boolean };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = (env.APP_ENV ?? (env.NODE_ENV === 'production' ? 'production' : env.NODE_ENV ?? 'development')) as AppConfig['env'];
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  const otpFixedCode = env.OTP_DEV_FIXED_CODE?.trim() || null;
  if (nodeEnv === 'production' && otpFixedCode) {
    throw new Error('OTP_DEV_FIXED_CODE must not be set when APP_ENV=production');
  }
  const actorId = env.CONTENT_PUBLISHER_USER_ID?.trim();
  const keyHash = env.CONTENT_PUBLISHER_KEY_SHA256?.trim();
  if ((actorId || keyHash) && (!actorId || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(actorId)
    || !keyHash || !/^[a-f0-9]{64}$/i.test(keyHash))) {
    throw new Error('Configure both CONTENT_PUBLISHER_USER_ID (UUID) and CONTENT_PUBLISHER_KEY_SHA256 (hex digest)');
  }
  return {
    ...(actorId && keyHash ? { contentPublisher: { actorId, keyHash } } : {}),
    env: nodeEnv,
    port: Number(env.PORT ?? 4000),
    databaseUrl,
    webOrigin: env.WEB_ORIGIN ?? 'http://localhost:3000',
    otpFixedCode,
    cookieSecure: nodeEnv === 'production' || nodeEnv === 'staging',
    sessionDays: Number(env.SESSION_DAYS ?? 30),
    // Relaxed only for automated browser tests; production keeps the defaults.
    otpResendSeconds: nodeEnv === 'production' ? 60 : Number(env.OTP_RESEND_SECONDS ?? 60),
    otpMaxPerHour: nodeEnv === 'production' ? 5 : Number(env.OTP_MAX_PER_HOUR ?? 5),
    otpMaxPerIpHour: nodeEnv === 'production' ? 30 : Number(env.OTP_MAX_PER_IP_HOUR ?? env.OTP_MAX_PER_HOUR ?? 30),
    contactMaxPerIpHour: nodeEnv === 'production' ? 5 : Number(env.CONTACT_MAX_PER_IP_HOUR ?? 5),
    payments: { testGatewayAllowed: nodeEnv !== 'production' },
    files: filesConfig(env, nodeEnv),
    backup: backupConfig(env, nodeEnv),
  };
}

function backupConfig(env: NodeJS.ProcessEnv, nodeEnv: AppConfig['env']): AppConfig['backup'] {
  const dir = env.BACKUP_DIR?.trim();
  if (!dir && nodeEnv === 'production') throw new Error('BACKUP_DIR is required when APP_ENV=production');
  return { dir: dir || '.data/backups', scheduler: nodeEnv !== 'test' && env.BACKUP_SCHEDULER !== 'off' };
}

function filesConfig(env: NodeJS.ProcessEnv, nodeEnv: AppConfig['env']): AppConfig['files'] {
  if ((env.FILES_DRIVER ?? 'disk') === 's3') {
    const need = (k: string) => {
      const v = env[k]?.trim();
      if (!v) throw new Error(`${k} is required when FILES_DRIVER=s3`);
      return v;
    };
    return {
      driver: 's3',
      bucket: need('FILES_S3_BUCKET'),
      region: env.FILES_S3_REGION?.trim() || 'us-east-1',
      endpoint: env.FILES_S3_ENDPOINT?.trim() || null,
      accessKeyId: need('FILES_S3_ACCESS_KEY_ID'),
      secretAccessKey: need('FILES_S3_SECRET_ACCESS_KEY'),
      forcePathStyle: env.FILES_S3_PATH_STYLE !== 'false',
    };
  }
  const dir = env.FILES_DIR?.trim();
  // Production must say where files live, so they never end up inside a throwaway container layer.
  if (!dir && nodeEnv === 'production') throw new Error('FILES_DIR (or FILES_DRIVER=s3) is required when APP_ENV=production');
  return { driver: 'disk', dir: dir || '.data/files' };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
