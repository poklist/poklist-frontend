import listsKeys from '@/hooks/api/lists/keys';
import { QueryClient } from '@tanstack/react-query';

// 關閉回覆列表時清掉 feed 與題目頁快取。
// 題目頁的 answerCount 是標題數字的來源，留著會在 60 秒內重開時顯示舊數字；
// feed 留著則重開時要依序重抓所有已載入的頁。清掉後重開只抓第一頁
export const clearReplyFeedCaches = (
  queryClient: QueryClient,
  listID: string
) => {
  queryClient.removeQueries({ queryKey: listsKeys.replyFeed(listID) });
  queryClient.removeQueries({ queryKey: listsKeys.lockQuestions(listID) });
};
