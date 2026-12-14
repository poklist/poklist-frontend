import { creatorListsContract } from '@/api/contracts';
import {
  creatorListsQuery,
  MarkAnswersReadResponse,
} from '@/api/query/creatorLists';
import { applyAnswersReadToCaches } from '@/hooks/api/lists/applyAnswersReadToCaches';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorResponse } from '@ts-rest/react-query';
import { useCallback } from 'react';

interface UsePostMarkAnswersReadOptions {
  onSuccess?: (data: MarkAnswersReadResponse['content']) => void;
  onError?: (
    error: ErrorResponse<
      typeof creatorListsContract.postMarkAnswersReadContract
    >
  ) => void;
}

// 把單一題目的回答標為已讀（POST .../answers/read，不送 body）。
// BE 以處理當下為界線，之後的新回答仍是未讀。快取更新見 applyAnswersReadToCaches
export const usePostMarkAnswersRead = (
  options: UsePostMarkAnswersReadOptions = {}
) => {
  const queryClient = useQueryClient();

  const mutation = creatorListsQuery.markAnswersRead.useMutation({
    onSuccess: (response) => {
      const data = response.body.content;
      try {
        applyAnswersReadToCaches(queryClient, data);
      } catch (error) {
        console.warn(
          'Cache update failed, but answers were marked read:',
          error
        );
      } finally {
        options.onSuccess?.(data);
      }
    },
    onError: (error) => {
      options.onError?.(error);
    },
  });

  const { mutate } = mutation;
  // 包 useCallback：呼叫端會放進 effect 依賴（mutation.mutate 本身是穩定的）
  const markAnswersRead = useCallback(
    (listID: string, questionID: string) => {
      mutate({ params: { listID, questionID } });
    },
    [mutate]
  );

  return { ...mutation, mutate: markAnswersRead };
};
