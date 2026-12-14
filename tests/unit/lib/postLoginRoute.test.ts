import { resolvePostLoginRoute } from '@/lib/postLoginRoute';
import { describe, expect, it } from 'vitest';

const pending = {
  listOwnerUserCode: 'userb',
  listID: '103',
  isCompletingProfile: false,
};

describe('resolvePostLoginRoute', () => {
  it('goes to discovery when the login did not start from a locked list', () => {
    expect(resolvePostLoginRoute(null, false)).toBe('discovery');
    expect(resolvePostLoginRoute(null, true)).toBe('discovery');
  });

  it('sends a new user to complete the profile first', () => {
    expect(resolvePostLoginRoute(pending, true)).toBe('completeProfile');
  });

  it('keeps an existing user on the list', () => {
    expect(resolvePostLoginRoute(pending, false)).toBe('stay');
  });
});
