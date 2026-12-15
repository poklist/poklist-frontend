import { creatorListsContract } from '@/api/contracts';
import {
  creatorListsQuery,
  PostCreatorListsRequest,
  PostCreatorListsResponse,
} from '@/api/query/creatorLists';
import { applyCreatedListToCaches } from '@/hooks/api/lists/applyCreatedListToCaches';
import { useQueryClient } from '@tanstack/react-query';
import { ErrorResponse } from '@ts-rest/react-query';

interface UsePostCreatorListOptions {
  userCode: string;
  onSuccess?: (data: PostCreatorListsResponse['content']) => void;
  onError?: (
    error: ErrorResponse<typeof creatorListsContract.postCreatorListsContract>
  ) => void;
}

// 新的 POST /creator/lists（FEATURES.listLock 開啟時使用）。快取更新與 usePostNewList 相同。
export const usePostCreatorList = (options: UsePostCreatorListOptions) => {
  const queryClient = useQueryClient();

  const mutation = creatorListsQuery.post.useMutation({
    onSuccess: async (response) => {
      const data = response.body.content;
      try {
        await applyCreatedListToCaches(queryClient, options.userCode, {
          id: data.id,
          title: data.title,
          description: data.description,
          coverImage: data.coverImage,
          externalLink: data.externalLink,
          categoryID: data.categoryID,
          type: data.type,
          lock: data.lock,
        });
      } catch (error) {
        console.warn('Refetch failed, but list was created:', error);
      } finally {
        options.onSuccess?.(data);
      }
    },
    onError: (error) => {
      options.onError?.(error);
    },
  });

  const createList = (body: PostCreatorListsRequest) => {
    mutation.mutate({ body });
  };

  return { ...mutation, mutate: createList };
};
