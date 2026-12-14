import { clearReplyFeedCaches } from '@/hooks/api/lists/clearReplyFeedCaches';
import listsKeys from '@/hooks/api/lists/keys';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

describe('clearReplyFeedCaches', () => {
  it('清掉該名單的 feed 與題目頁，不動其他名單', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(listsKeys.replyFeed('L1'), { pages: [] });
    queryClient.setQueryData(listsKeys.lockQuestionsPage('L1', 0), {});
    queryClient.setQueryData(listsKeys.lockQuestionsPage('L1', 20), {});
    queryClient.setQueryData(listsKeys.lockQuestionsPage('L2', 0), {});

    clearReplyFeedCaches(queryClient, 'L1');

    expect(queryClient.getQueryData(listsKeys.replyFeed('L1'))).toBeUndefined();
    expect(
      queryClient.getQueryData(listsKeys.lockQuestionsPage('L1', 0))
    ).toBeUndefined();
    expect(
      queryClient.getQueryData(listsKeys.lockQuestionsPage('L1', 20))
    ).toBeUndefined();
    expect(
      queryClient.getQueryData(listsKeys.lockQuestionsPage('L2', 0))
    ).toEqual({});
  });
});
