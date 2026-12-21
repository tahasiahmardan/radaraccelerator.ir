import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSmsSender, DisabledSmsSender, FarazSmsSender, LogSmsSender } from './sms.adapter.js';
import { FarazSmsTransport, readFarazSmsConfig } from './faraz-sms.transport.js';

const env = { SMS_PROVIDER: 'faraz', FARAZSMS_API_KEY: 'test-key-not-real', FARAZSMS_LINE_NUMBER: '500000001', FARAZSMS_PATTERN_CODE: 'test-pattern', FARAZSMS_PATTERN_VARIABLE: 'code' };
const config = readFarazSmsConfig(env)!;
const production = { env: 'production' as const, otpFixedCode: null };
const mobile = '09000000001';
const mockFetch = () => vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ status: 'success', data: 1 }), { status: 201 }));
afterEach(() => vi.restoreAllMocks());

describe('FarazSMS transport', () => {
  it('uses the official pattern contract and preserves leading zeroes', async () => {
    const fetch = mockFetch();
    await new FarazSmsTransport(config, fetch).sendOtp(mobile, '01234');
    expect(fetch).toHaveBeenCalledOnce();
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('https://api.iranpayamak.com/ws/v1/sms/pattern');
    expect(options).toMatchObject({ method: 'POST', redirect: 'error', headers: { 'Api-Key': 'test-key-not-real' } });
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(options?.body))).toEqual({ code: 'test-pattern', attributes: { code: '01234' }, recipient: mobile, line_number: '500000001', number_format: 'english' });
  });

  it('supports ordinary notification text without using the OTP pattern', async () => {
    const fetch = mockFetch();
    await new FarazSmsTransport(config, fetch).sendText(mobile, 'اعلان آزمایشی');
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('https://api.iranpayamak.com/ws/v1/sms/simple');
    expect(JSON.parse(String(options?.body))).toEqual({ text: 'اعلان آزمایشی', recipients: [mobile], line_number: '500000001', number_format: 'english' });
  });

  it('rejects invalid numbers before accessing the network', async () => {
    const fetch = mockFetch();
    await expect(new FarazSmsTransport(config, fetch).sendOtp('bad', '12345')).rejects.toThrow();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([401, 429, 500, 201])('sanitizes provider rejection (HTTP %s) and never retries', async (status) => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(JSON.stringify({ status: 'error', messages: 'test-key-not-real 01234' }), { status }));
    await expect(new FarazSmsTransport(config, fetch).sendOtp(mobile, '01234')).rejects.toThrow('ارسال پیامک از طریق فراز اس‌ام‌اس ناموفق بود.');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('sanitizes network failures and malformed responses', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValueOnce(new Error('test-key-not-real 01234')).mockResolvedValueOnce(new Response('invalid json', { status: 201 }));
    const client = new FarazSmsTransport(config, fetch);
    await expect(client.sendOtp(mobile, '01234')).rejects.toThrow('ارسال پیامک از طریق فراز اس‌ام‌اس ناموفق بود.');
    await expect(client.sendText(mobile, 'text')).rejects.toThrow('ارسال پیامک از طریق فراز اس‌ام‌اس ناموفق بود.');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('SMS provider selection and failure safety', () => {
  it('cannot select the log provider in production, including incomplete Faraz configuration', () => {
    expect(createSmsSender(production, {})).toBeInstanceOf(DisabledSmsSender);
    expect(createSmsSender(production, { SMS_PROVIDER: 'log' })).toBeInstanceOf(DisabledSmsSender);
    expect(createSmsSender(production, { ...env, FARAZSMS_API_KEY: '' })).toBeInstanceOf(DisabledSmsSender);
    expect(createSmsSender(production, env)).toBeInstanceOf(FarazSmsSender);
  });

  it('never sends real SMS in tests or with fixed OTP in staging', () => {
    expect(createSmsSender({ env: 'test', otpFixedCode: null }, env)).toBeInstanceOf(LogSmsSender);
    expect(createSmsSender({ env: 'staging', otpFixedCode: '11111' }, env)).toBeInstanceOf(DisabledSmsSender);
    expect(createSmsSender({ env: 'staging', otpFixedCode: '11111' }, {})).toBeInstanceOf(LogSmsSender);
  });

  it('reports variable names only and does not place OTP, number or key in logs on failure', async () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new Error('test-key-not-real 01234'));
    const sender = new FarazSmsSender(new FarazSmsTransport(config, fetch));
    await expect(sender.sendOtp(mobile, '01234')).resolves.toBeUndefined();
    await expect(sender.sendText(mobile, 'text')).rejects.toThrow();
    await new DisabledSmsSender().sendOtp(mobile, '01234');
    expect(warn).toHaveBeenCalledTimes(2);
    expect(log).not.toHaveBeenCalled();
    const output = JSON.stringify([warn.mock.calls, sender.describe()]);
    for (const secret of [config.apiKey, mobile, '01234']) expect(output).not.toContain(secret);
    expect(sender.describe()).toMatchObject({ live: true, secrets: expect.arrayContaining(['FARAZSMS_API_KEY']) });
  });
});
