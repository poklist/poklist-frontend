import {
  GetAnswersResponse,
  GetQuestionsResponse,
} from '@/api/query/creatorLists';
import { computeNextOffset } from '@/hooks/api/ideas/offset';

// 回覆列表的 feed：把「題目 → 每題回答」攤平成一維清單，給 react-virtual-sortable 用。
// 一頁 = 某一題的一頁回答。這題抓完就換下一題，換題的那一頁一定帶題目標頭，
// 所以 0 則回覆的題目也會新增項目，捲到底不會因為沒有新項目而停住

// 題目與回答每頁筆數（BE 範圍 1～100）
export const REPLY_FEED_PAGE_SIZE = 20;

export type LockQuestion = GetQuestionsResponse['content'][number];
export type QuestionAnswer = GetAnswersResponse['content'][number];

export interface ReplyFeedParam {
  // 題目在整份題目歷史中的位置（新到舊）
  questionIndex: number;
  answersOffset: number;
}

export interface ReplyFeedPage {
  // 名單沒有任何題目時為 null
  question: LockQuestion | null;
  questionIndex: number;
  questionsTotal: number;
  answersOffset: number;
  answers: QuestionAnswer[];
  answersTotal: number;
}

export type ReplyFeedItem =
  | { kind: 'question'; key: string; question: LockQuestion }
  | {
      kind: 'answer';
      key: string;
      questionID: string;
      answer: QuestionAnswer;
    };

// 題目所在題目頁的 offset
export const getQuestionsPageOffset = (questionIndex: number, limit: number) =>
  Math.floor(questionIndex / limit) * limit;

export const getNextReplyFeedParam = (
  page: ReplyFeedPage
): ReplyFeedParam | undefined => {
  if (!page.question) return undefined;

  const nextAnswersOffset = computeNextOffset(
    page.answersOffset + page.answers.length,
    page.answersTotal,
    page.answers.length
  );
  if (nextAnswersOffset !== undefined) {
    return {
      questionIndex: page.questionIndex,
      answersOffset: nextAnswersOffset,
    };
  }

  if (page.questionIndex + 1 < page.questionsTotal) {
    return { questionIndex: page.questionIndex + 1, answersOffset: 0 };
  }
  return undefined;
};

// 同一題的回答新到舊排序：抓取期間有新回答時 offset 會位移，下一頁會重複上一頁最後幾筆。
// 重複的 key 會讓 virtual list 的 dataKey 衝突，所以只留第一筆。
// （回答被刪時 offset 反向位移，可能漏掉幾筆，這是 offset 分頁的限制）
export const toReplyFeedItems = (pages: ReplyFeedPage[]): ReplyFeedItem[] => {
  const items: ReplyFeedItem[] = [];
  const seenKeys = new Set<string>();
  const push = (item: ReplyFeedItem) => {
    if (seenKeys.has(item.key)) return;
    seenKeys.add(item.key);
    items.push(item);
  };

  pages.forEach((page) => {
    const { question } = page;
    if (!question) return;
    if (page.answersOffset === 0) {
      push({ kind: 'question', key: `q-${question.id}`, question });
    }
    page.answers.forEach((answer) =>
      push({
        kind: 'answer',
        key: `a-${answer.id}`,
        questionID: question.id,
        answer,
      })
    );
  });
  return items;
};

// 抓一頁。若是某題後段的回答頁卻回 0 筆（回答被刪、offset 位移），這頁不會新增項目，
// 捲到底會停住，所以接著抓下一題，直到有新項目或沒有下一頁
export const loadReplyFeedPage = async (
  param: ReplyFeedParam,
  fetchPage: (param: ReplyFeedParam) => Promise<ReplyFeedPage>
): Promise<ReplyFeedPage> => {
  let page = await fetchPage(param);
  while (page.answersOffset > 0 && page.answers.length === 0) {
    const nextParam = getNextReplyFeedParam(page);
    if (!nextParam) break;
    page = await fetchPage(nextParam);
  }
  return page;
};
