import { ListLock } from '@/api/query/lists';
import { CapacityLimitMode, ListLockMethod } from '@/enums/Lists/index.enum';
import { getCapacityHint } from '@/lib/lockCapacity';
import { describe, expect, it } from 'vitest';

// docs/api/2026-11-21-integration-list.md §3 的提示規則
const passwordLock = (
  capacity: Partial<NonNullable<ListLock['password']>['capacity']>,
  hasUsedCapacity = false
): ListLock => ({
  method: ListLockMethod.PASSWORD,
  password: {
    id: 'password-1',
    capacity: {
      limitMode: CapacityLimitMode.LIMITED,
      limitCount: 10,
      usedCount: 5,
      remainingCount: 5,
      isFull: false,
      ...capacity,
    },
    hasUsedCapacity,
  },
  question: null,
});

describe('getCapacityHint', () => {
  it('returns full when isFull', () => {
    expect(
      getCapacityHint(passwordLock({ remainingCount: 0, isFull: true }))
    ).toBe('full');
  });

  it('returns almostFull when 1 or 2 remain', () => {
    expect(getCapacityHint(passwordLock({ remainingCount: 1 }))).toBe(
      'almostFull'
    );
    expect(getCapacityHint(passwordLock({ remainingCount: 2 }))).toBe(
      'almostFull'
    );
  });

  it('returns null when 3 or more remain', () => {
    expect(getCapacityHint(passwordLock({ remainingCount: 3 }))).toBeNull();
  });

  it('returns null for unlimited capacity', () => {
    expect(
      getCapacityHint(
        passwordLock({
          limitMode: CapacityLimitMode.UNLIMITED,
          remainingCount: null,
        })
      )
    ).toBeNull();
  });

  // 曾占額的讀者額滿也能重新解鎖
  it('returns null when the reader has used capacity', () => {
    expect(
      getCapacityHint(passwordLock({ remainingCount: 0, isFull: true }, true))
    ).toBeNull();
  });

  it('returns null for question locks (no capacity)', () => {
    expect(
      getCapacityHint({
        method: ListLockMethod.QUESTION,
        password: null,
        question: { id: 'question-1', question: 'Q?' },
      })
    ).toBeNull();
  });
});
