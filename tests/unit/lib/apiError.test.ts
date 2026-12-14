import { ListApiErrorCode } from '@/enums/Lists/index.enum';
import { getErrorCode, getErrorStatus } from '@/lib/apiError';
import { describe, expect, it } from 'vitest';

// docs/api/2026-11-21-integration-list.md §8 的錯誤範例
const lockStateChanged = {
  status: 409,
  body: {
    code: '409',
    message: 'Reload list before unlocking',
    content: null,
    error: {
      code: 'LOCK_STATE_CHANGED',
      message: 'Reload list before unlocking',
    },
  },
};

describe('getErrorStatus', () => {
  it('returns the HTTP status of an error result', () => {
    expect(getErrorStatus(lockStateChanged)).toBe(409);
  });

  it('returns undefined for a thrown network error', () => {
    expect(getErrorStatus(new Error('Network Error'))).toBeUndefined();
  });
});

describe('getErrorCode', () => {
  it('returns error.code of the body', () => {
    expect(getErrorCode(lockStateChanged)).toBe(
      ListApiErrorCode.LOCK_STATE_CHANGED
    );
  });

  it('returns undefined for the old error format without error.code', () => {
    expect(
      getErrorCode({ status: 403, body: { code: '403', message: 'x' } })
    ).toBeUndefined();
  });

  it('returns undefined for a thrown network error', () => {
    expect(getErrorCode(new Error('Network Error'))).toBeUndefined();
  });
});
