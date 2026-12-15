import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { getState, MOCK_LIST_PASSWORD, MockList, resetState } from './state';

// 「已登入」= 帶 Authorization header。不驗簽 —— E2E 的假 token 只需存在即可。
// 這一分歧正是重現 SSR hydration 匿名汙染的關鍵：Server Component 不帶 token。
// The real axios interceptor (src/api/axios.ts) sets `Authorization: Bearer ${accessToken}`
// unconditionally, even when logged out and accessToken is ''. That means a logged-out
// browser still sends a truthy `Authorization: Bearer ` header, so we can't treat mere
// presence of the header as proof of auth — we must extract the bearer token itself and
// treat an absent, empty, or whitespace-only token as unauthenticated. The header must
// also actually use the Bearer scheme (case-insensitive) — a value with no `Bearer`
// prefix at all is not valid bearer auth and must not authenticate.
const viewerOf = (req: IncomingMessage): string | null => {
  const header = req.headers.authorization ?? '';
  const match = header.match(/^Bearer\s*(.*)$/i);
  const token = match ? match[1].trim() : '';
  return token ? 'usera' : null;
};

const ok = (res: ServerResponse, content: unknown, extra: object = {}) => {
  res.writeHead(200, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  });
  res.end(
    JSON.stringify({ code: '0000', message: 'success', content, ...extra })
  );
};

// errorCode：creator／unlock API 的 error.code（docs/api/2026-11-21-integration-list.md §8）
const fail = (res: ServerResponse, status: number, errorCode?: string) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(
    JSON.stringify({
      code: String(status),
      message: 'error',
      content: null,
      ...(errorCode ? { error: { code: errorCode, message: errorCode } } : {}),
    })
  );
};

const accessPayload = (list: MockList, viewer: string | null) => ({
  canViewContent: canViewContent(list, viewer),
  isOwner: viewer === list.ownerUserCode,
});

// 擁有者與已解鎖的讀者可以看上鎖名單的內容
const canViewContent = (list: MockList, viewer: string | null) =>
  !list.lockMethod ||
  viewer === list.ownerUserCode ||
  (!!viewer && !!list.unlockedBy?.has(viewer));

const readBody = async (
  req: IncomingMessage
): Promise<Record<string, unknown>> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString()) as Record<
      string,
      unknown
    >;
  } catch {
    return {};
  }
};

const lockPayload = (list: MockList, viewer: string | null) => {
  const isLockedForViewer = !canViewContent(list, viewer);
  return {
    method: list.lockMethod ?? 'none',
    password:
      isLockedForViewer && list.lockMethod === 'password'
        ? {
            id: `password-${list.id}`,
            capacity: {
              limitMode: 'limited',
              limitCount: 10,
              usedCount: 8,
              remainingCount: 2,
              isFull: false,
            },
            hasUsedCapacity: false,
          }
        : null,
    question:
      isLockedForViewer && list.lockMethod === 'question'
        ? { id: `question-${list.id}`, question: 'Mock question?' }
        : null,
  };
};

const listPayload = (list: MockList, viewer: string | null) => ({
  id: list.id,
  title: list.title,
  description: list.description,
  coverImage: list.coverImage,
  externalLink: list.externalLink,
  categoryID: list.categoryID,
  type: list.type,
  likeCount: list.likeCount,
  // 匿名一律 false —— 這就是汙染源，測試要驗證它不會被 hydrate 進 client cache
  isLiked: viewer ? list.likedBy.has(viewer) : false,
  createdAt: list.createdAt,
  updatedAt: list.updatedAt,
  ideaTotalCount: list.ideas.length,
  owner: {
    id: getState().users.get(list.ownerUserCode)?.id ?? 0,
    displayName: getState().users.get(list.ownerUserCode)?.displayName ?? '',
    userCode: list.ownerUserCode,
    profileImage: '',
  },
  // 只有 lockMethod 的名單上鎖（POST /creator/lists 不保存 lock）。
  // 上鎖名單只有擁有者與已解鎖（POST /lists/:id/unlock）的讀者能看內容。
  // BE §4：已可讀時 lock.password／question 為 null，需解鎖時才給表單要用的 ID
  access: accessPayload(list, viewer),
  lock: lockPayload(list, viewer),
});

// 前端 axios 直接從瀏覽器打 NEXT_PUBLIC_API_BASE_URL(跨源到 :4000),
// 需要 CORS header 才能通過瀏覽器的 preflight 檢查。
const setCorsHeaders = (req: IncomingMessage, res: ServerResponse) => {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? '*');
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  );
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
};

