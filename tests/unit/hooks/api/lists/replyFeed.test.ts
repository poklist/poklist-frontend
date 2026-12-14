import { LockConfigStatus } from '@/enums/Lists/index.enum';
import {
  getNextReplyFeedParam,
  getQuestionsPageOffset,
  loadReplyFeedPage,
  LockQuestion,
  ReplyFeedParam,
  QuestionAnswer,
  ReplyFeedPage,
  toReplyFeedItems,
} from '@/hooks/api/lists/replyFeed';
import { describe, expect, it, vi } from 'vitest';

const question = (id: string, answerCount = 0): LockQuestion => ({
  id,
  status: LockConfigStatus.ACTIVE,
  question: 'Q',
  answerCount,
  createdAt: '2026-12-01 00:00:00',
});

const answer = (id: string): QuestionAnswer => ({
  id,
  answer: 'A',
  user: {
    id: 1,
    displayName: 'U',
    userCode: 'u',
    profileImage: '',
    isFollowing: false,
  },
  createdAt: '2026-12-01 00:00:00',
});

const answers = (count: number, prefix = 'a') =>
  Array.from({ length: count }, (_, index) => answer(`${prefix}${index}`));

const page = (partial: Partial<ReplyFeedPage> = {}): ReplyFeedPage => ({
  question: question('Q1'),
  questionIndex: 0,
  questionsTotal: 1,
  answersOffset: 0,
  answers: [],
  answersTotal: 0,
  ...partial,
});

describe('getQuestionsPageOffset', () => {
  it('回傳題目所在頁的起點', () => {
    expect(getQuestionsPageOffset(0, 20)).toBe(0);
    expect(getQuestionsPageOffset(19, 20)).toBe(0);
    expect(getQuestionsPageOffset(20, 20)).toBe(20);
    expect(getQuestionsPageOffset(45, 20)).toBe(40);
  });
});

describe('getNextReplyFeedParam', () => {
  it('同一題還有回答', () => {
    expect(
      getNextReplyFeedParam(page({ answers: answers(20), answersTotal: 45 }))
    ).toEqual({ questionIndex: 0, answersOffset: 20 });
  });

  it('回答剛好整頁時換題', () => {
    expect(
      getNextReplyFeedParam(
        page({
          answersOffset: 20,
          answers: answers(20),
          answersTotal: 40,
          questionsTotal: 2,
        })
      )
    ).toEqual({ questionIndex: 1, answersOffset: 0 });
  });

  it('0 則回覆的題目換下一題', () => {
    expect(getNextReplyFeedParam(page({ questionsTotal: 2 }))).toEqual({
      questionIndex: 1,
      answersOffset: 0,
    });
  });

  it('回答頁為空時換題', () => {
    expect(
      getNextReplyFeedParam(
        page({ answersOffset: 20, answersTotal: 45, questionsTotal: 2 })
      )
    ).toEqual({ questionIndex: 1, answersOffset: 0 });
  });

  it('最後一題抓完', () => {
    expect(
      getNextReplyFeedParam(
        page({
          question: question('Q2'),
          questionIndex: 1,
          questionsTotal: 2,
          answers: answers(3),
          answersTotal: 3,
        })
      )
    ).toBeUndefined();
  });

  it('沒有題目', () => {
    expect(
      getNextReplyFeedParam(page({ question: null, questionsTotal: 0 }))
    ).toBeUndefined();
  });
});

describe('toReplyFeedItems', () => {
  it('題目在第一頁前面，後續頁只放回答', () => {
    const items = toReplyFeedItems([
      page({ answers: [answer('a1'), answer('a2')], answersTotal: 3 }),
      page({ answersOffset: 2, answers: [answer('a3')], answersTotal: 3 }),
      page({ question: question('Q2'), questionIndex: 1, questionsTotal: 2 }),
    ]);

    expect(items.map((item) => item.key)).toEqual([
      'q-Q1',
      'a-a1',
      'a-a2',
      'a-a3',
      'q-Q2',
    ]);
    expect(
      items.flatMap((item) => (item.kind === 'answer' ? [item.questionID] : []))
    ).toEqual(['Q1', 'Q1', 'Q1']);
  });

  it('沒有題目', () => {
    expect(
      toReplyFeedItems([page({ question: null, questionsTotal: 0 })])
    ).toEqual([]);
  });

  it('新回答讓 offset 位移時，重複的回答只留第一筆', () => {
    const items = toReplyFeedItems([
      page({ answers: [answer('a1'), answer('a2')], answersTotal: 4 }),
      page({
        answersOffset: 2,
        answers: [answer('a2'), answer('a3')],
        answersTotal: 4,
      }),
    ]);

    expect(items.map((item) => item.key)).toEqual([
      'q-Q1',
      'a-a1',
      'a-a2',
      'a-a3',
    ]);
  });
});

describe('loadReplyFeedPage', () => {
  it('回答頁為空時接著抓下一題，這一頁一定新增項目', async () => {
    const fetchPage = vi.fn((param: ReplyFeedParam) =>
      Promise.resolve(
        param.questionIndex === 0
          ? page({ answersOffset: 20, answersTotal: 45, questionsTotal: 2 })
          : page({
              question: question('Q2'),
              questionIndex: 1,
              questionsTotal: 2,
            })
      )
    );

    const result = await loadReplyFeedPage(
      { questionIndex: 0, answersOffset: 20 },
      fetchPage
    );

    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(toReplyFeedItems([result]).map((item) => item.key)).toEqual([
      'q-Q2',
    ]);
  });

  it('最後一題的回答頁為空時不再抓', async () => {
    const emptyLast = page({ answersOffset: 20, answersTotal: 45 });
    const fetchPage = vi.fn(() => Promise.resolve(emptyLast));

    await expect(
      loadReplyFeedPage({ questionIndex: 0, answersOffset: 20 }, fetchPage)
    ).resolves.toBe(emptyLast);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('一般情況只抓一次', async () => {
    const first = page({ answers: answers(3), answersTotal: 3 });
    const fetchPage = vi.fn(() => Promise.resolve(first));

    await expect(
      loadReplyFeedPage({ questionIndex: 0, answersOffset: 0 }, fetchPage)
    ).resolves.toBe(first);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });
});
