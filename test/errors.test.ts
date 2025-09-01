import { describe, expect, it } from 'vitest';
import { describeProviderError } from '../src/errors.js';
const api = (statusCode: number, message = 'failed') => ({ name: 'APIError', data: { statusCode, message, responseHeaders: { 'set-cookie': 'secret-cookie' }, responseBody: 'raw-body' } });

describe('provider errors', () => {
  it.each([
    [api(401, 'This API key has expired.'), 'login'], [{ name: 'ProviderAuthError', data: { providerID: 'x', message: 'no key' } }, 'login'],
    [api(402), 'changeModel'], [api(429), 'changeModel'], [api(404), 'changeModel'], [api(503), 'changeModel'],
    [{ name: 'ContextOverflowError', data: { message: 'too long' } }, 'newSession'], [undefined, 'changeModel'], ['plain text', 'changeModel']
  ])('offers a next step for case %#', (raw, action) => { const error = describeProviderError(raw); expect(error.title).toMatch(/[\u0600-\u06FF]/); expect(error.actions[0]).toBe(action); });
  it('treats a free-tier quota as a limit, not as missing credit', () => { expect(describeProviderError('You exceeded your current quota, please check your plan and billing details.').title).toContain('حد الاستخدام'); });
  it('never exposes response headers or bodies', () => { const shown = JSON.stringify(describeProviderError(api(401))); expect(shown).not.toContain('secret-cookie'); expect(shown).not.toContain('raw-body'); });
});
