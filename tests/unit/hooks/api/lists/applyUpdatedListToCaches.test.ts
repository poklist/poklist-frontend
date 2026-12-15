import { applyUpdatedListToCaches } from '@/hooks/api/lists/applyUpdatedListToCaches';
import listsKeys from '@/hooks/api/lists/keys';
import { ListLockMethod } from '@/enums/Lists/index.enum';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';

const makeList = (id: string, method: ListLockMethod) => ({
  id,
  title: `List ${id}`,
  description: '',
  coverImage: '',
  externalLink: '',
  categoryID: 22,
  type: 1,
  lock: { method },
});

const feedKey = listsKeys.userInfiniteLists('usera');

describe('applyUpdatedListToCaches', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient();
    queryClient.setQueryData(feedKey, {
      pages: [
        {
          status: 200,
          headers: new Headers(),
          body: {
            content: [
              makeList('1', ListLockMethod.NONE),
              makeList('2', ListLockMethod.QUESTION),
            ],
          },
        },
      ],
      pageParams: [0],
    });
  });

  const locksInFeed = () =>
    queryClient
      .getQueryData<{
        pages: { body: { content: ReturnType<typeof makeList>[] } }[];
      }>(feedKey)
      ?.pages[0].body.content.map((list) => list.lock.method);

  const updated = { ...makeList('1', ListLockMethod.NONE), lock: undefined };

  it('updates the lock of the edited list only', () => {
    applyUpdatedListToCaches(queryClient, 'usera', {
      ...updated,
      lock: { method: ListLockMethod.PASSWORD },
    });
    expect(locksInFeed()).toEqual(['password', 'question']);
  });

  it('keeps the cached lock when the API does not return it (old PUT)', () => {
    applyUpdatedListToCaches(queryClient, 'usera', { ...updated, id: '2' });
    expect(locksInFeed()).toEqual(['none', 'question']);
  });
});
