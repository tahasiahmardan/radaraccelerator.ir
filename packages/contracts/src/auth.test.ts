import { describe, expect, it } from 'vitest';
import { demoPasswordSchema, newPasswordSchema, normalizeMobile, registerSchema, requestOtpSchema, verifyOtpSchema } from './auth.js';

describe('normalizeMobile', () => {
  it.each([
    ['09123456789', '09123456789'],
    ['۰۹۱۲۳۴۵۶۷۸۹', '09123456789'],
    ['+989123456789', '09123456789'],
    ['00989123456789', '09123456789'],
    ['9123456789', '09123456789'],
    ['0912 345 6789', '09123456789'],
  ])('%s → %s', (input, out) => expect(normalizeMobile(input)).toBe(out));

  it.each(['', '0812345678', '0912345678', 'abc', '091234567890'])('rejects %s', (input) =>
    expect(normalizeMobile(input)).toBeNull(),
  );
});

describe('verifyOtpSchema', () => {
  it('accepts Persian digits', () => {
    expect(verifyOtpSchema.parse({ mobile: '09120000000', code: '۱۲۳۴۵' }).code).toBe('12345');
  });
  it('rejects wrong length', () => {
    expect(verifyOtpSchema.safeParse({ mobile: '09120000000', code: '123' }).success).toBe(false);
  });
});

describe('requestOtpSchema', () => {
  it('defaults the purpose to sign_in', () => {
    expect(requestOtpSchema.parse({ mobile: '09120000000' }).purpose).toBe('sign_in');
  });
  it('rejects an unknown purpose', () => {
    expect(requestOtpSchema.safeParse({ mobile: '09120000000', purpose: 'reset' }).success).toBe(false);
  });
});

describe('registerSchema', () => {
  const base = { mobile: '۰۹۱۲۰۰۰۰۰۰۰', code: '۱۱۱۱۱', fullName: '  سارا   احمدی ', companyName: ' شرکت   نمونه ' };
  it('normalises digits and spaces', () => {
    expect(registerSchema.parse(base)).toEqual({
      mobile: '09120000000', code: '11111', fullName: 'سارا احمدی', companyName: 'شرکت نمونه',
    });
  });
  it('rejects a blank name with a Persian message', () => {
    const r = registerSchema.safeParse({ ...base, fullName: '   ' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain('نام و نام خانوادگی');
  });
  it('rejects a company name that is too long', () => {
    expect(registerSchema.safeParse({ ...base, companyName: 'ا'.repeat(121) }).success).toBe(false);
  });
});

describe('newPasswordSchema', () => {
  it('accepts eight varied characters without truncation and rejects seven', () => {
    expect(newPasswordSchema.parse('Abcd1234')).toBe('Abcd1234');
    expect(newPasswordSchema.safeParse('Abcd123').success).toBe(false);
    expect(newPasswordSchema.safeParse('aaaaaaaa').success).toBe(false);
    expect(newPasswordSchema.parse('رمزعبور۱۲۳')).toBe('رمزعبور۱۲۳');
  });
});

describe('demoPasswordSchema', () => {
  it('accepts eight varied characters and longer existing passwords', () => {
    expect(demoPasswordSchema.parse({ password: 'Abcd1234' }).password).toBe('Abcd1234');
    expect(demoPasswordSchema.parse({ password: 'Abcd1234efGH' }).password).toBe('Abcd1234efGH');
  });
  it('rejects seven characters, repeated characters and passwords above the maximum', () => {
    expect(demoPasswordSchema.safeParse({ password: 'Abcd123' }).success).toBe(false);
    expect(demoPasswordSchema.safeParse({ password: '11111111' }).success).toBe(false);
    expect(demoPasswordSchema.safeParse({ password: 'Abcd1234'.repeat(17) }).success).toBe(false);
  });
});
