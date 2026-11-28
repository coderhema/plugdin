import { describe, expect, it } from 'vitest';
import { friendly } from '../services/ai/firebaseBackend';

describe('friendly()', () => {
  it('explains a project where AI Logic is not enabled (the real 403 we saw)', () => {
    const e = friendly(new Error('Firebase AI: Error fetching from https://firebasevertexai.googleapis.com/...: [403] Caller does not have required permission to use project 1. USER_PROJECT_DENIED generativelanguage.googleapis.com'));
    expect(e.message).toMatch(/Build > AI Logic/);
    expect(e.message).not.toMatch(/App Check/);
  });
  it('still names App Check when that is the cause', () => {
    expect(friendly(new Error('[403] App Check token invalid')).message).toMatch(/register the web app with reCAPTCHA Enterprise/);
  });
  it('maps the real 401 for an unregistered App Check token', () => {
    expect(friendly(new Error('[401] Firebase App Check token is invalid.')).message).toMatch(/App Check could not vouch/);
  });
  it('handles quota and network', () => {
    expect(friendly(new Error('[429] RESOURCE_EXHAUSTED')).message).toMatch(/free-tier/);
    expect(friendly(new Error('Failed to fetch')).message).toMatch(/Could not reach/);
  });
});
