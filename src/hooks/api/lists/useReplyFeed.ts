import { creatorListsQuery } from '@/api/query/creatorLists';
import { clearReplyFeedCaches } from '@/hooks/api/lists/clearReplyFeedCaches';
import listsKeys from '@/hooks/api/lists/keys';
import {
  getNextReplyFeedParam,
  getQuestionsPageOffset,
  loadReplyFeedPage,
  REPLY_FEED_PAGE_SIZE,
  ReplyFeedItem,
  ReplyFeedPage,
  ReplyFeedParam,
  toReplyFeedItems,
} from '@/hooks/api/lists/replyFeed';
import { usePostMarkAnswersRead } from '@/hooks/api/lists/usePostMarkAnswersRead';
import {
  InfiniteData,
  QueryKey,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';

// 放在模組層級：select 函式參照穩定時，react-query 只在資料變動時重算，items 參照也跟著穩定
const selectReplyFeedItems = (data: InfiniteData<ReplyFeedPage>) =>
  toReplyFeedItems(data.pages);

interface UseReplyFeedOptions {
  listID: string;
  enabled?: boolean;
}

// 回覆列表：題目歷史（新到舊）與每題回答攤平成一維清單（換題規則見 replyFeed.ts）。
// 每一頁：先用 fetchQuery 取題目所在的題目頁（有快取，同一題目頁只打一次），
// 再抓這題的一頁回答。staleTime 0：每次打開都重抓回答。
// BE 建議先標已讀再查回答；回答沒有逐筆的已讀欄位，先查後標不影響畫面
export const useReplyFeed = ({
  listID,
  enabled = true,
}: UseReplyFeedOptions) => {
  const queryClient = useQueryClient();

  const query = useInfiniteQuery<
    ReplyFeedPage,
    unknown,
    ReplyFeedItem[],
    QueryKey,
    ReplyFeedParam
  >({
    queryKey: listsKeys.replyFeed(listID),
    initialPageParam: { questionIndex: 0, answersOffset: 0 },
    queryFn: ({ pageParam, signal }) =>
      loadReplyFeedPage(pageParam, async (param) => {
        const questionsOffset = getQuestionsPageOffset(
          param.questionIndex,
          REPLY_FEED_PAGE_SIZE
        );
        // fetchQuery 遇到非 2xx 會 throw
        const { body: questionsBody } =
          await creatorListsQuery.getQuestions.fetchQuery(
            queryClient,
            listsKeys.lockQuestionsPage(listID, questionsOffset),
            {
              params: { listID },
              query: { offset: questionsOffset, limit: REPLY_FEED_PAGE_SIZE },
            }
          );
        const question =
          questionsBody.content[param.questionIndex - questionsOffset] ?? null;
        const emptyPage: ReplyFeedPage = {
          question,
          questionIndex: param.questionIndex,
          questionsTotal: questionsBody.totalElements,
          answersOffset: param.answersOffset,
          answers: [],
          answersTotal: 0,
        };
        if (!question) return emptyPage;

        const result = await creatorListsQuery.getAnswers.query({
          params: { listID, questionID: question.id },
          query: { offset: param.answersOffset, limit: REPLY_FEED_PAGE_SIZE },
          fetchOptions: { signal },
        });
        // .query 不會 throw。與 ts-rest 的 queryFn 一樣把非 2xx 的 result 原樣丟給 react-query，
        // error 形狀和其他 ts-rest 查詢一致（getErrorStatus 等可直接用）
        // eslint-disable-next-line @typescript-eslint/only-throw-error
        if (result.status !== 200) throw result;
        return {
          ...emptyPage,
          answers: result.body.content,
          answersTotal: result.body.totalElements,
        };
      }),
    getNextPageParam: getNextReplyFeedParam,
    select: selectReplyFeedItems,
    staleTime: 0,
    enabled: enabled && !!listID,
  });

  const { mutate: markAnswersRead } = usePostMarkAnswersRead();
  // 每次打開，每題只標一次
  const markedRef = useRef(new Set<string>());
  // 關閉時清快取（clearReplyFeedCaches）：重開只抓第一頁，標題數字也不會是舊的
  useEffect(() => {
    if (enabled) return;
    markedRef.current.clear();
    clearReplyFeedCaches(queryClient, listID);
  }, [enabled, queryClient, listID]);

  const markQuestionRead = useCallback(
    (questionID: string) => {
      if (!listID || markedRef.current.has(questionID)) return;
      markedRef.current.add(questionID);
      markAnswersRead(listID, questionID);
    },
    [listID, markAnswersRead]
  );

  return { ...query, markQuestionRead };
};
