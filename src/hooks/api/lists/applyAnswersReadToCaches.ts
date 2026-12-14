import { creatorListsContract } from '@/api/contracts';
import { MarkAnswersReadResponse } from '@/api/query/creatorLists';
import listsKeys from '@/hooks/api/lists/keys';
import { updateEntryCaches } from '@/hooks/api/utils';
import { QueryClient } from '@tanstack/react-query';

// 標已讀成功後，編輯設定的未讀數改成 0。不重抓 GET /creator/lists/:id，只改快取
// （BE 以處理當下為已讀界線，當下沒有未讀；之後的新回答等下次進編輯頁再取得）。
// answerSummary 只算目前的題目，標的是舊題目時不改。
// 回答沒有逐筆的已讀欄位，標已讀不改變回答內容，所以不重抓回答
export const applyAnswersReadToCaches = (
  queryClient: QueryClient,
  data: MarkAnswersReadResponse['content']
) => {
  updateEntryCaches<typeof creatorListsContract.getCreatorListContract>(
    queryClient,
    listsKeys.editSettings(data.listID),
    (previousBody) =>
      previousBody.content.question?.id === data.questionID
        ? {
            ...previousBody,
            content: {
              ...previousBody.content,
              answerSummary: {
                ...previousBody.content.answerSummary,
                unreadCount: 0,
              },
            },
          }
        : previousBody
  );
};
