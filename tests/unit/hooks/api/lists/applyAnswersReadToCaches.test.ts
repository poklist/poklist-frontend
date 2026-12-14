import { GetCreatorListResponse } from '@/api/query/creatorLists';
import {
  CapacityLimitMode,
  ListLockMethod,
  ListType,
  LockConfigStatus,
} from '@/enums/Lists/index.enum';
import { applyAnswersReadToCaches } from '@/hooks/api/lists/applyAnswersReadToCaches';
import listsKeys from '@/hooks/api/lists/keys';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

const settings = (questionID: string): GetCreatorListResponse => ({
  code: '200',
  message: 'Success',
  content: {
    listID: 'L1',
    title: 'Title',
    description: '',
    coverImage: '',
    externalLink: '',
    categoryID: 0,
    type: ListType.PUBLIC,
    method: ListLockMethod.QUESTION,
    password: null,
    question: {
      id: questionID,
      status: LockConfigStatus.ACTIVE,
      question: 'Q?',
      createdAt: '2026-11-21T02:00:00Z',
      capacity: {
        limitMode: CapacityLimitMode.UNLIMITED,
        limitCount: 0,
        usedCount: 3,
        remainingCount: null,
        isFull: false,
      },
    },
    answerSummary: { totalCount: 5, unreadCount: 2 },
  },
});

const setup = (questionID: string) => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(listsKeys.editSettings('L1'), {
    status: 200,
    body: settings(questionID),
    headers: new Headers(),
  });
  const invalidateSpy = vi
    .spyOn(queryClient, 'invalidateQueries')
    .mockResolvedValue(undefined);
  const read = () =>
    queryClient.getQueryData<{ body: GetCreatorListResponse }>(
      listsKeys.editSettings('L1')
    )?.body.content.answerSummary;
  return { queryClient, invalidateSpy, read };
};

const markedRead = (questionID: string) => ({
  listID: 'L1',
  questionID,
  markedAt: '2026-11-21T03:00:00Z',
});

describe('applyAnswersReadToCaches', () => {
  it('sets unreadCount to 0 when the read question is the current one', () => {
    const { queryClient, read } = setup('Q1');
    applyAnswersReadToCaches(queryClient, markedRead('Q1'));
    expect(read()).toEqual({ totalCount: 5, unreadCount: 0 });
  });

  it('keeps unreadCount for an old question', () => {
    const { queryClient, read } = setup('Q2');
    applyAnswersReadToCaches(queryClient, markedRead('Q1'));
    expect(read()).toEqual({ totalCount: 5, unreadCount: 2 });
  });

  it('does not refetch answers', () => {
    const { queryClient, invalidateSpy } = setup('Q1');
    applyAnswersReadToCaches(queryClient, markedRead('Q1'));
    expect(invalidateSpy).not.toHaveBeenCalled();
  });
});
