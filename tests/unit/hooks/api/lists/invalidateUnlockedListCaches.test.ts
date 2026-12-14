import ideasKeys from '@/hooks/api/ideas/keys';
import {
  invalidateUnlockedListCaches,
  shouldRereadAfterUnlockError,
} from '@/hooks/api/lists/invalidateUnlockedListCaches';
import listsKeys from '@/hooks/api/lists/keys';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

describe('invalidateUnlockedListCaches', () => {
  // 上鎖時 ideas 為空、介紹清空；解鎖不回內容，名單 meta 與 ideas 兩份 cache 都要重抓
  it('invalidates the list meta and both ideas caches of the list', async () => {
    const queryClient = new QueryClient();
    const invalidateSpy = vi
      .spyOn(queryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);

    await invalidateUnlockedListCaches(queryClient, '103');

    const keys = invalidateSpy.mock.calls.map(([filters]) => filters?.queryKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        listsKeys.infiniteIdeas('103'),
        listsKeys.list('103'),
        ideasKeys.infiniteIdeasUnderList('103'),
      ])
    );
  });
});

describe('shouldRereadAfterUnlockError', () => {
  const result = (status: number) => ({ status, body: {} });

  it('rereads on 409 (lock state or capacity changed)', () => {
    expect(shouldRereadAfterUnlockError(result(409))).toBe(true);
  });

  it('rereads on 5xx and network errors (unlock result unknown)', () => {
    expect(shouldRereadAfterUnlockError(result(500))).toBe(true);
    expect(shouldRereadAfterUnlockError(new Error('timeout'))).toBe(true);
  });

  it('does not reread on 400 or 403 (input or permission problem)', () => {
    expect(shouldRereadAfterUnlockError(result(400))).toBe(false);
    expect(shouldRereadAfterUnlockError(result(403))).toBe(false);
  });
});