export const createMockServer = () =>
  createServer((req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    void handle(req, res);
  });

const handle = async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;
  const method = req.method ?? 'GET';
  const viewer = viewerOf(req);
  const state = getState();

  // --- 測試控制端點 ---
  if (path === '/__test__/reset' && method === 'POST') {
    resetState();
    return ok(res, null);
  }

  // --- GET /categories ---
  if (path === '/categories' && method === 'GET') {
    return ok(res, [
      { id: 1, name: 'others' },
      { id: 2, name: 'lifestyle' },
      { id: 3, name: 'food' },
    ]);
  }

  // --- POST /lists（建立）---
  if (path === '/lists' && method === 'POST') {
    if (!viewer) return fail(res, 401);
    const body = await readBody(req);
    if (body.title === '__FAIL__') return fail(res, 500); // 錯誤注入
    const id = `new-${state.lists.size + 1}`;
    const now = '2026-09-12T00:00:00.000Z';
    state.lists.set(id, {
      id,
      title: String(body.title ?? ''),
      description: String(body.description ?? ''),
      coverImage: String(body.coverImage ?? ''),
      externalLink: String(body.externalLink ?? ''),
      categoryID: Number(body.categoryID ?? 0),
      type: Number(body.type ?? 1),
      likeCount: 0,
      likedBy: new Set<string>(),
      createdAt: now,
      updatedAt: now,
      ownerUserCode: viewer,
      ideas: [],
    });
    return ok(res, { id });
  }

  // --- GET /creator/lists/:listID（編輯設定，§6）---
  // method 依 lockMethod；hasLockHistory 的名單會留著已停用的密碼設定
  const creatorListMatch = path.match(/^\/creator\/lists\/([^/]+)$/);
  if (creatorListMatch && method === 'GET') {
    if (!viewer) return fail(res, 401);
    const list = state.lists.get(creatorListMatch[1]);
    if (!list) return fail(res, 404);
    return ok(res, {
      listID: list.id,
      title: list.title,
      description: list.description,
      coverImage: list.coverImage,
      externalLink: list.externalLink,
      categoryID: list.categoryID,
      type: list.type,
      method: list.lockMethod ?? 'none',
      password:
        list.hasLockHistory || list.lockMethod === 'password'
          ? {
              id: 'password-1',
              status: list.lockMethod === 'password' ? 'active' : 'inactive',
              password: 'mock-password',
              capacity: {
                limitMode: 'limited',
                limitCount: 10,
                usedCount: 2,
                remainingCount: 8,
                isFull: false,
              },
            }
          : null,
      question:
        list.lockMethod === 'question'
          ? {
              id: `question-${list.id}`,
              status: 'active',
              question: 'Mock question?',
              createdAt: '2026-07-01T00:00:00.000Z',
              capacity: {
                limitMode: 'unlimited',
                limitCount: 0,
                usedCount: 0,
                remainingCount: null,
                isFull: false,
              },
            }
          : null,
      answerSummary: { totalCount: 0, unreadCount: 0 },
    });
  }

  // --- 題目歷史／單題回答／標已讀（回覆列表）---
  // 問答上鎖的名單有兩題：目前題目 question-<id>（1 則回覆）與換掉的舊題目（2 則回覆）。
  // 目前題目的回答撐不滿畫面，用來驗證回覆列表會接著載入舊題目
  const questionsMatch = /^\/creator\/lists\/([^/]+)\/questions$/.exec(path);
  const answersMatch =
    /^\/creator\/lists\/([^/]+)\/questions\/([^/]+)\/answers(\/read)?$/.exec(
      path
    );
  const replyListID = questionsMatch?.[1] ?? answersMatch?.[1];
  if (replyListID) {
    if (!viewer) return fail(res, 401);
    const list = state.lists.get(replyListID);
    if (!list) return fail(res, 404);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const userB = {
      id: 2,
      displayName: 'User B',
      userCode: 'userb',
      profileImage: '',
      isFollowing: false,
    };
    // 會員查無資料時 BE 回「已刪除會員」，userCode／profileImage 為空字串
    const deletedUser = {
      id: 9,
      displayName: '已刪除會員',
      userCode: '',
      profileImage: '',
      isFollowing: false,
    };
    const answerOf = (id: string, text: string, user = userB) => ({
      id,
      answer: text,
      user,
      createdAt: '2026-07-01T00:00:00.000Z',
    });
    const history =
      list.lockMethod === 'question'
        ? [
            {
              question: {
                id: `question-${list.id}`,
                status: 'active',
                question: 'Mock question?',
                answerCount: 1,
                createdAt: '2026-07-01T00:00:00.000Z',
              },
              answers: [answerOf('answer-current-1', 'Current answer')],
            },
            {
              question: {
                id: `question-${list.id}-old`,
                status: 'inactive',
                question: 'Old mock question?',
                answerCount: 2,
                createdAt: '2026-06-01T00:00:00.000Z',
              },
              answers: [
                answerOf('answer-old-1', 'Old answer 1'),
                answerOf('answer-old-2', 'Old answer 2', deletedUser),
              ],
            },
          ]
        : [];
    const page = <T>(items: T[]) =>
      ok(res, items.slice(offset, offset + limit), {
        offset,
        limit,
        totalElements: items.length,
      });

    if (questionsMatch && method === 'GET') {
      return page(history.map((entry) => entry.question));
    }
    const entry = history.find(
      (item) => item.question.id === answersMatch?.[2]
    );
    if (!entry) return fail(res, 404);
    if (answersMatch?.[3] && method === 'POST') {
      return ok(res, {
        listID: list.id,
        questionID: entry.question.id,
        markedAt: '2026-07-01T00:00:00.000Z',
      });
    }
    if (!answersMatch?.[3] && method === 'GET') return page(entry.answers);
  }

  // --- PATCH /creator/lists/:listID（編輯，§7；FEATURES.listLock 開啟時使用）---
  // 和 POST 一樣，null 或未定義欄位回 400；lock 有提供時 resetReadPermissions 必填
  if (creatorListMatch && method === 'PATCH') {
    if (!viewer) return fail(res, 401);
    const list = state.lists.get(creatorListMatch[1]);
    if (!list) return fail(res, 404, 'RESOURCE_NOT_FOUND');
    if (list.ownerUserCode !== viewer) return fail(res, 403, 'FORBIDDEN');
    const body = await readBody(req);
    const allowed = [
      'title',
      'description',
      'coverImage',
      'externalLink',
      'categoryID',
      'type',
      'lock',
    ];
    const invalid = Object.entries(body).some(
      ([key, value]) => !allowed.includes(key) || value === null
    );
    const lock = body.lock as
      | { method?: string; resetReadPermissions?: unknown }
      | undefined;
    if (
      invalid ||
      (body.title !== undefined && String(body.title).trim() === '') ||
      (lock && typeof lock.resetReadPermissions !== 'boolean')
    ) {
      return fail(res, 400, 'INVALID_REQUEST');
    }
    if (body.title !== undefined) list.title = String(body.title).trim();
    if (body.description !== undefined)
      list.description = String(body.description);
    if (body.coverImage !== undefined)
      list.coverImage = String(body.coverImage);
    if (body.externalLink !== undefined)
      list.externalLink = String(body.externalLink);
    if (body.categoryID !== undefined)
      list.categoryID = Number(body.categoryID);
    if (body.type !== undefined) list.type = Number(body.type);
    if (lock?.method === 'none') list.lockMethod = undefined;
    if (lock?.method === 'password' || lock?.method === 'question') {
      list.lockMethod = lock.method;
    }
    return ok(res, {
      id: list.id,
      title: list.title,
      description: list.description,
      coverImage: list.coverImage,
      externalLink: list.externalLink,
      categoryID: list.categoryID,
      type: list.type,
      lock: { method: list.lockMethod ?? 'none' },
      password:
        list.lockMethod === 'password'
          ? {
              id: `password-${list.id}`,
              status: 'active',
              password: MOCK_LIST_PASSWORD,
              capacity: {
                limitMode: 'limited',
                limitCount: 10,
                usedCount: 0,
                remainingCount: 10,
                isFull: false,
              },
            }
          : null,
    });
  }

  // --- POST /creator/lists（新 API；FEATURES.listLock 開啟時使用）---
  // BE（docs/api/2026-11-21-integration-list.md §1）會忽略 null 與未知欄位；mock 刻意回 400，
  // 用來確認前端不會送出這兩種值。
  // 與 BE mock 不同，這裡真的把名單存進 state，讓建立後導向的名單頁可以顯示。
  if (path === '/creator/lists' && method === 'POST') {
    if (!viewer) return fail(res, 401);
    const body = await readBody(req);
    const allowed = [
      'title',
      'description',
      'coverImage',
      'externalLink',
      'categoryID',
      'type',
      'lock',
    ];
    const invalid = Object.entries(body).some(
      ([key, value]) => !allowed.includes(key) || value === null
    );
    if (invalid || String(body.title ?? '').trim() === '')
      return fail(res, 400);
    const id = `new-${state.lists.size + 1}`;
    const now = '2026-09-12T00:00:00.000Z';
    const list = {
      id,
      title: String(body.title).trim(),
      description: String(body.description ?? ''),
      coverImage: String(body.coverImage ?? ''),
      externalLink: String(body.externalLink ?? ''),
      categoryID: Number(body.categoryID ?? 1),
      type: Number(body.type ?? 1),
    };
    state.lists.set(id, {
      ...list,
      likeCount: 0,
      likedBy: new Set<string>(),
      createdAt: now,
      updatedAt: now,
      ownerUserCode: viewer,
      ideas: [],
    });
    const lock = body.lock as { method?: string } | undefined;
    const lockMethod = lock?.method ?? 'none';
    return ok(res, {
      ...list,
      lock: { method: lockMethod },
      // BE 2026-12-10：密碼上鎖的建立會回系統產生的密碼與名額
      ...(lockMethod === 'password' && {
        password: {
          id: `password-${id}`,
          status: 'active',
          password: MOCK_LIST_PASSWORD,
          capacity: {
            limitMode: 'limited',
            limitCount: 10,
            usedCount: 0,
            remainingCount: 10,
            isFull: false,
          },
        },
      }),
    });
  }

  // --- PUT /lists/:listID（編輯）---
  const listPutMatch = /^\/lists\/([^/]+)$/.exec(path);
  if (listPutMatch && method === 'PUT') {
    if (!viewer) return fail(res, 401);
    const list = state.lists.get(listPutMatch[1]);
    if (!list) return fail(res, 404);
    const body = await readBody(req);
    if (body.title === '__FAIL__') return fail(res, 500); // 錯誤注入
    list.title = String(body.title ?? list.title);
    list.description = String(body.description ?? list.description);
    list.coverImage = String(body.coverImage ?? list.coverImage);
    list.externalLink = String(body.externalLink ?? list.externalLink);
    list.categoryID = Number(body.categoryID ?? list.categoryID);
    list.type = Number(body.type ?? list.type);
    return ok(res, { id: list.id });
  }

  // --- POST /lists/:listID/unlock（讀者解鎖；docs/api/2026-11-21-integration-list.md §4、§8）---
  // 只做 e2e 需要的分支：ID 不符 → 409 LOCK_STATE_CHANGED；密碼錯 → 403 INVALID_PASSWORD
  const unlockMatch = /^\/lists\/([^/]+)\/unlock$/.exec(path);
  if (unlockMatch && method === 'POST') {
    if (!viewer) return fail(res, 401);
    const list = state.lists.get(unlockMatch[1]);
    if (!list) return fail(res, 404, 'RESOURCE_NOT_FOUND');
    const body = await readBody(req);
    if (body.method !== list.lockMethod) {
      return fail(res, 409, 'LOCK_STATE_CHANGED');
    }
    if (list.lockMethod === 'password') {
      if (body.passwordID !== `password-${list.id}`) {
        return fail(res, 409, 'LOCK_STATE_CHANGED');
      }
      if (body.password !== MOCK_LIST_PASSWORD) {
        return fail(res, 403, 'INVALID_PASSWORD');
      }
    }
    if (list.lockMethod === 'question') {
      if (body.questionID !== `question-${list.id}`) {
        return fail(res, 409, 'LOCK_STATE_CHANGED');
      }
      if (typeof body.answer !== 'string' || body.answer.trim() === '') {
        return fail(res, 400, 'INVALID_REQUEST');
      }
    }
    list.unlockedBy?.add(viewer);
    return ok(res, {
      listID: list.id,
      access: accessPayload(list, viewer),
    });
  }

  // --- GET /lists/:listID ---
  const listMatch = /^\/lists\/([^/]+)$/.exec(path);
  if (listMatch && method === 'GET') {
    const list = state.lists.get(listMatch[1]);
    if (!list) return fail(res, 404);
    // private list 對非擁有者回 403（匿名 SSR 也會拿到 403）
    if (list.type === 2 && viewer !== list.ownerUserCode) return fail(res, 403);

    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 3);
    return ok(
      res,
      {
        ...listPayload(list, viewer),
        ideas: list.ideas.slice(offset, offset + limit),
      },
      { offset, limit, totalElements: list.ideas.length }
    );
  }

  // --- GET /ideas?listID&offset&limit ---
  if (path === '/ideas' && method === 'GET') {
    const list = state.lists.get(url.searchParams.get('listID') ?? '');
    if (!list) return fail(res, 404);
    if (list.type === 2 && viewer !== list.ownerUserCode) return fail(res, 403);
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 20);
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    return res.end(
      JSON.stringify({
        ideas: list.ideas.slice(offset, offset + limit),
        ideaTotalCount: list.ideas.length,
      })
    );
  }

  // --- POST /ideas ---
  if (path === '/ideas' && method === 'POST') {
    if (!viewer) return fail(res, 401);
    const body = await readBody(req);
    const list = state.lists.get(String(body.listID));
    if (!list) return fail(res, 404);
    const idea = {
      id: `${list.id}-idea-new-${list.ideas.length + 1}`,
      title: String(body.title ?? ''),
      description: String(body.description ?? ''),
      coverImage: String(body.coverImage ?? ''),
      externalLink: String(body.externalLink ?? ''),
    };
    list.ideas.unshift(idea);
    return ok(res, { ...idea, listID: list.id });
  }

  // --- DELETE /ideas/:ideaID ---
  const ideaMatch = /^\/ideas\/([^/]+)$/.exec(path);
  if (ideaMatch && method === 'DELETE') {
    if (!viewer) return fail(res, 401);
    for (const list of state.lists.values()) {
      const index = list.ideas.findIndex((i) => i.id === ideaMatch[1]);
      if (index >= 0) {
        list.ideas.splice(index, 1);
        return ok(res, null);
      }
    }
    return fail(res, 404);
  }

  // --- POST /like, POST /unlike ---
  if ((path === '/like' || path === '/unlike') && method === 'POST') {
    if (!viewer) return fail(res, 401);
    const listID =
      url.searchParams.get('listID') ?? String((await readBody(req)).listID);
    const list = state.lists.get(listID);
    if (!list) return fail(res, 404);
    if (path === '/like' && !list.likedBy.has(viewer)) {
      list.likedBy.add(viewer);
      list.likeCount += 1;
    }
    if (path === '/unlike' && list.likedBy.has(viewer)) {
      list.likedBy.delete(viewer);
      list.likeCount -= 1;
    }
    return ok(res, null);
  }

  // --- POST /follow, POST /unfollow ---
  if ((path === '/follow' || path === '/unfollow') && method === 'POST') {
    if (!viewer) return fail(res, 401);
    const target = [...state.users.values()].find(
      (u) => String(u.id) === url.searchParams.get('userID')
    );
    if (!target) return fail(res, 404);
    if (path === '/follow') target.followedBy.add(viewer);
    else target.followedBy.delete(viewer);
    target.followerCount = target.followedBy.size;
    return ok(res, null);
  }

  // --- GET /publish/limits/lists, /publish/limits/ideas ---
  if (path.startsWith('/publish/limits/') && method === 'GET') {
    if (!viewer) return fail(res, 401);
    return ok(res, {
      usedCount: 2,
      limitCount: 10,
      remainingCount: 8,
      isUnlimited: false,
    });
  }

  // --- GET /:userCode/lists ---
  const userListsMatch = /^\/([^/]+)\/lists$/.exec(path);
  if (userListsMatch && method === 'GET') {
    const owner = userListsMatch[1];
    const all = [...state.lists.values()].filter(
      (l) => l.ownerUserCode === owner && (l.type === 1 || viewer === owner)
    );
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 10);
    return ok(
      res,
      all.slice(offset, offset + limit).map((l) => ({
        id: l.id,
        title: l.title,
        description: l.description,
        coverImage: l.coverImage,
        externalLink: l.externalLink,
        categoryID: l.categoryID,
        type: l.type,
        lock: { method: l.lockMethod ?? 'none' },
      })),
      { offset, limit, totalElements: all.length }
    );
  }

  // --- GET /:userCode/info ---
  const infoMatch = /^\/([^/]+)\/info$/.exec(path);
  if (infoMatch && method === 'GET') {
    const user = state.users.get(infoMatch[1]);
    if (!user) return fail(res, 404);
    return ok(res, {
      id: user.id,
      displayName: user.displayName,
      userCode: user.userCode,
      profileImage: user.profileImage,
      listCount: user.listCount,
      followerCount: user.followerCount,
      followingCount: user.followingCount,
      // 匿名一律 false —— follow 版的同款汙染源
      isFollowing: viewer ? user.followedBy.has(viewer) : false,
    });
  }

  return fail(res, 404);
};
