import ideasKeys from '@/hooks/api/ideas/keys';
import listsKeys from '@/hooks/api/lists/keys';
import { getErrorStatus } from '@/lib/apiError';
import { QueryClient } from '@tanstack/react-query';

/**
 * 解鎖失敗時是否要重讀名單（§8）：
 * - 409：方法／版本（LOCK_STATE_CHANGED）或名額（CAPACITY_FULL）已改，表單要換成最新的。
 * - 5xx、斷線、逾時：無法確定是否已解鎖，由最新的 access 決定畫面。
 * 400／403 是輸入或權限問題，名單沒變，不重讀。不自動重送。
 */
export const shouldRereadAfterUnlockError = (error: unknown) => {
  const status = getErrorStatus(error);
  return status === undefined || status === 409 || status >= 500;
};

/**
 * 解鎖後（或解鎖結果不確定時）重讀名單。
 *
 * 上鎖時 GET /lists/:id 的 ideas 為空、介紹與外連清空，lock 帶表單要用的 ID（§4）；
 * 解鎖不回內容，所以名單（meta）與 ideas 兩份 cache 都要重抓（ideas 雙軌見 AGENTS.md §13.2）。
 * 預設 refetchType 'active'：正在看的名單頁立即重抓；未掛載的 query 標成 stale，掛載時再抓。
 */
export const invalidateUnlockedListCaches = (
  queryClient: QueryClient,
  listID: string
) =>
  Promise.all([
    queryClient.invalidateQueries({
      queryKey: listsKeys.infiniteIdeas(listID),
    }),
    queryClient.invalidateQueries({ queryKey: listsKeys.list(listID) }),
    queryClient.invalidateQueries({
      queryKey: ideasKeys.infiniteIdeasUnderList(listID),
    }),
  ]);
