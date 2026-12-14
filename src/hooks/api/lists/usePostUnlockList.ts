import { listsContract } from '@/api/contracts';
import {
  listsQuery,
  PostUnlockRequest,
  PostUnlockResponse,
} from '@/api/query/lists';
import { listsSchema } from '@/api/schemas';
import {
  invalidateUnlockedListCaches,
  shouldRereadAfterUnlockError,
} from '@/hooks/api/lists/invalidateUnlockedListCaches';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorResponse } from '@ts-rest/react-query';

interface UsePostUnlockListOptions {
  listID: string;
  onSuccess?: (data: PostUnlockResponse['content']) => void;
  // 錯誤碼用 getErrorStatus／getErrorCode（@/lib/apiError）判斷；斷線時 error 是 Error
  onError?: (
    error: ErrorResponse<typeof listsContract.postUnlockContract>
  ) => void;
}

// 讀者解鎖名單（docs/api/2026-11-21-integration-list.md §4）。成功不回內容，重讀名單後才呼叫 onSuccess
export const usePostUnlockList = (options: UsePostUnlockListOptions) => {
  const queryClient = useQueryClient();
  const { listID } = options;

  const mutation = listsQuery.unlock.useMutation({
    onSuccess: async (response) => {
      const data = response.body.content;
      try {
        await invalidateUnlockedListCaches(queryClient, listID);
      } catch (error) {
        console.warn('Refetch failed, but list was unlocked:', error);
      } finally {
        options.onSuccess?.(data);
      }
    },
    onError: (error) => {
      if (shouldRereadAfterUnlockError(error)) {
        void invalidateUnlockedListCaches(queryClient, listID);
      }
      options.onError?.(error);
    },
  });

  // ts-rest client 不驗證 body，這裡先 parse：回答去首尾空白、擋混用欄位。
  // 不合法時會 throw，呼叫端要先用 LockAnswerSchema 等規則擋住送出鈕
  const unlock = (body: PostUnlockRequest) => {
    mutation.mutate({
      params: { listID },
      body: listsSchema.unlockRequest.parse(body),
    });
  };

  return { ...mutation, mutate: unlock };
};
