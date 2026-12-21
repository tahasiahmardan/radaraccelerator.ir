import { Injectable, Logger } from '@nestjs/common';
import type { AppConfig } from '../../core/config.js';
import { FARAZSMS_ENV, FarazSmsTransport, readFarazSmsConfig } from './faraz-sms.transport.js';

/** Provider-independent SMS port. Real and test providers implement this. */
export abstract class SmsSender {
  abstract sendOtp(mobile: string, code: string): Promise<void>;
  /** A notification text (7.4b). Only called while describe().live is true. */
  abstract sendText(mobile: string, text: string): Promise<void>;
  /** For the system status page (P-68): which provider sends, and whether messages really leave the server. */
  abstract describe(): { provider: string; live: boolean; secrets: string[] };
}

/** Development/test adapter: writes the code to the log instead of sending an SMS. */
@Injectable()
export class LogSmsSender extends SmsSender {
  private readonly logger = new Logger('SMS');

  async sendOtp(mobile: string, code: string): Promise<void> {
    this.logger.log(`OTP for ${mobile}: ${code}`);
  }

  async sendText(mobile: string, text: string): Promise<void> {
    this.logger.log(`SMS to ${mobile}: ${text}`);
  }

  describe() {
    return { provider: 'ثبت در لاگ سرور (بدون ارسال واقعی)', live: false, secrets: [] };
  }
}

/** Disabled in production until real SMS is configured. No code or number is printed. */
export class DisabledSmsSender extends SmsSender {
  private readonly logger = new Logger('SMS');

  async sendOtp(_mobile: string, _code: string): Promise<void> {
    this.logger.warn('OTP SMS not sent: real SMS provider is not configured.');
  }

  async sendText(_mobile: string, _text: string): Promise<void> {
    throw new Error('سرویس پیامک فعال نیست.');
  }

  describe() {
    return { provider: 'پیامک غیرفعال (تنظیمات ناقص یا ارسال واقعی خاموش است)', live: false, secrets: [...FARAZSMS_ENV] };
  }
}

export class FarazSmsSender extends SmsSender {
  private readonly logger = new Logger('SMS');
  constructor(private readonly transport: FarazSmsTransport) { super(); }

  async sendOtp(mobile: string, code: string): Promise<void> {
    try {
      await this.transport.sendOtp(mobile, code);
    } catch {
      // Preserve the OTP endpoint's identical public response for known/unknown numbers
      // even during provider failure. No login is granted and no code is logged.
      this.logger.warn('FarazSMS OTP delivery request failed.');
    }
  }

  async sendText(mobile: string, text: string): Promise<void> {
    // Existing notification history records a sanitized failure when the provider rejects a text.
    await this.transport.sendText(mobile, text);
  }

  describe() {
    return { provider: 'فراز اس‌ام‌اس', live: true, secrets: [...FARAZSMS_ENV] };
  }
}

/** Real delivery is opt-in. Test suites always use the local stub, even with live credentials in the shell. */
export function createSmsSender(config: Pick<AppConfig, 'env' | 'otpFixedCode'>, env: NodeJS.ProcessEnv = process.env): SmsSender {
  if (config.env === 'test') return new LogSmsSender();
  const provider = env.SMS_PROVIDER?.trim();
  if (provider === 'faraz' && !config.otpFixedCode) {
    const settings = readFarazSmsConfig(env);
    return settings ? new FarazSmsSender(new FarazSmsTransport(settings)) : new DisabledSmsSender();
  }
  if ((config.env !== 'development' && config.env !== 'staging') || (provider && provider !== 'log')) return new DisabledSmsSender();
  return new LogSmsSender();
}
