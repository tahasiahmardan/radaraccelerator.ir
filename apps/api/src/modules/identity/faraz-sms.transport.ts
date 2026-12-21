/** FarazSMS public REST API (IranPayamak). No SDK dependency or credentials in the URL. */
const BASE_URL = 'https://api.iranpayamak.com/ws/v1/sms';
export const FARAZSMS_ENV = ['FARAZSMS_API_KEY', 'FARAZSMS_LINE_NUMBER', 'FARAZSMS_PATTERN_CODE', 'FARAZSMS_PATTERN_VARIABLE'];

export interface FarazSmsConfig {
  apiKey: string;
  lineNumber: string;
  patternCode: string;
  patternVariable: string;
}

export function readFarazSmsConfig(env: NodeJS.ProcessEnv): FarazSmsConfig | null {
  const [apiKey, lineNumber, patternCode, patternVariable] = FARAZSMS_ENV.map((key) => env[key]?.trim() ?? '');
  // Require all four fields. Incomplete configuration never falls back to sending or logging codes.
  if (!apiKey || !/^\d+$/.test(lineNumber) || !patternCode || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(patternVariable)) return null;
  return { apiKey, lineNumber, patternCode, patternVariable };
}

export class FarazSmsTransport {
  private readonly config: FarazSmsConfig;
  private readonly request: typeof fetch;

  constructor(config: FarazSmsConfig, request: typeof fetch = globalThis.fetch) {
    this.config = config;
    this.request = request;
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    this.validateMobile(mobile);
    await this.send('pattern', {
      code: this.config.patternCode,
      attributes: { [this.config.patternVariable]: code },
      recipient: mobile,
      line_number: this.config.lineNumber,
      number_format: 'english',
    });
  }

  async sendText(mobile: string, text: string): Promise<void> {
    this.validateMobile(mobile);
    await this.send('simple', {
      text,
      recipients: [mobile],
      line_number: this.config.lineNumber,
      number_format: 'english',
    });
  }

  private validateMobile(mobile: string): void {
    if (!/^09\d{9}$/.test(mobile)) throw new Error('شماره موبایل برای ارسال پیامک نامعتبر است.');
  }

  private async send(endpoint: 'pattern' | 'simple', body: Record<string, unknown>): Promise<void> {
    // No automatic retries: a timed-out request may have been accepted and duplicate SMS cost money.
    // Reject redirects so the private API key is never forwarded to an alternate origin.
    try {
      const response = await this.request(`${BASE_URL}/${endpoint}`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'Api-Key': this.config.apiKey },
        body: JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) {
        const payload: unknown = await response.json();
        if (typeof payload === 'object' && payload !== null && 'status' in payload && payload.status === 'success') return;
      }
    } catch {
      // Never forward the response, network error, request body, recipient, OTP or key.
    }
    throw new Error('ارسال پیامک از طریق فراز اس‌ام‌اس ناموفق بود.');
  }
}
