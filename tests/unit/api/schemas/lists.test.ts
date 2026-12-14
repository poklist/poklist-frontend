import { listsSchema } from '@/api/schemas';
import { describe, expect, it } from 'vitest';

// NOTE: type: 1 corresponds to ListType.PUBLIC (src/enums/Lists/index.enum.ts).
// ListType only defines PUBLIC = 1 and PRIVATE = 2, so 0 is not a valid value.
const listResponseSample = {
  code: '0000',
  message: 'success',
  content: {
    id: '100',
    title: 'Public List',
    description: 'A public list',
    coverImage: '',
    externalLink: '',
    categoryID: 1,
    type: 1,
    likeCount: 1,
    isLiked: true,
    createdAt: '2026-07-01T00:00:00.000Z',
    updatedAt: '2026-07-01T00:00:00.000Z',
    ideas: [
      {
        id: '100-idea-1',
        title: 'Idea 1',
        description: '',
        coverImage: '',
        externalLink: '',
      },
    ],
    ideaTotalCount: 41,
    owner: {
      id: 1,
      displayName: 'User A',
      userCode: 'usera',
      profileImage: '',
    },
    access: {
      canViewContent: true,
      isOwner: false,
    },
    lock: {
      method: 'none',
      password: null,
      question: null,
    },
  },
  offset: 0,
  limit: 3,
  totalElements: 41,
};

describe('listsSchema.getResponse', () => {
  it('accepts a full list response', () => {
    expect(() =>
      listsSchema.getResponse.parse(listResponseSample)
    ).not.toThrow();
  });

  // 實際回應的格式（2026-11-27）：PostgreSQL 時間字串、idea 沒有 externalLink、頭像是 data URL
  it('accepts the real response format from BE', () => {
    const real = {
      ...listResponseSample,
      content: {
        ...listResponseSample.content,
        createdAt: '2026-07-03 06:07:14.651074 +0000 UTC',
        updatedAt: '2026-07-03 06:07:14.651074 +0000 UTC',
        ideas: [{ id: 'idea-1', title: '10', description: '', coverImage: '' }],
        owner: {
          ...listResponseSample.content.owner,
          profileImage: 'data:image/png;base64,iVBORw0KGgo=',
        },
      },
    };
    expect(listsSchema.getResponse.safeParse(real).success).toBe(true);
  });

  it('requires offset, limit and totalElements (infinite response)', () => {
    // Built explicitly (rather than destructuring-to-discard `offset`) so
    // `noUnusedLocals`/`no-unused-vars` stay satisfied.
    const withoutOffset = {
      code: listResponseSample.code,
      message: listResponseSample.message,
      content: listResponseSample.content,
      limit: listResponseSample.limit,
      totalElements: listResponseSample.totalElements,
    };
    expect(() => listsSchema.getResponse.parse(withoutOffset)).toThrow();
  });

  it('accepts a locked list with the password ID and capacity', () => {
    const locked = {
      ...listResponseSample,
      content: {
        ...listResponseSample.content,
        access: { canViewContent: false, isOwner: false },
        lock: {
          method: 'password',
          password: {
            id: 'password-1',
            capacity: {
              limitMode: 'limited',
              limitCount: 10,
              usedCount: 8,
              remainingCount: 2,
              isFull: false,
            },
            hasUsedCapacity: false,
          },
          question: null,
        },
      },
    };
    expect(() => listsSchema.getResponse.parse(locked)).not.toThrow();
  });

  it('rejects the old string lock fields', () => {
    const old = {
      ...listResponseSample,
      content: {
        ...listResponseSample.content,
        lock: { method: 'question', password: null, question: 'Q?' },
      },
    };
    expect(() => listsSchema.getResponse.parse(old)).toThrow();
  });

  it('rejects a numeric id (all ids are strings)', () => {
    const bad = {
      ...listResponseSample,
      content: { ...listResponseSample.content, id: 100 },
    };
    expect(() => listsSchema.getResponse.parse(bad)).toThrow();
  });

  // Known type lie: the schema declares isLiked as a required boolean, but
  // SSR hydration strips it to undefined in practice. This test documents
  // that inconsistency — it is NOT asserting desired behaviour. If the
  // schema is ever changed to `.optional()` to match reality, this test
  // will fail and should be updated (see AGENTS.md §13, the isLiked /
  // isFollowing type lie).
  it('documents that the schema currently rejects undefined isLiked, even though hydration produces it', () => {
    const stripped = {
      ...listResponseSample,
      content: { ...listResponseSample.content, isLiked: undefined },
    };
    expect(() => listsSchema.getResponse.parse(stripped)).toThrow();
  });
});

// docs/api/2026-11-21-integration-list.md §4、§8
describe('listsSchema.unlockRequest', () => {
  const passwordBody = {
    method: 'password',
    passwordID: 'password-1',
    password: 'Ab7Xk2Mn9Qp4',
  };
  const questionBody = {
    method: 'question',
    questionID: 'question-1',
    answer: 'answer',
  };

  it('accepts a password unlock', () => {
    expect(listsSchema.unlockRequest.safeParse(passwordBody).success).toBe(
      true
    );
  });

  it('sends the password as typed (no trim)', () => {
    const parsed = listsSchema.unlockRequest.parse({
      ...passwordBody,
      password: ' Ab7 ',
    });
    expect(parsed).toEqual({ ...passwordBody, password: ' Ab7 ' });
  });

  it('accepts a question unlock and trims the answer', () => {
    const parsed = listsSchema.unlockRequest.parse({
      ...questionBody,
      answer: '  路易莎  ',
    });
    expect(parsed).toEqual({ ...questionBody, answer: '路易莎' });
  });

  it('counts the answer length in code points (1～350)', () => {
    const emoji = '😀'; // 2 UTF-16 units, 1 code point
    const parse = (answer: string) =>
      listsSchema.unlockRequest.safeParse({ ...questionBody, answer }).success;
    expect(parse(emoji.repeat(350))).toBe(true);
    expect(parse(emoji.repeat(351))).toBe(false);
    expect(parse('   ')).toBe(false);
  });

  it('rejects mixed password and question fields', () => {
    expect(
      listsSchema.unlockRequest.safeParse({ ...passwordBody, answer: 'a' })
        .success
    ).toBe(false);
  });

  it('rejects a missing ID or empty password', () => {
    expect(
      listsSchema.unlockRequest.safeParse({ ...passwordBody, passwordID: '' })
        .success
    ).toBe(false);
    expect(
      listsSchema.unlockRequest.safeParse({ ...passwordBody, password: '' })
        .success
    ).toBe(false);
  });

  it('rejects method none', () => {
    expect(
      listsSchema.unlockRequest.safeParse({ method: 'none' }).success
    ).toBe(false);
  });
});

describe('listsSchema.unlockResponse', () => {
  it('accepts listID and access', () => {
    expect(
      listsSchema.unlockResponse.safeParse({
        code: '200',
        message: 'Success',
        content: {
          listID: 'list-1',
          access: { isOwner: false, canViewContent: true },
        },
      }).success
    ).toBe(true);
  });
});
