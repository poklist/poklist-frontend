# Relist 專案接管手冊 (Architecture & Handover)

> 對象：未曾接觸本 repo 的工程師或 AI 模型。
> 目標：在不需要逐檔閱讀的情況下，能正確判斷「該把新功能寫在哪、為什麼這樣寫、地雷在哪」。
> 補充閱讀：
>
> - `docs/functional-programming.md`：FP 工具與 `useAuth*` 高階 hook
> - `src/components/README.md`、`src/components/ui/README.md`：元件層級規約
> - `src/components/Drawer/README.md`、`src/providers/README.md`：Provider 規範
> - `docs/superpowers/`、`docs/handoff/`：本機工作筆記，不在 Git；內容以本文件與 `docs/api/` 為準
> - `docs/api/`：BE 提供的 API 串接文件（目前為名單上鎖 Mock API，見 §13「名單上鎖 API 串接」）

---

## 1. 產品與專案速覽

- **品牌**：Relist（網域 `relist.cc`）。早期內部稱 *Poklist*，repo 名與部分 mock data 仍保留此命名。
- **產品形態**：行動裝置優先（max width 430 px）的「清單社群」。使用者建立 `List → Idea`，並可被 Like、Follow、Discovery、Official Collections 等社交流瀏覽。
- **package.json `name`**：`relist`，private。
- **Node 版本**：22.23.4（npm 10.9.9，以 `.nvmrc` 為準）。Docker 內亦使用 `node:22-alpine`。⚠️ shell 若停在舊版 Node（如 v10），`npx tsc` 會直接報 `Unexpected token ?`，而 `npm run tsc` 可能無輸出且 exit 0、看似通過 — 先 `nvm use`。
- **預設 dev port**：8080（`next dev -p 8080`）。Docker container 內為 5173。
- **入口流程**：`/` → `useEffect` redirect 到 `/discovery`（[src/app/page.tsx](src/app/page.tsx)）。

---

## 2. 技術棧總覽

| 類別 | 套件 | 角色 |
|---|---|---|
| Framework | `next@14.2.35`（App Router, `output: 'standalone'`） | SSR / RSC、檔案系統路由 |
| Language | `typescript@^5.5`、`strict` 開啟，`noUnusedLocals/Parameters` | 全專案類型保證 |
| UI Library | `@radix-ui/*`、`@radix-ui/themes`、shadcn 風格 [src/components/ui](src/components/ui)、`vaul`（drawer base）、`lucide-react`、`react-easy-crop`、`react-virtual-sortable` + `sortable-dnd` | 元件 / 互動 |
| Styling | `tailwindcss@^3.4`、`tailwindcss-animate`、`class-variance-authority`、`clsx`、`tailwind-merge`、`prettier-plugin-tailwindcss` | 設計系統與 className 合併 |
| State | `zustand@^5` + `zustand/middleware` (persist) | 客戶端全域狀態 |
| Server State | `@tanstack/react-query@^5.72`、`react-query-devtools` | 快取 / 失效 / Mutation |
| HTTP | `axios@^1.15` + 自訂攔截器 [src/api/axios.ts](src/api/axios.ts) | 所有對後端的請求 |
| Contract / 驗證 | `@ts-rest/core`、`@ts-rest/react-query`、`zod@^3.23` | contract-first API 層（遷移已完成，見 §4.2） |
| Form | `react-hook-form@^7.53` + `@hookform/resolvers/zod` | Form 與驗證 |
| i18n | `@lingui/core`、`@lingui/react`、`@lingui/macro`、`@lingui/swc-plugin`（Next experimental swcPlugins） | 多語系 `en` / `zh-TW` |
| Auth | `@react-oauth/google`（Google One-Tap / 標準按鈕） | 第三方登入 |
| Date | `moment` | PostgreSQL 時間字串解析 |
| Edge / 函式 | `@netlify/functions`（依存在但目前未直接使用） | 未來邊緣函式預備 |
| Build / Lint | `eslint@^8` + `typescript-eslint` + `next/core-web-vitals`、Prettier、SWC | 程式碼品質 |
| Deployment | **Netlify** 為主（[netlify.toml](netlify.toml)：build = `npm run build`、publish = `.next`，含完整 Security Headers / CSP） / **Dockerfile**（Cloud Run target，硬編 `NEXT_PUBLIC_*` 三個變數） | 雙軌部署 |

`next.config.mjs` 重點：

- `experimental.swcPlugins`：注入 `@lingui/swc-plugin`，讓 `t` / `Trans` 在 build time 處理。
- `optimizePackageImports`：列出 radix、tanstack、lingui、zod、zustand、lucide 等，減少 bundle。
- `eslint.ignoreDuringBuilds: true`：CI 不會因為 lint 失敗中斷。
- `images.remotePatterns`：僅允許 `https://image.relist.cc/**`。新增來源時必須在此白名單。

---

## 3. 目錄結構（語意分層）

```
src/
├── app/                  # Next App Router 頁面 + 頁面私有元件（_components / _hooks）
│   ├── layout.tsx        # 全站 RootLayout：字型、metadata、AppProviders、ConditionalLayout
│   ├── page.tsx          # `/` → redirect /discovery
│   ├── [userCode]/       # 動態 user 路由（去除 @ 前綴後的 userCode）
│   │   ├── layout.tsx        # 驗證 userRoute、提供 UserRouteProvider
│   │   ├── page.tsx + client.tsx # 個人頁 (TileBackground + HeroSection + ListSection，元件來自 app/user/_components)
│   │   ├── UserRouteProvider.tsx
│   │   └── list/             # _components/{Header, DeleteButton}（⚠️ 與 _shared 重複，見 §13）
│   │       └── [id]/         # 名單檢視 / edit / reorder / idea/[ideaID]
│   ├── user/             # ⚠️ 非一般頁面：沒有 page.tsx。`_components/` 放個人頁元件（HeroSection / ListSection / TileBackground / FollowRelationsDrawer…，
│   │                      #   供 [userCode]/client.tsx 跨路由 import）；`edit/page.tsx` = 自身 profile 編輯，路由為 **`/user/edit`**
│   │                      #   （`'user'` 已列入 systemRoutes，不會被 [userCode] 吃掉）
│   ├── discovery/        # 首頁 feed（lazy IntersectionObserver、scroll restore via sessionStorage）
│   ├── official/         # 官方介紹頁
│   ├── settings/         # 設定（語言切換、Block、Links）
│   ├── idea/、list/      # 建立 / 編輯流程。list Form 已模組化：
│   │                      #   list/_components/Form/{index.tsx 容器, <PascalCase>/ 欄位與 drawer}；草稿 hook 在 list/_hooks/useListDraft
│   │                      #   header 由頁面父層（list/create/page.tsx、[userCode]/list/[id]/edit/client.tsx）提供，
│   │                      #   存檔鈕內聯於表單底部（ListForm 以 forwardRef 露 requestClose 給父層 header）
│   │                      #   描述／網址／封面收在「更多內容」(isExpand) 後；CategoryDropdown 提供範例主題一鍵帶入
│   │                      #     （title 已有內容時先開 ResetTitleWarnDrawer 確認取代；分類 pill 只在編輯模式 `isEdit` 顯示）
│   │                      #   VisibilityFields：公開／隱藏 radio 綁 `type`，「設定上鎖」switch 只反映 form 的 `lock`（`useController`），設定頁按「完成」才變開；
│   │                      #     收 `isEdit`，編輯模式才顯示 EditLockTypeDrawer 與「更換上鎖方式／解除上鎖」（上鎖功能進行中，見 §13）
│   ├── error/、goToMobile/、not-found.tsx、sitemap.ts、robots.txt
│   ├── _layout/_components/  # 桌面包殼用的 Background、BottomNav、PromptText（扁平 .tsx）
│   └── _shared/_components/List/  # 跨路由共用的 List Header、DeleteButton
├── api/                  # API 層：ts-rest contracts + zod schemas + react-query 整合
│   ├── axios.ts          # axios 實例 + interceptors（auth 注入 / abort 追蹤 / 狀態碼 toast 決策，見 §4.3）
│   ├── fetcher.ts        # ts-rest 用 axiosFetcher：非 2xx 轉 ts-rest error result + buildHeaders
│   │                      # 並導出快取型別 TsRestCacheEntry / TanStackCache / InfiniteCache（見 §4.5）
│   ├── whitelist.ts      # ABORT_WHITELIST（不可被 abortAll 取消）+ STATUS_WHITELIST（特定 API+狀態碼靜默不彈 toast）
│   │                      # 兩者皆為 { method, pattern: RegExp } regex matcher，支援動態 path
│   ├── contracts/        # ts-rest AppRoute 定義
│   ├── schemas/          # zod schemas（同時導出 request / response；所有 id 為 z.string()）
│   └── query/            # 由 contracts 派生的 react-query client (`initQueryClient`)
├── hooks/
│   ├── api/              # **標準** API hooks（query + mutation 皆在此）：包 `xxxQuery.method.useQuery/useMutation`
│   │   │                  # categories / discovery / follow / followers / followings / ideas / lists / unfollow / users
│   │   └── utils.ts      # updateEntryCaches / updateInfiniteCaches：mutation onSuccess 快取更新共用 helper（見 §4.5）
│   ├── queries/publish/  # useCheckCreateQuota（命令式額度查詢，見 §4.6）+ cachesUpdater + quota.ts
│   ├── mutations/        # 點擊型社交動作編排（樂觀更新 + 防抖，見 §4.4）
│   │   ├── followUnfollow/    # useFollowAction + cache updaters + schema
│   │   └── optimistic/        # 共用 infra（debounceRegistry / optimisticUpdateHandler）+ likeUnlike/
│   ├── ui/               # useAutoResizeTextarea、useFormErrorHandler
│   ├── useAuth.ts        # FP 風格 hook：useAuthCheck / useAuthProtect / useAuthPipe / useAuthWrapper / useConditionalExecution
│   ├── useAuthRequired.ts# 「未登入時打開 LoginDrawer + toast」的單一入口
│   ├── useStrictNavigateNext.ts # **全站唯一允許的路由方法**（useTransition + 自動 setIsLoading）
│   ├── useToast.ts       # react-hot-toast 風格 reducer，TOAST_LIMIT=1
│   ├── useUserRouteContext.ts   # 取得 [userCode] 路由 context
│   ├── useCheckStorage.ts# 啟動時做 localStorage 版本遷移
│   ├── useAsyncAction.ts # async handler 包成同步 onClick：in-flight 防連點 + rejection 統一走 onError（⚠️ 不適用於 Strict Mode effect，見 §13.3）
│   ├── useLogin.ts       # Google credential → POST /auth/google（直接 axios，非 ts-rest）→ login + resetIdentityCaches + setMe
│   ├── useIsMobile.ts、useIdle.ts、useTimeout.ts、useClipboard.ts、useScrollPosition.ts、useAutosizeTextArea.ts
├── stores/               # Zustand stores（皆 default export）
│   ├── useAuthStore.ts        # isLoggedIn / accessToken；persist=auth-storage；logout 連動 user/editProfile
│   ├── useUserStore.ts        # 目前登入者 `me`；persist=user-storage
│   ├── useCommonStore.ts      # 全域 isLoading、errorDrawerMessage、isLoginDrawerOpen
│   ├── useEditProfileStore.ts # 編輯中的 newUserInfo + isModified()
│   ├── useFollowingStore.ts   # Map<userCode, {followingState, followerCount}>
│   ├── useLikeStore.ts        # Map<listID, isLiked>
│   ├── useLayoutStore.ts      # isMobile
│   ├── useTemporaryIdeaStore.ts # 草稿轉場用，雙寫 localStorage
│   └── useUIStore.ts          # scrollToTop fn、Discovery expandedCategories
├── providers/            # 統一 Provider 入口
│   ├── index.tsx          # AppProviders = LanguageProvider > ClientProviders
│   └── ClientProviders.tsx# QueryClientProvider + Radix Theme + Drawer / FakePage Provider + 全域 Loading/Login/Error/CreateDrawer/Toaster + Devtools
├── components/
│   ├── ui/               # shadcn 風格基礎元件，**檔名小寫**；button.tsx 內定義 Variant/Size/Shape enum
│   ├── Drawer/、FakePage/、Language/  # Context Provider 套件（含 README）
│   ├── Header/、Footer/、ImageUploader/、ImageCropper/、ImagePreview/、Dropdown/、Radio/、Loading/、ErrorDrawer/、ConditionalLayout/
│   ├── SwitchWithIcon/   # cva 主題化 switch（見 §8）
│   ├── LocalDate/        # BE 時間字串以當地時區顯示「YYYY 年 M 月 D 日」（Lingui `<Trans>`）；只用在 client 渲染的內容，SSR 會因時區不同 hydration mismatch
│   ├── FollowButton/     # 列表每一列的追蹤按鈕（追蹤清單 drawer、回覆列表）：狀態讀 useFollowingStore，只在 store 沒紀錄時 seed；已刪除會員與自己不顯示
│   ├── JsonLd/           # SEO 結構化資料 <script type="application/ld+json">（已 escape `<`）
│   └── README.md         # 元件分層規約（**必讀**）
├── constants/            # routes / form / list / i18n / DragAndDrop / Drawer (DrawerIds) / Home / Lists / User / externalLink
├── enums/                # 全域 Enums（index.enum.ts 為入口），分子目錄 Style / Lists / EditField
├── types/                # 各領域型別：User / List / Idea / Discovery / Relation / Settings / Home / EditField；common.ts 內含 zod schema (IdeaFormSchema / ListBaseSchema / LockQuestionSchema / ListLockSchema / ListFormSchema)；
│                          #   response.ts（舊 `IResponse<T>`，仍有 3 處引用）、global.ts、images.d.ts
├── lib/                  # 純函式工具，不含 hook
│   ├── utils.ts          # cn、localStorage helpers、to (Promise tuple)、檔案 / Base64 / URL 處理
│   ├── functional.ts     # compose / pipe / when / curry / partial / memoize / throttle / debounce / enhancedDebounce / sortObjectKeys
│   ├── abortManager.ts   # 全域 AbortController 管理（track/untrack/abortAll/abortKey）
│   ├── storage.ts        # checkAndMigrateStorage：版本不符就 localStorage.clear()
│   ├── routeMigration.ts # @ 前綴遷移與 isUserRoute 系統路由判斷
│   ├── metadata.ts       # createBaseMetadata / OpenGraph / Twitter 工廠
│   ├── time.ts           # 解析 PG datetime + locale 格式化；getLocalDateParts（ISO 8601／PG 格式 → 當地時區年月日，給 components/LocalDate）
│   ├── validator.ts      # validateUserCode + resolveListFormError / resolveIdeaFormError
│   ├── openLink.ts       # window.open noopener noreferrer
│   ├── queryClient.ts    # getQueryClient()：server 每次新建、browser 端單例
│   ├── identity.ts       # resetIdentityCaches()：登入身分變更時清 query cache + following / like store
│   └── seo/              # fetchers.ts（Server Component 的 SEO fetch，revalidate 由 SEO_FETCH_REVALIDATE 控制）、prefetch.ts（toTsRestEntry 轉 hydration 格式）
├── locales/              # lingui 編譯產物（en / zh-TW）
├── assets/               # 靜態圖片、SVG
└── index.css             # Tailwind layer 與 CSS variable

e2e/                      # Playwright E2E：mock-server / fixtures / specs / smoke
tests/unit/               # Vitest 單元測試，路徑鏡像 src/（src/a/b.ts → tests/unit/a/b.test.ts）
playwright.config.ts
vitest.config.ts
```

### Component Folder Rules（強制）

源自 [src/components/README.md](src/components/README.md)，違反者視為 *legacy*：

1. shadcn UI → `@/components/ui/<lowercase>.tsx`
2. 全站共用元件 → `@/components/<PascalCase>/index.tsx`
3. 頁面專屬元件 → `@/app/<route>/_components/<PascalCase>/index.tsx`
4. 頁面專屬 hook → `_hooks/`；頁面 client component → `client.tsx`（如 `app/[userCode]/list/[id]/client.tsx`）
5. `_components/` / `_hooks/` 只放在**路由層**。元件的子元件直接用 PascalCase 資料夾放在該元件資料夾內（如 `Form/VisibilityFields/LockTypeDrawer/`），元件私有 hook 直接放在元件資料夾（如 `ListCard/useListCard.tsx`）。不要再建巢狀 `_components/`（見 §13 #8）。

---

## 4. 三大跨切核心

### 4.1 Provider 階層（從外到內）

```
<html><body>
  AppProviders
   └─ LanguageProvider          # 載入 messages.ts，使用 WatchLocale 強制 re-render
       └─ I18nProvider
       └─ ClientProviders
           └─ QueryClientProvider (retry: 401/403/404 不重試 + 一次失敗止損；staleTime 60s, gcTime 5min)
               └─ Radix <Theme>
                   └─ DrawerProvider   # Set<drawerId> 管理多抽屜
                       └─ FakePageProvider  # 'editField' | 'listSelector' | 'lockConfig' | 'replyList' 四種 pageType，可疊加；payload 每頁各存一份，以 `getPayload(pageType)` 取得對應型別
                           ├─ children
                           ├─ GlobalLoading (聽 useCommonStore + useIsFetching/Mutating)
                           ├─ LoginDrawer
                           ├─ ErrorDrawer
                           ├─ CreateListOrIdeaDrawer
                           └─ ReactQueryDevtools
               └─ <Toaster /> (UI sibling)
└─ ConditionalLayout            # mount 後才 render；桌機不再導去 /goToMobile，白框外殼目前只套用在 /goToMobile
```

要點：

- **`'use client'` 邊界**：`AppProviders`、`LanguageProvider`、`ClientProviders` 皆是 client component；`app/layout.tsx` 維持 RSC。`generateMetadata` 仍跑在 server side（見 `app/[userCode]/list/[id]/page.tsx`，會在 SSR 直接呼叫後端 `/lists/:id` 與 `/:userCode/info` 用作 OG）。
- **裝置偵測雙軌**：`useIsMobile` 寫入 `useLayoutStore`，供 `ConditionalLayout` 的桌面白框使用。2026-12-28 起桌機可直接瀏覽與編輯（PM 試用），`ConditionalLayout` 不再導向 `/goToMobile`；桌機頁面目前撐滿視窗，白框只套用在 `/goToMobile`。

### 4.2 API 層：ts-rest contract-first（遷移已實質完成）

ts-rest 遷移在 **consumer 層已完成**：`hooks/queries/*` 全部與 `hooks/mutations/*` 的純 API hooks 已**零引用**，僅剩檔案未刪（見 §13）。所有新工作一律走標準鏈：

```
src/api/schemas/<name>.ts     # zod schema（createResponseSchema 包 response；id 一律 z.string()）
  → src/api/contracts/<name>.ts   # AppRoute（method/path/query/body/responses）
  → src/api/query/<name>.ts       # initQueryClient(router, { api: axiosFetcher }) + 導出 Request/Response 型別
  → src/hooks/api/<name>/keys.ts  # query key factory
  → src/hooks/api/<name>/useXxx.ts # useQuery / useMutation hook
```

| 維度 | 規約 |
|---|---|
| 請求 | `xxxQuery.method.useQuery / useMutation`，底層 `axiosFetcher` |
| 驗證 | zod schema，runtime 安全；預設值用 `.default(...)` |
| Query Key | `xxxKeys.xxx(id)`（`hooks/api/<resource>/keys.ts`）；舊 `constants/queryKeys.ts` 僅剩死碼引用 |
| 錯誤型別 | `ErrorResponse<typeof contract>`（`@ts-rest/react-query`）— fetcher 已把非 2xx 轉為 ts-rest result，此型別是**真實的**（見 §4.5） |
| 成功型別 | `ClientInferResponseBody<typeof contract, 200>` 或 query/ 導出的 `XxxResponse['content']` |

唯二例外（非純 API hook，編排層）：`useLikeAction` / `useFollowAction`（§4.4）。

### 4.3 共用網路機制（[src/api/axios.ts](src/api/axios.ts)）

- 請求攔截：
  - 自動建立 `AbortController` 並 `track(controller, '<METHOD> <path>')` 到 [src/lib/abortManager.ts](src/lib/abortManager.ts)（白名單 [src/api/whitelist.ts](src/api/whitelist.ts) 排除）。
  - 注入 `Authorization: Bearer <accessToken>`，token 來自 `useAuthStore.getState().accessToken`。
  - ⚠️ 已知 bug：request error handler 內呼叫 `useStrictNavigationAdapter()` 屬非法 hook 呼叫（攔截器非 React 環境），見 §13。
- 回應攔截（狀態碼管理），決策順序固定：
  1. **2xx**：一律不彈 toast；開發環境遇非 200 的 2xx 會 `console.warn`。
  2. **CanceledError**：跳過（`isDebug: true` 時 warn）。
  3. **401（獨立優先，不可被白名單繞過）**：toast `StatusErrorMessageI18n[401]` → `logout()` → `window.location.href = '/'`（清空 zustand persist）。
  4. **`isStatusWhitelist(method, path, status)`**：命中 `STATUS_WHITELIST`（regex matcher）→ 靜默 reject，交由呼叫端自行處理。
  5. **文案表**：`StatusErrorMessageI18n[status]`（[src/constants/i18n.ts](src/constants/i18n.ts)，`msg` 惰性 descriptor + `i18n._()`）有對應就彈。
  6. **fallback**：`錯誤${status}，請聯繫客服。`；無 response（網路錯誤）則彈 `StatusErrorMessageI18n[500]`。

**全域取消**：`abortAll()` / `abortKey()` 可用於頁面切換時批次取消未完成請求。若有 race-sensitive API（例如登入後立刻打 /me），請加入 `ABORT_WHITELIST`，否則可能在路由切換時被殺。`ABORT_WHITELIST` 與 `STATUS_WHITELIST` 同檔同型（`{ method, pattern: RegExp }`），新增規則時注意 pattern 對 query string 前的 path 比對。

### 4.4 樂觀更新 + 防抖模板

`useLikeAction` / `useFollowAction` 是兩個範本，模式為：

1. 全模組共享 `debounceMap: Map<string, Timeout>`，key 用 `like-<listID>` / `follow-<target.userCode>`（**key 必須含 target**，否則列表場景連點不同對象會互砍 timer）。
2. 點擊 → 先呼叫 `createOptimisticUpdateHandler(delta, targetUserID, updateCache).optimisticUpdate()`（更新 zustand + react-query cache）；失敗時 `rollback()` 套反向。**正反向必須對稱** — 若樂觀路徑沒套 cache 更新，rollback 也不可套，否則錯誤時 cache 被反向汙染。
3. `setTimeout` 到期時先比對 confirmed 基準：**僅在「`hasConfirmedFollowingState` 確實有紀錄且 `optimisticValue === confirmedValue`」時才跳過 API**；沒有紀錄一律送出（防 unfollow 靜默失敗）。confirmed 值由 mutation `onSuccess` 寫入（`setConfirmedIsLiked` / `setConfirmedIsFollowing`）。
4. `shouldAllow` / `onNotAllowed` 由呼叫端注入；常見組合：`shouldAllow: () => isLoggedIn`、`onNotAllowed: handleAuthRequired`（[useAuthRequired](src/hooks/useAuthRequired.ts) 會打開 LoginDrawer + toast）。
5. `useFollowAction` 為 **per-target instance**：`target: { userID, userCode }` 於 hook init 綁定，`follow()` / `unfollow()` 無參數；API call 委派給 `usePostFollowUser` / `usePostUnfollowUser`（ts-rest），編排層只負責樂觀更新 + 防抖 + rollback 接線。
6. **模組化已完成（2026-06 執行）**，目錄結構：
   - `mutations/optimistic/`：共用基礎設施 — `optimisticUpdateHandler.ts`（delta + rollback 工廠）、`debounceRegistry.ts`（`createDebounceRegistry(prefix)` factory，per-動作類型隔離 Map）
   - `mutations/followUnfollow/`：`schema.ts`（zod 型別）/ `followDebounce.ts` / `useFollowListCachesUpdate.ts` / `useFollowCountCachesUpdate.ts` / `useFollowAction.ts`（組裝層，~128 行）— 3 個 consumer 已接線
   - `mutations/optimistic/likeUnlike/`：`schema.ts` / `useLikeAction.ts` — **已建但未接線**（`client.tsx` 仍用舊檔，見 §13）

未來新增「點擊型社交動作」時請沿用此模式而非重寫 mutation。

### 4.5 ts-rest mutation 標準模式（必讀）

所有 `hooks/api/**/use{Post,Put,Delete}*.ts` 遵守同一形狀，新 mutation 照抄：

```ts
interface UseXxxOptions {
  onSuccess?: (data: XxxResponse['content']) => void;            // 傳 content，不傳整個 body
  onError?: (error: ErrorResponse<typeof contract>, request?: XxxRequest) => void;
}

export const useXxx = (options: UseXxxOptions) => {
  const queryClient = useQueryClient();
  return xxxQuery.method.useMutation({
    onSuccess: (response) => {
      const data = response.body.content;
      try {
        // 快取更新一律走 utils，不手寫 setQueryData 樣板
        updateEntryCaches<typeof contract>(queryClient, keys.xxx(id), (previousBody) => ({...}));
        updateInfiniteCaches<typeof contract>(queryClient, keys.infinite(id), (previousPages) => [...]);
      } catch (error) {
        console.warn('Refetch failed, but xxx succeeded:', error);  // 快取失敗不影響成功回報
      } finally {
        options.onSuccess?.(data);
      }
    },
    onError: (error, request) => options.onError?.(error, request.query ?? request.params),
  });
};
```

關鍵約定：

- **`hooks/api/utils.ts`**：`updateEntryCaches`（單筆 entry，updater 收 `body` 回 `body`）/ `updateInfiniteCaches`（無限捲，updater 收 `pages[]` 回 `pages[]`）。包裝層負責解開 / 包回與 `!caches` 早退，updater 只寫領域邏輯，**必須 immutable spread**，禁止就地 mutate cache 物件。
- **`src/api/fetcher.ts` 的錯誤轉換**：`axiosFetcher` 以 try/catch 把 axios 的非 2xx reject 轉成 `{ status, body, headers }` result 回傳 — 因此 ts-rest 能按 status 分流、`ErrorResponse<contract>` 型別真實可用。網路錯誤 / cancel 仍然 throw。
- **快取型別**：單筆 `TsRestCacheEntry<TBody>`、無限捲 `InfiniteCache<TBody>`（= `InfiniteData<TsRestCacheEntry<TBody>, number>`），皆從 `@/api/fetcher` 導入。有 contract route 可用時優先 `ClientInferResponseBody` / `ErrorResponse`，只有 body 型別時才用 `TsRestCacheEntry`。
- **onError 不要 toast**：axios 攔截器已按 §4.3 流程彈過；hook 內只做 rollback / 呼叫端 callback。
- **無限捲快取與順序變更不相容**：offset 分頁下若 mutation 改變了整體排序（如 reorder），手動 cache surgery 救不了未 fetch 的部分 — 改用 `invalidateQueries`（可先把 pages 砍到第一頁再 invalidate，refetch 從 N 支降為 1 支）。`usePostIdeasReorder` 為範例。

### 4.6 發佈額度（publish limits）與命令式查詢模式

免註冊體驗的額度牆：List / Idea 建立數有上限，用罄時彈 `SignupDrawer`。三個關鍵模式：

- **`src/hooks/queries/useCheckCreateQuota.ts`**：條件式序列查詢 — List 額度 →（滿了才）userLists →（再）逐 List 的 Idea 額度。因為流程是「條件 + 序列 + 動態 N 支」，**不能用 reactive custom hooks**（Rules of Hooks），改用 ts-rest client 的 **`.fetchQuery(queryClient, queryKey, args)`** 命令式取值 — 與 `useQuery` 共用同一 cache/staleTime/去重。`checkCanCreate(targetListID?)`：帶 listID 走單 List 精準分支；不帶走通用分支（內含 `me.userCode` 空值守衛 — **`fetchQuery` 不受 hook 的 `enabled` 保護**，守衛必須自帶）。
- **動態 N 筆 reactive 查詢用 `useQueries`**：`ListSelectorFakePage` 對 payload.lists 逐一查 Idea 額度 → `publishQuery.getIdeasLimits.useQueries({ queries: lists.map(...) })`，頂層一次呼叫，內部展開 N 筆，與 fetchQuery 共用 cache。載入中 fallback 放行避免閃鎖。
- **Drawer 鎖定 + open-time 控制**：`DrawerComponent` 支援 `isCloseable`（擋 esc / 點外 / 下拉手勢 / onOpenChange 總閘門）；`openDrawer(options?: DrawerOpenOptions)` 可於**開啟時**決定該次鎖不鎖（provider 以 `Map<drawerId, options>` 存 per-open 設定，優先於元件 prop）。route 變更（`usePathname`）強制關閉所有 drawer — 鎖定 drawer 的合法逃生口是「回上一頁」。

---

## 5. 全域狀態（Zustand）策略

| Store | 持久化 | 重點 |
|---|---|---|
| `useAuthStore` | `auth-storage` | logout 會連動清空 `useUserStore.me` 與 `useEditProfileStore.newUserInfo` |
| `useUserStore` | `user-storage` | `me` 預設 `emptyUser`（避免 `me?.` 漫天散落） |
| `useEditProfileStore` | ❌ | 暫存 profile 編輯，提供 `isModified()` 比對 |
| `useCommonStore` | ❌ | 全域 Loading / LoginDrawer / ErrorDrawer 三個 UI 開關 |
| `useFollowingStore` | ❌ | Map 結構支援多 userCode 並行 |
| `useLikeStore` | ❌ | Map 結構支援多 listID 並行 |
| `useLayoutStore` | ❌ | isMobile，僅在 client mount 後賦值 |
| `useTemporaryIdeaStore` | localStorage 雙寫 | 草稿跨路由傳遞 |
| `useUIStore` | ❌ | scrollToTop 函數注入、Discovery 展開狀態 |

**LocalStorage 結構**（`LocalStorageKey` enum）：

- `_storage_version`：版本字串，與 `STORAGE_VERSION`（`src/lib/storage.ts`）比對，不合就 `localStorage.clear()` 並要求重登入。**【✅ 已自動同步】** `next.config.mjs` 於 build time 讀取 `package.json` 的 `version` 注入 `env.NEXT_PUBLIC_APP_VERSION`，`storage.ts` 以 zod（`/^\d+\.\d+\.\d+$/`）parse 後導出 — **只需改 `package.json` 版本**，兩處自動一致；格式不符會在啟動時直接 throw。
- `selected_language`、`selected_location`、`idea_draft`、`list_draft`。

---

## 6. 路由與導航

### 6.1 路由地圖

| 路徑 | 元件 | 備註 |
|---|---|---|
| `/` | redirect → `/discovery` | |
| `/discovery` | `app/discovery/page.tsx` | Hero / Section / Footer，IntersectionObserver lazy |
| `/official` | `app/official/page.tsx` | 介紹頁 |
| `/settings` | `app/settings/page.tsx` | |
| `/error`、`/goToMobile`、`/not-found` | 系統頁 | `/goToMobile` 頁面保留，但桌機已不會自動導向 |
| `/[userCode]` | profile，layout 驗證 isUserRoute | 同時是 `/<userCode>/list/<id>` 的 layout 根 |
| `/user/edit` | profile 編輯（`app/user/edit/page.tsx`） | `/user` 本身沒有頁面，只放個人頁元件 |
| `/[userCode]/list/[id]` | server component（generateMetadata + 404 校驗）→ `client.tsx` | |
| `/[userCode]/list/[id]/edit` / `/reorder` / `/idea/[ideaID]` | list 子流程 | |
| `/idea/create`、`/idea/create/list`、`/idea/[ideaID]/edit` | Idea 建立/編輯 | |
| `/list/create` | List 建立 | |

`StaticRoutes`（[src/constants/routes.ts](src/constants/routes.ts)）是字串常數來源，新加路徑請更新它。

### 6.2 唯一導航入口：[useStrictNavigateNext](src/hooks/useStrictNavigateNext.ts)

- 所有 `router.push / replace / back` **必須**透過此 hook，原因：
  - 內建 `useTransition`，pending 期間自動 `setIsLoading(true)` 觸發 GlobalLoading。
  - `migrateUserRoute` 自動去掉 `@` 前綴（向舊 URL 兼容）。
  - 包含 `temporaryCreateList` 等需要把 form 暫存到 store 才導頁的 atomic 行為。
- **不要**在元件內直接 `useRouter()`；只有 `useStrictNavigateNext` 是合法的封裝點。

### 6.3 isUserRoute 系統路由黑名單

`lib/routeMigration.ts` 內 `systemRoutes` 列舉：`discovery / official / settings / user / list / idea / error / goToMobile`。新增系統頁時請同步維護，否則動態 `[userCode]` 會把它吃掉變 404。

---

## 7. 表單與驗證模式

- Schema 一律放 `src/types/common.ts`（`IdeaFormSchema` / `ListBaseSchema` / `ListFormSchema`），透過 `zodResolver` 套入 react-hook-form。
  - **`ListBaseSchema` 與 `ListFormSchema` 要分清楚**（2026-11-02）：
    - `ListBaseSchema` 給舊 `/lists` API 的 schema（`api/schemas/lists.ts`）與 `idea/create/list` 用，**不含 `lock`**。
    - `ListFormSchema = ListBaseSchema.extend({ lock, resetReadPermissions })` 只給 list Form 和草稿用。`lock` 的 `.default({ method: 'none' })` 和 `resetReadPermissions` 的 `.default(false)` 讓舊草稿仍可讀取。`resetReadPermissions` 只給編輯的 PATCH 用（false 保留已解鎖的讀者、true 重置）；建立的 `toCreatorListPostRequest` 不會送它。
    - 送舊 API 前要用 `ListBaseSchema.parse(data)` 去掉 `lock`。**不要**讓舊 API 的 schema 改回 extend `ListFormSchema`。
- 共用 helpers：
  - `formatInput`：合併多空白、移除換行。
  - `validateUserCode`、`resolveListFormError`、`resolveIdeaFormError`（lingui macro 內含 dynamic 字串）。
  - `useFormErrorHandler({ resolver })`：抓取第一個 error，依 resolver 決定要彈 `setErrorDrawerMessage` 還是 `toast`。
- **草稿機制**（List/Idea Form 一致）：
  1. 開頁先檢查 `getLocalStorage(LocalStorageKey.IDEA_DRAFT/LIST_DRAFT, schema)`，有 → `openDraftDrawer()` 詢問恢復或丟棄。
  2. 編輯時用 `useIdle({ timeout: 2000, watch: form.watch })`，閒置 2 秒就 `setLocalStorage(...)`。
  3. Submit 成功時清掉 draft（透過 `useTemporaryIdeaStore.clearIfMatchLocalStorage`）。
- **autosize textarea**：兩個版本共存 — `hooks/ui/useAutoResizeTextarea`（新，首選）與 `useAutosizeTextArea`（舊）。**【未來規劃】** 兩者需合併為單一 hook，舊版呼叫端遷移完畢後刪除 `useAutosizeTextArea`。在此之前新表單一律使用 `hooks/ui/useAutoResizeTextarea`。

---

## 8. UI 慣例

- **設計尺寸**：行動裝置優先；`w-mobile-max = 430px`、`h-desktop-container = calc(100vh - 102px)` 是 Tailwind extend。
- **色票**：[tailwind.config.js](tailwind.config.js) 內 `black-text-01 / black-icon-02 / yellow-bright-01 / green-bright-01 / gray-storm-01 / red-warning-01 …`。HSL var 系列 (`--background`、`--primary` 等) 走 shadcn / Radix 預設，仍存在但**目前不是設計主軸**，請優先使用具語意命名的色票。
- **字體**：`Inter`（latin）與 `Noto Sans` 透過 `next/font/google` 注入為 CSS variable，自訂 fontSize token：`h1 / h2 / t1 / t2 / t3`。
- **Button**（[src/components/ui/button.tsx](src/components/ui/button.tsx)）：使用 enum (`ButtonVariant / Size / Shape`)，請優先使用 enum 而非字串字面值，預設 `WHITE / MD / ROUNDED_FULL`。
- **Drawer 樣式**：底部 vaul drawer 包了一層 `DrawerComponent`（含 header / subHeader / content / startFooter / endFooter / close）。任何「下拉抽屜」UI 請走 `DrawerComponent` + `DrawerIds` 註冊，不要直接動 vaul。
- **FakePage**：模仿全頁 modal 的 dialog，目前四種 type：`editField`（編輯單一欄位，textarea 或圖片裁切）、`listSelector`（建立 idea 時挑 list）、`lockConfig`（設定名單上鎖方式，進行中）、`replyList`（問答上鎖的回覆列表，疊在 `lockConfig` 上，進行中）。頁面可以疊加：Provider 記錄已開啟的頁面清單，`closeFakePage(pageType)` 只關指定的那一頁（`pageType` 必填，2026-11-10）。被疊在下面的頁面，`DialogContent` 要加 `onInteractOutside={(e) => e.preventDefault()}`：觸控時 Radix 在 document `click` 才判斷「點到外面」，上層頁面已先關掉，下層會誤判而關閉。要新增「假頁」請在 `FakePageType` union 加入、更新 `FakePagePayloadMap`，並在 `FakePageProvider` 的 `emptyPayloads` 補上該頁的 `null`。開啟用 `openFakePage('xxx', payload)`（payload 型別依 pageType 檢查），讀取用 `getPayload('xxx')`（回傳 `FakePagePayloadMap['xxx'] | null`）。開啟時沒帶 payload 會清空該頁的 payload。編輯中的暫存 state 要放在 `DialogContent` 內層的子元件（例：`EditFieldFakePage` 的 `EditFieldContent`），關閉時會 unmount，下次打開才不會帶到舊內容。
- **SwitchWithIcon**（[src/components/SwitchWithIcon](src/components/SwitchWithIcon/index.tsx)）：以 cva 定義 `SwitchVariant`（`DARK` / `LIGHT`）與 `SwitchSize`（`SM` / `MD`），Root 與 Thumb 各一組 cva、共用同一組 variant；預設 `DARK / MD`。
- **Collapsible**（[src/components/ui/collapsible.tsx](src/components/ui/collapsible.tsx)）：`CollapsibleContent` 內建展開／收合高度動畫（`--radix-collapsible-content-height`）。**間距（padding / margin / gap）請放在 Content 內層 wrapper**，不要放在 Content 本身或父層 gap，否則收合結束時會多跳一下。
- **動畫 a11y 規約**：
  - 一律用 `motion-safe:` 前綴套動畫 / transition，**不要**用 `motion-reduce:animate-none` 去關。後者權重 (0,1,0) 蓋不過 `data-[state=...]:animate-*` (0,2,0)，reduced motion 會失效。
  - 動畫短（150～200ms）、位移小（≤ 8px），以淡入、縮放為主；focus ring（box-shadow）不做 transition，用 `transition-colors` 即可。
  - 元素被移除（如點了就消失的按鈕）時，要把焦點移到新出現的內容，避免焦點掉回 `<body>`。
  - 內容切換要重播進場動畫時，用 `key` 讓元素 remount（例：`VisibilityFields` 的說明文字）。
  - E2E 可用 `page.emulateMedia({ reducedMotion: 'reduce' })` 加 `getComputedStyle(el).animationName` 驗證（見 `e2e/specs/list-form-expand.spec.ts`）。

---

## 9. 國際化 (Lingui)

- 設定：[lingui.config.js](lingui.config.js)；catalog 在 `src/locales/{locale}/messages.{po,ts}`。
- 流程：`npm run extract` → 收集 → `npm run compile` 產生 ts；`npm run dev` / `build` 已包含這兩步。
- 使用方式：
  - JSX：`<Trans>...</Trans>`
  - 字串：`` t`...` ``、或 `msg`...`` + `i18n._(...)`（[src/constants/i18n.ts](src/constants/i18n.ts) 的 `EntityNameI18n` 範例）
  - 動態 key 對應：例如 Discovery section title 用 `CATEGORY_NAMES[lowerName]`，這些 key 都要事先在 `t\`...\`` 列出，extract 才會抓到。
- Language 切換：`Language` enum + `activateI18n(locale)` + `LocalStorageKey.SELECTED_LANGUAGE`；切換後 `WatchLocale` 透過 `key={locale}` 強制整棵子樹 remount。

---

## 10. 部署與安全

- **Netlify**：`netlify.toml` 設定 CSP / X-Frame / Referrer / Permissions Policy 等。CSP 允許的 connect-src 只有 `*.google.com` + Google API + 三個後端 host (`poklist-be-dev-...`、`relist-dev-...`、`dev-api.relist.cc`) — 新增第三方 API 時需修改這裡，否則 production 會被阻擋。
- **Dockerfile**：multi-stage（deps / builder / runner），`output: 'standalone'` 對應 `node server.js`。注意 `ENV NEXT_PUBLIC_*` 在 builder stage 寫死（含 prod baseURL、Google client ID、site URL）—若要做 staging build 需另建 image。
- **環境變數**（[.env.example](.env.example)）：
  - `NEXT_PUBLIC_API_BASE_URL`
  - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`
  - `NEXT_PUBLIC_SITE_URL`
  - `NEXT_PUBLIC_FEATURE_LIST_LOCK`：feature toggle，見下方。
  以 `NEXT_PUBLIC_` 開頭，皆暴露給瀏覽器；**不要**把任何 secret 放進 `NEXT_PUBLIC_*` 變數。
- **Feature toggle**（2026-11-02）：
  - 定義在 [`src/constants/features.ts`](src/constants/features.ts) 的 `FEATURES`（目前只有 `listLock`）。**只用環境變數**，在 build 時 inline，改值要重新 build。
  - 只有字串 `'true'` 算開啟；未設定或其他值一律關閉。
  - 各環境的設定（2026-12-15）：
    - Netlify：在 `netlify.toml` 的 `[build.environment]` 設定，值會蓋過 Netlify 後台的同名變數。Netlify 的 production branch 是 `dev`，CSP 也只允許 dev BE，所以 Netlify 的所有 deploy 都接 dev BE。
    - Dockerfile（prod，`api.relist.cc`）：builder stage 的 `ENV NEXT_PUBLIC_FEATURE_LIST_LOCK=true`。2026-12-15 加上時，prod BE 還沒有 `/creator/*` 和 `/lists/:id/unlock`，要等 prod BE 部署新 API 後再 build prod image。
    - 要關閉時，把該環境的值改成 `false` 後重新 build。
  - 讀取時必須寫成 `process.env.NEXT_PUBLIC_XXX` 的完整字面，Next 才會 inline；不要用動態 key。
  - 新增開關：在 `.env.example` 加 `NEXT_PUBLIC_FEATURE_*`，再登記到 `FEATURES`；e2e 要在 `playwright.config.ts` 的 `FEATURES_ON` / `FEATURES_OFF` 加上對應值。
  - `listLock`：開啟時建立／編輯名單走新的 `/creator/lists` API，關閉時走舊的 `/lists`（建立名單 2026-11-03、編輯名單 2026-11-30 接上）。上鎖 UI 不受影響，一律顯示。

### 安全重點（必讀）

- **`accessToken` 儲存位置**：目前存於 Zustand persist（`auth-storage` → `localStorage`）。LocalStorage 可被同源 JS 讀取，因此任何 XSS 漏洞都會導致 token 外洩。務必確保：
  - 不引入會執行任意字串為 HTML/script 的 API（`dangerouslySetInnerHTML`、`eval`、`new Function` 等）。
  - 所有第三方 script/SDK 僅從白名單 host 載入（已由 CSP `script-src` 管控）。
- **CSP 維護**：每次新增外部資源（CDN、Font、API、圖片 domain）都必須同步更新 `netlify.toml` 對應指令，並驗證 staging 上的 CSP header — `Report-Only` 模式可先觀察再上線。
- **`localStorage.getItem` 使用限制**（見 § 15 規約）：除了 `src/lib/storage.ts` 的 `STORAGE_VERSION` 版本比對外，其他任何地方**不得**直接呼叫 `localStorage.getItem/setItem/removeItem`；必須使用 `getLocalStorage / setLocalStorage / removeLocalStorage`（`src/lib/utils.ts`），並搭配 zod schema 驗證，防止讀到格式不正確的資料導致 runtime crash 或資料污染。
- **`images.remotePatterns`**：`next.config.mjs` 目前只允許 `https://image.relist.cc/**`；新增圖片來源時同步更新此白名單，否則 Next.js Image 最佳化會直接拋錯。
- **圖片上傳流程（現況 vs 未來）**：
  - 現況：前端將圖片轉為 base64 dataURL，與其他表單資料一起送出。
  - **【未來規劃】** 改為先將圖片上傳給 BE → BE 回傳圖片 URL / 資源 ID → 再把回傳結果連同其他表單資料一起送出。此流程可降低主請求 payload 大小、讓圖片 CDN 處理在後端統一進行，設計新圖片相關表單時請預留此介面。
- **401 自動登出**：axios 攔截器已統一處理，不要在其他地方重複實作跳轉邏輯，避免與攔截器競爭造成雙重 redirect。

---

## 11. 工程實踐 / Style

- **ESLint**：**【2026-10-28 統一】** 唯一設定為 **`eslint.config.mjs`**（flat config；`.eslintrc.json` 已刪除）。`npm run lint` = `eslint src tests`，CI 跑 `npm run lint -- --max-warnings=26`。
  - **warning 門檻只可調低、不可調高**：門檻是開 CI 時既有的 warning 數（2026-08-13 為 27 條 `react-hooks/exhaustive-deps`），用來擋新增的 warning。修掉 warning 時，同一個 PR 把 `.github/workflows/ci.yml` 的 `--max-warnings` 和這一行一起降到目前的數量；不要為了讓 CI 通過而調高門檻，新程式產生的 warning 要修掉。2026-12-03 `FollowButton` 取代 `UserConnectionRow` 的 effect 後降為 26。
  - 數目前的 warning：`npx eslint src tests -f json`，或看 `npm run lint` 最後一行的 `N warnings`。
  - 內容：`next/core-web-vitals` + `next/typescript`（經 FlatCompat）+ `@eslint/js` recommended + `typescript-eslint` recommendedTypeChecked + react / react-hooks recommended，另加 `no-console: ['error', { allow: ['warn', 'error'] }]`，以及 `no-restricted-imports`（禁止 `./`、`../` 開頭的 import，強制 `@/` 絕對路徑；`src/api/{contracts,schemas}/index.ts` 的 `export * from './x'` barrel 例外）。
  - 範圍限定 `src`：`parserOptions.project` 只指向 `tsconfig.app.json`（include `src`），對 `e2e/` 或根目錄設定檔跑會出現 parsing error，**不要**改成 `eslint .`。
  - `next.config.mjs` 的 `eslint.ignoreDuringBuilds: true` 表示 build 不跑 lint — 仍需 `npm run lint`。
  - ⚠️ 已知問題：設定中 `prettier: eslintPluginPrettierRecommended` 把「config 物件」當成 plugin 註冊，因此 `prettier/prettier` 規則**實際上沒有啟用**，格式只靠 `npm run format` / 編輯器。要啟用需改成把 `eslintPluginPrettierRecommended` 放進 config 陣列，並先確認現有程式碼格式。
- **TypeScript**：`strict`、`allowImportingTsExtensions`、`noUnusedLocals/Parameters`、別名 `@/* → ./src/*`。
  - ⚠️ **型別檢查一律用 `npm run tsc`**（= `tsc --noEmit -p tsconfig.app.json`，CI 相同）。**不要**直接跑 `npx tsc --noEmit` 或 `-p .`：根目錄 `tsconfig.json` 只有 `files: []` + `references`，結果只會出現數百個 TS6305，**完全沒有檢查型別**，容易誤以為「沒有錯誤」。
  - `tsconfig.app.json` 的 include 不含 `e2e/`，所以直接對 `e2e/**/*.ts` 跑 `npx eslint` 會出現 `parserOptions.project` parsing error。這是既有設定，不是程式錯誤；`npm run lint`（`eslint src tests`）不掃 `e2e/`。
- **Prettier**：semi + singleQuote + trailingComma es5 + tailwindcss plugin。
- **Commit 風格**（git log 觀察）：`feat:`、`fix:`、`chore:`、`style:` 前綴 + 中英文混合；feature PR 多由 `feature/*` 分支合進 `dev`。`main / uat / dev` 三軌存在。
- **自動化測試**：**【✅ 2026-08-18 更新】** 已有 Playwright E2E + Vitest 單元測試套件，詳見 §13「測試」項；`package.json` 含 `test:e2e` / `test:unit` 等 script。改動除 type check (`npm run tsc`) 外，應同步跑 `npm run test:unit` 與相關 E2E spec。單元測試放 `tests/unit/`，路徑鏡像 `src/`，一個測試檔對應一個原始檔（方便日後做變異測試）。
- **函式式工具**：`lib/functional.ts` 提供 `pipe / compose / throttle / debounce / memoize` 等，已用於 ImageCropper zoom 節流、`useAuthPipe`。`docs/functional-programming.md` 內列出建議寫法 — **新增複雜行為時優先組合既有工具，不要再寫一個版本**。

---

## 12. 你（接手者 / AI）最常需要的判斷

> 下面是預設給未來工程師 / AI 模型用來定位「新工作該寫在哪」的速查表。

| 任務 | 該動的檔案 | 注意事項 |
|---|---|---|
| 新增頁面 | `src/app/<route>/page.tsx`、必要時 `client.tsx` 拆 RSC/CSR | 別忘 `StaticRoutes`、`useStrictNavigateNext` 加導航方法、`systemRoutes` 避免被 `[userCode]` 吃掉 |
| 新 API endpoint | `src/api/schemas/<name>.ts` → `src/api/contracts/<name>.ts` → `src/api/query/<name>.ts` → `src/hooks/api/<name>/{keys.ts,useXxx.ts}` | 唯一合法路徑（舊 `hooks/queries`/`hooks/mutations` 是待刪死碼，**不要**模仿）；mutation 形狀照 §4.5 模板 |
| mutation onSuccess 更新快取 | `hooks/api/utils.ts` 的 `updateEntryCaches` / `updateInfiniteCaches` | updater 收 body / pages，immutable spread；不要手寫 `setQueryData` 樣板 |
| 新增 mutation 帶樂觀更新 | 參考 `useLikeAction` / `useFollowAction` + `optimisticUpdateHandler` | 共享 `debounceMap`（key 含 target）、`shouldAllow` 注入 auth、confirmed 比對防重複送（§4.4） |
| 特定 API 的特定狀態碼不彈 toast | `src/api/whitelist.ts` 的 `STATUS_WHITELIST` 加 `{ method, pattern, status }` | 401 不可白名單（攔截器獨立優先處理） |
| 新 Drawer | 在 `constants/Drawer/index.ts` 加 `DrawerIds`、在頁面或 `ClientProviders` 使用 `<DrawerComponent drawerId=...>`，透過 `useDrawer(id)` 控制 | 全域 drawer（跨頁需保留）放 `ClientProviders` |
| 全螢幕「Fake Page」 | `FakePageType` 加 union、`FakePagePayloadMap` 加對應 payload、`openFakePage('xxx', payload)` | 別在頁面用 `useState` 自己刻；讀取用 `getPayload('xxx')`，關閉用 `closeFakePage('xxx')`（只關這一頁）；`FakePageProvider` 的 `emptyPayloads` 要補新頁 |
| 串接名單上鎖 API | 先讀 `docs/api/2026-11-21-integration-list.md`、`2026-11-21-flows.md`（契約），再看 `docs/api/2026-10-17-list-lock-mock.md` 的前端備註；照「新 API endpoint」流程新增 `/creator/*` | 沒有 `Idempotency-Key`、`editToken`（2026-11-24 BE 移除）；timeout／500 先回讀再決定重送，不自動重試；request 不送 `null` 或未定義欄位；上鎖方式用 `ListLockMethod`（字串），**不要**擴充 `ListType`（BE `type` 只有 1／2） |
| 新 Form | 用 `react-hook-form` + zod schema（放 `types/common.ts`）+ `useFormErrorHandler` | Draft 用 `useIdle({ watch })` + LocalStorage |
| 切換 / 新增語言 | `Language` enum、`lingui.config.js` `locales`、`src/locales/<locale>/messages.po` | `WatchLocale` 已處理 key reset |
| 改變 LocalStorage 結構 | 更新 `STORAGE_VERSION`（= package.json 版本）+ 必要時在 `checkAndMigrateStorage` 加遷移程式 | 版本不符會直接 `localStorage.clear()` |
| 與後端跨網域 | 同時修改 `netlify.toml` CSP（`connect-src`）、`next.config.mjs` `images.remotePatterns`、`abort whitelist`（若不希望被取消） | 三處都漏會在 prod 失敗或顯示破圖 |
| 新增 Auth 受保護的動作 | 包 `useAuthWrapper({...}).withAuth(fn)` 或 `useAuthProtect().protect(fn)` | 未登入會自動 `setIsLoginDrawerOpen(true)` |
| 寫共用 util | 純函式 → `src/lib/`；含 hook 邏輯 → `src/hooks/`；含 React tree state → `src/components/<Name>/` Provider | 元件規約見 `components/README.md` |
| Mock 圖片 / 上傳 | `ImageUploader` + `ImageCropper`（react-easy-crop，throttle 30ms） | 影像最小 150×150；輸出為 base64 dataURL。**【未來】** 改為先上傳圖片給 BE 取得 URL，再把 URL 連同其他資料一起送出（見 §10 安全重點） |

---

## 13. 已知債務 / 進行中的遷移

從 commits 與 TODO 註解觀察到的尚未完成項目：

- **legacy API hooks 死碼清除**：**【✅ 已完成 — 2026-07-31 驗證】** `src/hooks/mutations/` 8 支 legacy mutation、`mutations/useFollowAction.ts`、`mutations/useLikeAction.ts`、`hooks/queries/infinite/useInfiniteLists.ts` 皆已刪除；`src/constants/queryKeys.ts` 亦已移除。現存結構：`hooks/mutations/` 只剩 `followUnfollow/` + `optimistic/`，`hooks/queries/` 只剩 `publish/`。
  - **殘留**：**【✅ 已刪除 — 2026-10-28】** `src/constants/apiPath.ts`（零引用孤兒檔），同批刪除零引用的 `components/ui/form.tsx`、`components/ui/switch.tsx`（switch 已由 `SwitchWithIcon` 取代）與空資料夾 `components/NavigationEvents/`。
- **like/unlike 接線**：**【✅ 已完成】** `list/[id]/client.tsx` 已切至 `mutations/optimistic/likeUnlike/useLikeAction`，舊檔已刪。
- **`followUnfollow/schema.ts` 的 `||` 死碼 bug**：**【✅ 已修】** 該檔已無 `||` 用法。
- **axios request error handler 非法 hook 呼叫**：**【✅ 已修】** 改為 `window.location.href = '/'`。
- **useFollowAction 剩餘債**：
  - count 語義債：`followingCount` 更新對象在 HeroSection 場景（follow 頁面主人）語義上應為主人的 `followerCount`；`schema.ts` 已預留 `listOwner` optional 欄位但 `useFollowAction` 尚未消費（仍用 `currentUserID/currentUserCode`）— 半套，接完或先移除欄位。
  - rollback 在 unmount 後不保證執行：rollback 掛 hook-level onError，RQ v5 observer 隨元件 unmount 銷毀後可能不觸發；debounce 5 秒內離頁即可能命中。完整修法為 QueryClient `MutationCache` 全域 callback。
- **SignupDrawer dead prop**：`React.FC`（無 props 泛型）卻 destructure `{ isCloseable = false }`，`<SignupDrawer />` 從不傳值 — 現由 open-time `DrawerOpenOptions` 控制（§4.6），此 prop 僅剩 fallback 作用，宜改為 `React.FC<SignupDrawerProps>` 或移除 prop 收斂到單一控制點。
- **route migration**：目前路由以 bare `<userCode>`（無 `@`）為主，`migrateUserRoute` 做向後兼容。**【未來規劃】** 將回歸使用 `@<userCode>` 前綴（例如 `/@john/list/1`），屆時需更新 `useStrictNavigateNext`、`migrateUserRoute`、`StaticRoutes`、`systemRoutes`，以及後端所有相關連結。
- **legacy components**：未對齊 `components/README.md` 規範者被視為 legacy（README 已標註「由 Sail 處理但尚未重組」）。具體清單如下：
  - `src/app/user/_components/FollowRelationsDrawer.tsx`：扁平 .tsx 檔，應改為 `FollowRelationsDrawer/index.tsx`
  - `src/app/user/_components/UserConnectionRow.tsx`：同上，應改為 `UserConnectionRow/index.tsx`
  - `src/app/settings/_components/ButtonRadioGroup.tsx`：同上，應改為 `ButtonRadioGroup/index.tsx`
  - `src/app/settings/_components/index.tsx`、`src/app/goToMobile/_components/index.tsx`：`_components/` 根目錄直接放 index.tsx，應改為具名的 `<Name>/index.tsx`
  - `src/app/_layout/_components/{Background, BottomNav, PromptText}.tsx`：扁平 .tsx，應改為各自的 `<Name>/index.tsx`
  - `src/app/_shared/_components/List/Header/` 與 `src/app/[userCode]/list/_components/Header/`：兩個功能類似的 Header 元件，應合併
  - `src/components/Drawer/LoginDrawer.tsx`、`CreateListOrIdeaDrawer.tsx`、`HeaderDrawer.tsx`：全域 Drawer 的子元件以扁平 .tsx 命名，可考慮改為各自的 `<Name>/index.tsx` 子資料夾（低優先）
  - `src/components/Drawer/`、`src/components/FakePage/`、`src/components/Language/`：Provider 性質元件，README 已標註未來應遷移至 `src/providers/` 或 `src/contexts/`
- **Provider 位置**（2026-10-28 盤點 #9）：`Drawer / FakePage / Language` 目前在 `components/`，README 註記未來會搬到 `providers/` 或 `contexts/`。優先度低。
- **ESLint 雙設定（2026-10-28 盤點 #1）**：**【✅ 已統一 — 2026-10-28】** 原本 `next lint`（CI）讀 `.eslintrc.json`（71 條規則），直接跑 `eslint` / 編輯器讀 `eslint.config.mjs`（139 條），`no-console`、`no-floating-promises`、`no-misused-promises`、`no-unsafe-*` 等 69 條規則 CI 從未檢查。已改為只用 `eslint.config.mjs`、`lint` script 改 `eslint src`、刪除 `.eslintrc.json`；切換前後皆為 0 error / 27 warning。同時移除 Vite 遺留、未啟用任何規則的 `eslint-plugin-react-refresh`。剩餘：`prettier/prettier` 未生效（見 §11）。
- **圖片放置規則（2026-10-28 盤點 #7）**：圖片分散在 `src/assets/images`（58 檔，import 使用）與 `public/images`（URL 使用）；`mascot` 兩邊各 5 檔且 `mascot-error.svg` 同名重複。建議規則：需 import（bundler 處理、帶 hash）→ `src/assets`；以 URL 字串引用（OG 圖、favicon、`next/image` 的 src 字串、manifest）→ `public`。整理時逐一確認引用方式再搬，避免破圖。
- **元件結構整理（2026-10-28 盤點 #8）**：
  - 重複元件：`[userCode]/list/_components/{Header, DeleteButton}` 與 `_shared/_components/List/{Header, DeleteButton}`（見上方 legacy components）。
  - 扁平 .tsx：見上方 legacy components 清單（共 8 處）。
  - **巢狀 `_components` 過深**：原本 `list/_components/Form/_components/VisibilityFields/_components/LockConfigFakePage/_components/PasswordConfigSection` 位於 app 下第 9 層。底線前綴只在**路由資料夾層**有意義（讓 Next 不把它當路由）；`_components/` 底下整棵子樹本來就不會被當成路由，元件資料夾內再建 `_components/` 純屬慣例、沒有技術作用。建議規則：**`_components/` 只放在路由層**；元件自己的子元件直接以 PascalCase 資料夾放在該元件資料夾內（如 `Form/VisibilityFields/`、`ListCard/IdeaList/`），元件私有 hook 直接放在元件資料夾。**【✅ 已完成 — 2026-10-29】** 所有巢狀 `_components` 已攤平：`list/_components/Form/{AutoResizeFields, CancelConfirmDrawer, CategoryDrawer, CategoryDropdown, CoverImageFields, DraftDrawer, ResetTitleWarnDrawer, VisibilityFields/{LockTypeDrawer, LockConfigFakePage/{EditLockTypeDrawer, PasswordConfigSection, QuestionConfigSection}}}`（`ResetTitleWarnDrawer`、`EditLockTypeDrawer` 為 2026-10-30 新增）、`[userCode]/list/[id]/_components/ListCard/{AddIdeaRow, IdeaList, ListCardDescription, ListCardHeader, useListCard.tsx}`。規則已寫入 §3 Component Folder Rules 第 5 條。同日把剩餘的相對路徑 import 改成 `@/`，並加上 ESLint `no-restricted-imports`（§11）。完整 e2e 72 passed。
  - `src/components/README.md` 的範例仍是 Pages Router 時期的 `src/pages/Home/Components/...`，整理時一併更新。
- **Pages Router 殘骸**：README 仍提到 Pages Router 遷移；目前 `src/` 已純 App Router，可清理舊文檔。
- **`useScrollPosition` 與 sessionStorage 滾動還原**：`useScrollPosition` hook（`src/hooks/useScrollPosition.ts`）已提供完整的 save / restore / clear 機制，以 `keyPrefix_pathname` 作為 key。**現況問題**：`src/components/Header/index.tsx` 與 `BackToUserHeader.tsx` 直接呼叫 `sessionStorage.removeItem('scroll_pos_/discovery')`（硬編字串），而非透過 hook 的 `clearScrollPosition`，導致若 keyPrefix 日後變更將造成遺留 key。**架構不需大改**，僅需把 Header 元件改用 hook 回傳的 `clearScrollPosition`，或將 key 建構邏輯匯出為共用 util，即可解決。Discovery ListSection 的 `SESSION_VISITED_KEY`（是否曾訪問的 flag）是獨立用途，不在此問題範圍內。
- **HTTP 狀態碼提示文案**：**【✅ 已實作 — commit `3d3db3e`】** 狀態碼相關的「是否彈 toast / 彈什麼文案」已收斂到 axios response 攔截器：per-(API + 狀態碼) 靜默白名單（中央 registry + regex matcher）+ 狀態碼文案表 + fallback 三段決策；401 獨立優先處理不可被白名單繞過；2xx 一律不彈 toast。
- **ts-rest mutation 接線**：**【✅ 已完成】** 所有消費端已切到 `hooks/api/*` 新 hook（含 follow/unfollow：`usePostFollowUser` / `usePostUnfollowUser`，由 `useFollowAction` 編排）。剩餘工作即上方「legacy API hooks 死碼待刪」。
- **✅ 點擊型社交動作 race condition**（Like / Follow）— **已於 commit `4bc46a9` 解決**：
  - **原問題**：debounce 期間連點 Like→Unlike（或 Follow→Unfollow），會以「toggle 前的 optimistic 值」決定送哪個 API，導致對未曾 Like / Follow 的目標送出 Unlike / Unfollow → 後端回錯。
  - **修法**：`useLikeStore` / `useFollowingStore` 新增 `confirmedIsLiked` / `confirmedIsFollowing` 狀態，每次 mutation `onSuccess` 寫入；`useLikeAction` / `useFollowAction` 的 debounce flush 前比對 `optimisticValue === confirmedValue`，相同則跳過 API；不同才依 `optimisticValue` 選擇 `(un)follow` / `(un)like` mutation 發送。
  - **保留紀錄供未來類似 optimistic + debounce 場景參考**。
- **`prop-types`**：依然在 dependencies，但 TS 接管後僅留作 transitive — 可考慮移除。
- **Storybook**：尚未引入，元件文件靠 README + 程式碼。
- **測試**：**【✅ 已建立 — 2026-08-18；2026-10-22 更新數量】** Playwright E2E（`e2e/`，mobile-chrome + mobile-safari + smoke 三 project；12 個 spec 檔、47 條確定性測試 × 雙引擎 = 94 條，加上 `flags-off` 1 條，共 95 條（2026-11-13））+ 5 條煙霧 spec + Vitest 單元測試（`tests/unit/**/*.test.ts`，19 檔 96 個測試（2026-11-13））。2026-10 新增 `list-form-expand`（含 reduced-motion 驗證）/ `list-visibility` 兩個 spec。2026-10-27：開啟上鎖改為會打開 `LockTypeDrawer` 後，`list-visibility` 的 V3 / V4 已依新流程改寫（V3 驗證關閉 drawer 時上鎖自動關回去；V4 驗證選了上鎖方式並按「完成」後再選隱藏會關閉上鎖）。2026-10-29 新增 V6：在 `LockConfigFakePage` 取消（Esc /「取消」）時上鎖維持「關」；按「完成」才變開。2026-11-02（階段 3）：V1 / V3 改為「設定過程中開關仍為關」；新增 V7（題目 1～60 code point 才能儲存、字數顯示）、V8（儲存後草稿的 `lock` 為去空白後的題目）、V9 / V10（還原草稿會還原 `lock` / `type`）。testid：drawer 卡片 `lock-type-password` / `lock-type-question`，設定頁完成鈕 `lock-config-done`，題目 `lock-question-input` / `lock-question-count`。2026-10-30 新增的 `ResetTitleWarnDrawer`（testid `title-reset` / `title-keep`）**尚無 e2e 覆蓋**。2026-11-06：`list-edit` 新增編輯模式的上鎖選項（testid `lock-change-method`、`reset-unlock-confirm`）；mock 的名單 100 上過鎖，101 沒有。2026-11-13：V4 改為經確認 drawer（testid `switch-to-private-confirm`）才切成隱藏；新增 V12（按 `switch-to-private-cancel` 時維持公開與上鎖）。2026-11-02：`list-create` / `list-edit` 加上 request body 斷言，確認送舊 `/lists` API 時沒有 `lock`（mock server 不檢查多餘欄位，所以要在 spec 內斷言）。**Feature toggle 關閉版本（2026-11-02）**：環境變數在 build 時寫死，所以 e2e 另外 build 一份 toggle 全部關閉的版本（`NEXT_DIST_DIR=.next-flags-off`，port 8081），由 `flags-off` project 跑 `e2e/flags-off/`（F1：toggle 關閉時，建立名單送舊 `/lists` 且沒有 `lock`，上鎖 UI 照常顯示）。主 build 的 `list-create` 則斷言送 `/creator/lists`，兩者合起來驗證兩份 build 的 toggle 值不同。主 build（port 8080）開啟全部 toggle。webServer 依序啟動，所以兩份 build 不會同時寫 Lingui 檔；完整 e2e 因此多一次 build。本機跑 e2e 前要確認 8080 **和 8081** 都沒有其他服務。`next build` 會自動把 `.next-flags-off/types/**/*.ts` 加進 `tsconfig.json` 的 `include`，這行已經 commit，不要刪掉，否則每次跑 e2e 都會再出現 diff。CI（`.github/workflows/ci.yml`）的 `verify` job 跑 tsc / lint / unit / build，另有 `e2e` job 跑確定性層（PR 與 push to dev 皆觸發）。
  - **E2E 架構**：本地 mock API server（`e2e/mock-server/`）依 `Authorization` header 分歧回應，因為 **Server Component 的 SSR fetch 走 Node 端，Playwright 的 `page.route()` 攔不到**——這是重現 §13.1 hydration 汙染的唯一方法。
  - **繞過 Google OAuth**：storageState 直接注入 `auth-storage` / `user-storage`（見 `e2e/fixtures/auth.ts`），**絕不自動化 Google 登入 UI**。
  - ⚠️ **本機跑 E2E 前先關掉 `npm run dev`**：`playwright.config.ts` 的三個 webServer 都是 `reuseExistingServer: false`（本機與 CI 相同），不沿用已啟動的服務。4000 / 8080 / 8081 上的服務有回應時，Playwright 會以「`<url>` is already used」停止，不執行任何測試；關掉占用該 port 的程式後重跑。webServer 依序檢查，所以 8081 被占用要等 8080 那份 build 完成後才會報錯。Playwright 以 HTTP 狀態碼 200～403 判定「已被使用」，占用者回其他狀態（例如 500）時不會出現這則訊息。
  - **煙霧層現況**：5 條打真 dev BE 的契約回歸測試，靠 `E2E_ACCESS_TOKEN`（另需 `E2E_SMOKE_BASE_URL` / `E2E_SMOKE_USER_CODE` / `E2E_SMOKE_LIST_ID` / `NEXT_PUBLIC_API_BASE_URL` 等 CI secret）啟用；secret 缺席時自動 skip 而非 red。**目前尚未配置真後端憑證，煙霧層恆為 skip，尚未針對真實後端執行過**。
  - **可測性改動**：`src/lib/seo/fetchers.ts` 的 revalidate 改為 `SEO_FETCH_REVALIDATE` 環境變數驅動（預設仍 300，prod 行為不變）。
  - **選擇器契約**：`data-testid`（`like-button` / `follow-button` / `idea-row` / `list-row` / `hero` / `list-preview` / `links-block` / `not-found` 等）+ `data-liked` / `data-following` / `data-idea-id` / `data-list-id`。**新增 UI 時請一併補**，否則 E2E 無法斷言。
  - **已知缺口**：ideas 樂觀更新的雙軌快取同步（optimistic dual-cache sync）只在單元層覆蓋，未被 E2E 涵蓋（`IdeaDrawerContent` 的刪除入口沒有 `data-testid`，只有 `<Trans>` 文案與 Radix ARIA role）；reorder 頁、ListSelector 流程、profile 無限捲動、settings、official、idea-create、list-create 等頁面尚無自動化測試。
- **ts-rest mutation 遷移收尾紀錄**（細項狀態）：
  - **POST/PUT/DELETE contract**：✅ 全數完成，含 reorder（`usePostIdeasReorder`，快取策略 = `invalidateQueries`，理由見 §4.5「無限捲與順序變更不相容」）與 follow/unfollow（query param 形式 `POST /follow?userID=`）。
  - **快取更新 helper 抽離**：✅ 完成 — `hooks/api/utils.ts` 的 `updateEntryCaches` / `updateInfiniteCaches`（§4.5）。後續強化選項：泛型補 `TStatus extends keyof T['responses'] = 200`，防未來 contract 增加錯誤 response 定義時 updater 參數變 union。
  - **ts-rest mutation `onError` 型別對齊**：✅ 完成 — 全部統一 `ErrorResponse<typeof contract>`；且 `axiosFetcher` 的 try/catch 錯誤轉換讓此型別 runtime 真實（§4.5）。
  - **`updatedAt` 由後端值取代**：`usePostNewIdea` / `usePutIdea` 仍以 `toBackendTimestamp(new Date())` 前端手拼塞快取，格式脆弱。應改用 response 回傳的 `updatedAt`，或於 schema 標註此欄非必須。
  - **GET `/{userCode}/lists` response 缺 `totalElements`**：**【✅ 已解除 — 2026-07-30】** 後端已補 `totalElements`。前端 `useGetInfiniteListsUnderUser.ts`（原 `useGetUserInfiniteLists.ts` 改名）+ ListSection sentinel `IntersectionObserver` 捲動已上線，`usePostNewList` / `useDeleteList` 的 `invalidateQueries` 也已啟用。
  - **POST `/lists` response 缺 `coverImage`**：`listsSchema.postResponse` 由 `ListBaseSchema.omit({ coverImage }).extend({ id })` 定義，但 `getUserLists` 的 content item（`listPreviewSchema`）含 `coverImage`。導致 `usePostNewList` prepend 進 `userLists` 快取時缺封面圖。需後端於 POST 回應補 `coverImage`，或前端 prepend 時補 fallback，待定案。
- **名單上鎖 API 串接（2026-10 進行中）**：BE 已提供 8 支 Mock API（`/creator/lists*`、`/lists/:id/unlock`），文件與前端備註見 [`docs/api/2026-10-17-list-lock-mock.md`](docs/api/2026-10-17-list-lock-mock.md)。現況：
  - **已確定**：上鎖與隱藏互斥（`VisibilityFields` 已實作：開上鎖 → 改公開；選隱藏 → 關上鎖）。enum 已拆開：`ListType` 維持 `PUBLIC=1 / PRIVATE=2`，上鎖方式用字串 enum `ListLockMethod`（`none` / `password` / `question`）。
  - **建立名單的上鎖流程（2026-11-02 完成，階段 3）**：
    - 開關只反映 form 的 `lock`（`VisibilityFields` 用 `useController({ name: 'lock' })`），`isLocked = lock.method !== none`。
    - 打開開關：只把 `type` 改成公開並開 `LockTypeDrawer`，**不改 `lock`**，所以選方式和設定的過程中開關仍顯示「關」。
    - `LockTypeDrawer`（選密碼／問答，經 `openFakePage('lockConfig', { lockMethod })` 帶入）→ `LockConfigFakePage`（設定內容）。
    - 設定頁的題目是暫存 state（`draftQuestion`，null 表示沿用 form 目前的題目）。「完成／儲存設定」用 `ListLockSchema.safeParse` 驗證，通過才 `onDone(lock)` 寫入 form；不通過時按鈕 disabled。取消（Esc /「取消」）只丟掉暫存，`lock` 不變。原本的 `onCancel` 已移除。
    - 關掉開關或選隱藏：已上鎖時先開確認 drawer（關開關 `TurnOffLockDrawer`、選隱藏 `SwitchToPrivateDrawer`），確認後 `lock` 才改成 none（上鎖與隱藏互斥）；取消則都不變。
    - `QuestionConfigSection`：受控輸入框（testid `lock-question-input`），字數 `n/60`（`lock-question-count`，去首尾空白後以 code point 計算）。建立時回覆數顯示 0；「回覆列表」開 `replyList`（testid `lock-reply-list`）；編輯時暫用示意值，等階段 5 接 API。
    - 還原草稿時一併還原 `type` 與 `lock`（`useListDraft`）。
    - 送出時 `ListBaseSchema.parse` 會去掉 `lock`，所以舊 API 不會收到。
    - 已知缺口（等設計稿）：建立名單時，設定完成後沒有入口回到設定頁修改題目，只能關掉再打開開關。
    - Feature toggle `FEATURES.listLock`（§10）：用來切換新舊 API，開發與測試上鎖功能。
  - **建立名單已接新 API（2026-11-03，階段 4）**：
    - `POST /creator/lists`：schema 在 `src/api/schemas/creatorLists.ts`。request 是 strict，避免送出非預期欄位（BE 2026-11-21 起把 null 視為省略、忽略未知欄位）。contract 在 `src/api/contracts/creatorLists.ts`，query client 在 `src/api/query/creatorLists.ts`。
      - response（2026-12-15 依 BE 文件更新）：POST 與 PATCH 形狀相同，密碼上鎖時回 `password`（id／status／明碼密碼／capacity，和 GET 編輯設定的 `password` 同一個 `creatorPasswordSchema`），其他方法為 `null`。schema 用 `nullish`，相容沒有這個欄位的舊版 BE。回應含明碼密碼，不要寫進 log。e2e mock 的建立與更新也會回 `password`。
      - 建立成功的 drawer（2026-12-11）：`ListCreatedDrawer` 在名單頁（`[userCode]/list/[id]/_components/`），只在密碼／問答上鎖時顯示一次。建立頁把 `{ listID, method, password }` 寫進 `useCommonStore.createdLockedList`，再導到名單頁；drawer 確認是擁有者且 `listID` 相符後取用，並立刻從 store 清掉。密碼不持久化，也不放網址或 localStorage，所以重新整理後不再顯示，之後到編輯頁查。
      - 編輯名單由未上鎖改成上鎖時也顯示同一個 drawer（2026-12-15，`isEdited` 時標題為「名單更新成功」）。密碼取自 PATCH 回應的 `password`。換上鎖方式（密碼 ↔ 問答）不顯示。
    - 個人頁名單列表的上鎖標示（2026-12-15）：`GET /:userCode/lists` 每筆有 `lock.method`（schema 為 optional，相容舊版 BE），不是 none 就在標題前顯示 `IconLock`（testid `list-lock-icon`）；隱藏名單只顯示眼睛圖示。建立／更新後由 `applyCreatedListToCaches`／`applyUpdatedListToCaches` 帶入 `lock`，舊 PUT 沒有 `lock` 時沿用快取。
    - `toCreatorListPostRequest`（`hooks/api/lists/`）：把表單值轉成 request。title 去掉首尾空白；`coverImage: null`、`categoryID: 0`、`lock` 為 none 時都不送。
    - `usePostCreatorList`：原本帶 `Idempotency-Key`，2026-11-24 BE 移除後一併刪除（`src/lib/idempotency.ts` 已刪）。
    - 建立後的快取更新抽成 `applyCreatedListToCaches`，新舊 hook 共用。
    - Form 的 `completedCallback` 傳完整表單值（含 `lock`），由呼叫端決定送哪個 API：
      - 建立頁：`FEATURES.listLock` 開啟走新 API，關閉用 `ListBaseSchema.parse` 去掉 `lock` 後走舊 API。
      - 編輯頁：`FEATURES.listLock` 開啟走 `PATCH /creator/lists/:id`（`toCreatorListPatchRequest`，2026-11-30），關閉用 `ListBaseSchema.parse` 去掉 `lock` 後走舊 PUT。
    - BE mock 的 `content.id` 固定回 fixture ID，舊的 `GET /lists/:id` 找不到它，所以接 dev BE 建立後導向名單頁會是 not-found；e2e 的 mock server 會真的存名單，所以不受影響。
  - **編輯模式（2026-10-30 開始，骨架）**：`ListForm` → `VisibilityFields` → `LockConfigFakePage` 往下傳 `isEdit`。名單上過鎖時（`hasLockHistory` prop，編輯頁 → `ListForm` → `VisibilityFields` → `LockConfigFakePage`），設定頁才顯示「更換上鎖方式」（開 `EditLockTypeDrawer`，`DrawerIds.RESET_UNLOCK_DRAWER_ID`）與「解除上鎖」（開 `TurnOffLockDrawer`，確認後關掉設定頁並把 `lock` 改成 none）。
    - `EditLockTypeDrawer`：選擇放在子元件 `ResetUnlockContent` 的 state。drawer 關閉時內容 unmount，所以每次打開都是「保留」；按「確認設定」才由 `onConfirmReset` 寫入 form 的 `resetReadPermissions`。
    - 上過鎖的判斷：`hasLockHistory(settings)`，`method` 不是 none，或 `password` / `question` 不是 null。編輯頁的表單資料依 toggle 切換來源（2026-11-30）：`FEATURES.listLock` 開啟時用 `useGetCreatorList`（也用來判斷上過鎖），關閉時用舊 `useGetListInfiniteIdeas`，經 `toEditSettingsFromList` 轉成相同形狀並視為從未上過鎖。送出也依 toggle：開啟走 `usePatchCreatorList`，關閉走舊 PUT（body 用 `ListBaseSchema.parse`，不含 `lock`）。`ListForm` 的 `lock` 預設值由 `toListFormLock(defaultListInfo)` 帶入名單目前的上鎖設定；從 none 開始的話，PATCH 會把上鎖名單誤送成解除上鎖。
    - `GET /creator/lists/:id` 的 404 已加進 `STATUS_WHITELIST`：BE mock 只認 fixture ID，其他名單查不到時不彈 toast，視為從未上過鎖。
  - **編輯名單 API 層（2026-11-05，階段 5a；2026-11-30 編輯頁已改用 PATCH 送出）**：
    - schema / contract / query 在 `creatorLists.ts`：
      - `GET /creator/lists/:listId`（§6）。
      - `PATCH /creator/lists/:listId`（§7）。request 是 strict；`lock` 有提供時，`resetReadPermissions` 必填。
      - `POST .../passwords/:passwordId/increase-capacity`（§8）。
    - 題目規則抽成 `LockQuestionSchema`（`types/common.ts`），建立和更新共用。
    - `toListFormLock`：GET 回應轉成 form 的 `lock`。
    - `toCreatorListPatchRequest`：組 PATCH body。
      - 基本欄位全送。
      - `coverImage: null`、`categoryID: 0` 不送，等於沿用原值。
    - hooks：
      - `useGetCreatorList`：query key `listsKeys.editSettings`。`staleTime: 0`，`refetchOnMount: 'always'`，每次進入取最新設定與名額。
      - `usePatchCreatorList`：快取更新和 `usePutList` 共用 `applyUpdatedListToCaches`。
      - `useIncreasePasswordCapacity`：只用回應改寫編輯設定的快取，不 invalidate，因為 mock 重抓會回到額滿。
        - 呼叫端：`PasswordConfigSection` 的「新增 10 個名額」（額滿才可按，`expectedLimitCount` 傳目前的 `limitCount`）。
        - **待修（2026-12-10 記錄，依程式推斷，尚未實測）**：hook 是照舊 mock 寫的，和 BE 2026-11-21 契約（`integration-list.md` §8、`flows.md` §4）不一致：
          1. 按鈕在請求中沒有停用。第一個請求回來前再點，會送出相同的 `expectedLimitCount`，後端回 409 `CAPACITY_CONFLICT`；`StatusErrorMessageI18n` 沒有 409，攔截器會彈「錯誤409，請聯繫客服。」
          2. 真的衝突時（例如另一台裝置已加額）回 409，hook 不重抓設定，畫面仍顯示額滿、按鈕仍可按，再按還是 409。
          3. 逾時、5xx、斷線時無法確定有沒有加成功，hook 不重抓，畫面可能和後端不一致。契約要求先重抓 creator 設定，再決定是否重送。
          4. 成功時沒有問題：用回應的 `capacity` 改寫 `editSettings` 快取，`lockSummary` 跟著更新，按鈕因不再額滿而停用。
        - 建議修法：409／5xx／斷線時重抓 `editSettings`（沿用 `shouldRereadAfterUnlockError`）；這支 API 的 409 加進 `STATUS_WHITELIST`，由 `PasswordConfigSection` 彈專用文案；請求中停用按鈕；hook 改成 §4.5 形狀；補單元測試、e2e mock 與 spec。
    - `resetReadPermissions` 是 `ListFormSchema` 的欄位（預設 `false`），`toCreatorListPatchRequest(values, original)` 從表單值讀。
    - `lock` 在方法改變、題目改變，或 `resetReadPermissions` 為 `true` 時送；`question` 只在題目改變時放。只重置資格時送原方法 + `true`。
    - 待 BE 確認：送同一個方法是否只重置資格、不換密碼或題目；解除上鎖後 GET 是否仍回傳 `password` / `question`。
  - **讀者看上鎖名單（2026-11-20，UI 流程；解鎖 API 2026-11-27 接上）**：
    - `[userCode]/list/[id]/client.tsx` 依狀態決定是否顯示 `LockedHintDrawer`：上鎖且 `access.canViewContent` 為 false，沒開 LoginDrawer、沒開 `unlockList` FakePage 時一律顯示，所以關掉 LoginDrawer 或解鎖頁後會重新出現。
    - 未登入按「解鎖名單內容」：寫入 `useCommonStore.pendingUnlockList`（不持久化），開 LoginDrawer，標題改為「想解鎖？ 先來登入！」。沒登入就關掉時清掉。
    - 登入後由 `resolvePostLoginRoute`（`src/lib/postLoginRoute.ts`）分流：
      - 不是從上鎖名單來的：照舊導 `/discovery`。
      - 新用戶：`isCompletingProfile: true`，導 `/user/edit` 並開 `CompleteProfileDrawer`；「儲存」成功回名單開解鎖頁，「關閉」清狀態回名單。沒儲存就用上一頁或 header 離開，再進名單頁時視為放棄、清狀態（名單頁 mount 時檢查），否則名單頁會沒有解鎖入口。
      - 舊用戶：留在名單，名單頁開解鎖頁。
    - 新用戶判斷用 `POST /auth/google` 的 `content.isNewUser`（BE 2026-11-21 新增，尚未部署；缺欄位時視為舊用戶）。只有建立會員的那次登入為 `true`。
    - 登入成功的同一個 handler 內不能用 `navigateTo.editUser`：`withAuth` 讀的是 render 當下的 `isLoggedIn`（仍是 false），會再開 LoginDrawer。改用不包 `withAuth` 的 `navigateTo.completeProfile`。
    - e2e：`locked-list.spec.ts`（mock 的 103 為 userb 的密碼上鎖名單，非擁有者 `canViewContent: false`）。登入後的分支（L7 新用戶、L8 舊用戶、L9 新用戶中途離開）把 Google 登入 script 換成假按鈕、攔截 `/auth/google`，不碰真的 Google。
  - **讀者解鎖（2026-11-27）**：
    - API 層：`listsSchema.unlockRequest`（密碼／問答 `discriminatedUnion` + strict；回答用 `LockAnswerSchema`，去首尾空白後 1～350 code point；密碼不去空白）、`postUnlockContract`、`listsQuery.unlock`。
    - `usePostUnlockList({ listID })`：ts-rest client 不驗證 body，送出前先 `unlockRequest.parse`。成功不回內容，`invalidateUnlockedListCaches` 重抓名單與 ideas 後才呼叫 `onSuccess`。失敗時 409、5xx、斷線都重抓名單（`shouldRereadAfterUnlockError`），不自動重送。
    - 錯誤碼：`ListApiErrorCode`；`getErrorStatus`／`getErrorCode`（`src/lib/apiError.ts`）。unlock 的 403／409 在 `STATUS_WHITELIST`，由 `UnlockFakePage` 依 error.code 顯示文案：`INVALID_PASSWORD`、`CAPACITY_FULL` 用 `ErrorDrawer`，其他用 toast（2026-12-11）。`ErrorDrawer` 的內文可用 `\n` 換行。
    - 上鎖提示的名額文案用 `getCapacityHint`（`src/lib/lockCapacity.ts`）：只有密碼有名額；`hasUsedCapacity` 的讀者不提示額滿。
    - 名單頁的 effect：`isLockedForMe` 為 false 時關掉提示與解鎖頁，確定可看內容時清掉 `pendingUnlockList`。`closeFakePage` 在頁面沒開時回傳原 state，否則這個每次 render 都執行的 effect 會無限 render。
    - e2e：mock 新增 `POST /lists/:id/unlock`（密碼 `MOCK_LIST_PASSWORD`）與 usera 的問答上鎖名單 104；`locked-list.spec.ts` L4（密碼解鎖）、L5（擁有者不會看到提示閃一下）、L6（名額已滿的 ErrorDrawer）。
  - **題目歷史與回答 API 層（2026-11-30）**：`creatorLists.ts` 的 `getQuestions`／`getAnswers`（offset／limit 分頁，limit 1～100，回應頂層有 `offset`／`limit`／`totalElements`）與 `markAnswersRead`（`body: ContractNoBody`，不送 body）。回答者會員查無資料時 `displayName` 為「已刪除會員」、`userCode` 為空字串，點擊前要判斷。GET answers 不清未讀，BE 建議先 POST read 再 GET；回答沒有逐筆的已讀欄位，所以前端先查後標不影響畫面。
    - `useReplyFeed`（`hooks/api/lists/`，2026-12-01）：給回覆列表的 virtual list（`react-virtual-sortable` 只吃一維陣列）。
      - 一支 `useInfiniteQuery`（key `listsKeys.replyFeed`，`staleTime: 0`，每次打開重抓），一頁 = 某一題的一頁回答（20 筆）。題目頁用 `getQuestions.fetchQuery` 取（key `listsKeys.lockQuestionsPage`），同一題目頁只打一次。
      - 換題與攤平是純函式（`replyFeed.ts` 的 `getNextReplyFeedParam`／`toReplyFeedItems`）：這題回答抓完就換下一題，換題的頁一定帶題目標頭，所以 0 則回覆的題目也會新增項目；某題後段的回答頁回 0 筆（回答被刪）時，`loadReplyFeedPage` 在同一次抓取內接著抓下一題，捲到底不會卡住。抓取期間有新回答時 offset 位移會重複，`toReplyFeedItems` 以 key 去重（被刪時可能漏幾筆，是 offset 分頁的限制）。
      - 關閉時 `clearReplyFeedCaches` 清掉 feed 與題目頁（key 前綴 `listsKeys.lockQuestions`），重開只抓第一頁，標題數字不會是舊的。
      - `select` 輸出 `ReplyFeedItem[]`（`kind: 'question' | 'answer'`，`key` 前綴 `q-`／`a-`，可直接當 `dataKey`）。
      - `markQuestionRead(questionID)`：呼叫 `usePostMarkAnswersRead`，同一次打開每題只送一次（Set 去重，關閉時清空）。
    - `usePostMarkAnswersRead`（`mutate(listID, questionID)`，`useCallback` 穩定）：成功後由 `applyAnswersReadToCaches` 把 `editSettings` 快取的 `answerSummary.unreadCount` 改成 0（只在標的是目前題目時），不重抓設定也不重抓回答。
    - 編輯頁只在第一次拿到資料時帶入表單（`setListCoverDraft((prev) => prev ?? list)`），而且要等重抓完成：快取可能是存檔前的設定（存檔後的重抓在離開編輯頁時被取消），先帶入會讓已上鎖的名單顯示成未上鎖，再存檔還會誤送解除上鎖（2026-12-15 修正）。之後重抓或改快取不會 reset 表單、丟掉未存的修改；送出時也不能改 `listCoverDraft`，否則失敗後上鎖設定會被還原、「完成」不能按（2026-12-11 修正）；密碼名額與回覆數改由 `ListForm` 的 `lockSummary` prop 傳最新值。
    - `ReplyListFakePage`（建立／編輯都掛；建立時 listID 為空，不查 API，顯示 0 則回覆）用 `useReplyFeed` 列出所有題目（含 `inactive` 舊題目）與回答（2026-12-02）：
      - virtual list 在子元件 `ReplyFeedList`，用 `next/dynamic`（`ssr: false`）載入：`react-virtual-sortable`（sortable-dnd）載入模組時就讀 `document`，直接 import 會讓 `/list/create` 預渲染失敗。
      - 捲動區是頁面自己的 div（`scroller` prop），捲到底由 `onBottom` 抓下一頁。`onBottom` 只在捲動時觸發，所以內容撐不滿捲動區時，頁面的 effect 會自己接著抓下一頁，否則目前題目回答少時永遠看不到舊題目。抓下一頁失敗（`isFetchNextPageError`）就停，否則會一直重打 API（2026-12-11 修正）。
      - 空狀態：所有頁都載入後仍沒有任何回答。
      - 標題「收到 N 則回覆」暫時只算第一題（目前題目）的 `answerCount`，TODO 等 BE 補欄位後改為全部題目。題目可見偵測做好前，暫時在打開時對目前題目呼叫 `markQuestionRead`。
      - `ReplyFeedList` 依 `item.kind` 分成 `QuestionRow`／`AnswerRow`。回答列 testid `reply-question`／`reply-answer`／`reply-answer-user`（頭像與名稱，可點）／`reply-answer-user-code`。頭像用 `Avatar`，已刪除會員（`profileImage`／`userCode` 為空字串）顯示 fallback、不顯示 `@`。
      - 點頭像與名稱進個人頁；已刪除會員改導 `/error?reason=deleted-user`（`navigateTo.error(ErrorPageReason.DELETED_USER)`，2026-12-04），錯誤頁顯示「此個人檔案可能已不存在或連結有誤」。沒帶或不認得的 `reason` 維持預設文案。`/error` 是靜態頁，page 的 `searchParams` prop 在 build 時固定為空，所以文案在 client 用 `useSearchParams` 讀（包 `Suspense`）。新增原因代碼加在 `constants/routes.ts` 的 `ErrorPageReason`。
      - 題目與回答的 `createdAt` 用 `components/LocalDate` 顯示（2026-12-03）。`parsePostgresDate` 也能解析 ISO 8601，`getLocalDateParts` 沿用它，兩種 BE 格式都可以；它是寬鬆解析，怪異字串可能被猜成某個日期。
      - 回答列的追蹤用共用元件 `components/FollowButton`（`UserConnectionRow` 也改用它，2026-12-03）。seed 只在 store 沒有紀錄時寫入 confirmed：virtual list 捲回畫面會重新 mount，每次覆寫會把追蹤成功後的 confirmed 蓋回舊值，之後取消追蹤會被 `useFollowAction` 略過、不送 API。
  - **尚未串接**：回答列的正式設計、題目出現在畫面時標已讀；e2e mock 有 `POST /creator/lists`、`GET`／`PATCH /creator/lists/:id`、題目／回答／標已讀（104 有目前題目 1 則與舊題目 2 則回覆，其中 1 則為已刪除會員；`list-edit` 驗證全部列出，以及從回答列追蹤 userb）、`POST /lists/:id/unlock`。
  - **新舊 API 切換**：dev BE 已切換（2026-12-15）。`netlify.toml` 和 Dockerfile 都開啟 `listLock`（§10）；prod BE 尚未部署新 API，prod image 要等它部署後再 build。Mock 資料由 BE API 直接提供，文件 §15 的 `.http` / `.json` 不會放進 repo。
- **FakePage payload 型別**：**【✅ 已修 — 2026-10-27】** 原本 context 的 `payload` 是所有頁面 payload 的聯集，讀取端拿不到正確型別（`npm run tsc` 9 個錯誤）。改為 `FakePagePayloads`（每個 pageType 各存一份 payload）+ `getPayload(pageType)`，以 key 取值直接得到對應型別，全程沒有 `as`。Provider 用 `satisfies FakePagePayloads` 檢查更新後的結構；注意泛型 computed key（`[pageType]`）會被視為 index signature，`satisfies` 擋不住錯誤的值，型別安全來自 `openFakePage` 參數 `data?: FakePagePayloadMap[T]`。（曾考慮把「頁面 + payload」放進單一聯集 state，但泛型 `{ page: T; data }` 無法指定給聯集型別，一定得用 `as`，故不採用。）
- **id 型別分岔**：`src/api/schemas/**` 所有 id 已統一 `z.string()`，但 `src/types/User/index.ts` 等 legacy type 仍是 `id: number`，邊界處散落 `String(...)` 轉換。legacy hooks 刪除後一併收斂 legacy types。
- **`useCheckCreateQuota` 的 N+1 序列 await**：[`useCheckCreateQuota.ts`](src/hooks/queries/publish/useCheckCreateQuota.ts) 的 `checkCanCreate` 在 list 額度用罄時，會 `for` 迴圈**逐一序列 `await`** 每個 list 的 ideas 額度。list 數量多時延遲線性放大。應改 `Promise.all` 並行，或由後端提供單一「是否還能建立」聚合端點。搬遷至 `hooks/api/publish/` 時一併處理。
- **`isLiked` / `isFollowing` 的型別謊言**：schema 宣告為 `z.boolean()`，但 §13.1 的 hydration strip 會在 runtime 塞入 `undefined`，tsc 抓不到，只能靠 seed effect 的 runtime 守衛擋。同時 `useLikeStore.getIsLiked` 是 `likeMap.get(listID) ?? false`，**把「未知」塌縮成 `false`**，未知態傳不到 UI（可接受的取捨：refetch 回來前短暫顯示未讚）。日後若要做「未知 → 顯示骨架」，須先改 store 簽名為 `boolean | undefined`。另可考慮抽 `stripIdentityFields()` helper，把「hydrate 前移除 per-user 欄位」從人工遵守收斂到單一入口。

### 13.1 SSR Hydration 身分汙染（2026-07-30 新增）

**成因**：Server Component 內的 `fetchXxxForSEO` 走原生 `fetch`，**不帶 Authorization token** → 後端回匿名視角資料（`isFollowing: false`、`isLiked: false`）。這份匿名回應經 `HydrationBoundary` / `setQueryData` 灌進 client React Query cache 後，因所有 GET hook 皆設 `refetchOnMount: false`，**永遠不會被帶 token 的請求覆寫**；下游 store 的 seed-once 邏輯（`if (!hasXxxState) setXxx(...)`）於是把匿名值鎖死，已登入用戶看到錯誤的 Follow / Like 狀態。

**已處理**：

| 欄位 | 汙染源 | 修法 | 狀態 |
|---|---|---|---|
| `isFollowing` | `[userCode]/page.tsx` + `list/[id]/page.tsx` 的 `userInfo` hydration | 兩處 hydration 整段移除；`HeroSection` / `BackToUserHeader` / `list/[id]/client.tsx` 三個 seed effect 補 `!isLoggedIn` + `=== undefined` 雙守衛 | ✅ `3144d71` |
| `isLiked` | `list/[id]/page.tsx` 的 `infiniteIdeas` hydration | hydration 前 strip `isLiked` 設 `undefined`（內容欄位保留，FCP 不損失）；like seeder 補同款雙守衛；已登入且 `isLiked === undefined` 時觸發一次帶 token `refetch()` | ✅ 2026-07-30 |
| `access`（`canViewContent` / `isOwner`） | `list/[id]/page.tsx` 的 `infiniteIdeas` hydration（匿名 SSR 對上鎖名單回 `canViewContent: false`） | hydration 前 strip `access` 設 `undefined`；`client.tsx` 以 `ListAccess \| undefined` 讀取，上鎖且 `access` 未知時不顯示提示也不顯示按讚列，並觸發一次 `refetch()`；追蹤／建立按鈕改為 `access?.isOwner === false` 才顯示 | ✅ 2026-11-27 |

**後續衍生 bug — 依附 per-user 欄位的計數（2026-07-31）**：

修完 `isLiked` 污染後，`likeCount` 出現「有時多一個」。成因是 [`useListCard`](src/app/[userCode]/list/[id]/_components/ListCard/useListCard.tsx) 用 `prevIsLikedRef` **偵測 `isLiked` 的 false→true 轉換再 `+1`**，而該寫法分不清兩種來源：

| transition 來源 | server `likeCount` 是否已含這一讚 | 該不該 +1 |
|---|---|---|
| 用戶點讚（optimistic） | ❌ 尚未含 | ✅ 要 |
| **seed 伺服器真相**（本節的帶 token refetch） | ✅ 早已含 | ❌ **不可** |

修正前只有「冷啟動 + 已讚過的用戶」會炸：hydration 給 `undefined` → 顯示 `false` → refetch 回 `true` 造成偽轉換 → `+1`；且此時 `data.likeCount` 前後同值（5→5），`useEffect([data.likeCount])` 不會 rerun，救不回來。

**修法**：把計數改為**衍生值**，不用 state 累加 —— 以 server 的 `(isLiked, likeCount)` 為基準，只補上 optimistic 與它的差值：

```ts
const likeCount = useMemo(() => {
  const serverIsLiked: boolean | undefined = data.isLiked;
  if (serverIsLiked === undefined) return data.likeCount; // server 未表態 → 信 server
  if (isLiked === serverIsLiked) return data.likeCount;
  return isLiked ? data.likeCount + 1 : data.likeCount - 1;
}, [isLiked, data.isLiked, data.likeCount]);
```

天然冪等，不受 effect 執行順序影響；且 `usePostLikeList.onSuccess` 同時寫 `isLiked: true` 與 `likeCount + 1` 時，公式一次消化兩者，不會重複加。

**通用規則（新增功能務必遵守）**：

1. Server Component 的 SEO fetch **只可 hydrate 與身分無關的內容欄位**（title / description / ideas / coverImage）。
2. 任何 per-user 欄位（`isLiked` / `isFollowing` / 額度 / 權限）在 hydrate 前一律 strip 為 `undefined`。
3. 消費端 seed effect 一律三守衛：`!isLoggedIn` return、`=== undefined` return、`hasXxxState` 才 seed。
4. `undefined` 語義是「未知」，**不是** `false`；UI 需自行決定未知狀態的呈現（骨架 or 預設值）。
5. **依附 per-user 欄位的計數一律用衍生值，禁止用 `useRef` 偵測轉換來累加。** 轉換偵測無法分辨「用戶操作」與「seed 伺服器真相」，在 hydration strip 之後必然出錯。
   - `followerCount` / `followingCount` **已驗證不受影響**（2026-07-31）：它們由 mutation `onSuccess` 的 cache 手術更新（[`useFollowCountCachesUpdate`](src/hooks/mutations/followUnfollow/useFollowCountCachesUpdate.ts)、[`usePostFollowUser`](src/hooks/api/follow/usePostFollowUser.ts)），只在真實用戶操作時觸發，seed 路徑不會走到，元件端也無 ref 累加。
   - 判斷準則：計數若由 **mutation cache 手術**驅動 → 安全；若由**元件觀察狀態變化**驅動 → 危險。

### 13.2 ideas 資料源雙軌（2026-07-30 新增）

`GET /ideas`（`useGetInfiniteIdeasUnderList`）已上線，與既有 `GET /lists/:listID`（`useGetListInfiniteIdeas`）形成雙軌：

| Hook | Endpoint | 回傳 | 現有消費端 |
|---|---|---|---|
| `useGetListInfiniteIdeas` | `GET /lists/:listID` | list meta（title / isLiked / likeCount / owner）**+ 第一批 ideas** | `list/[id]/client.tsx`（`limit: 1`）、`list/[id]/edit/client.tsx`（`limit: 1`） |
| `useGetInfiniteIdeasUnderList` | `GET /ideas` | 純 ideas + `ideaTotalCount` | `ListCard/IdeaList`、`list/[id]/reorder/client.tsx` |

- 兩者已**分離 query key**（`listsKeys.infiniteIdeas` vs `ideasKeys.infiniteIdeasUnderList`），互不干擾。
- 職責切乾淨後 list 頁只需 `limit: 1` 拿 meta（無法設 0，後端會回空 ideas 陣列但仍計費一次查詢）。
- **債務**：`usePostNewIdea` / `usePutIdea` / `useDeleteIdea` 三支 mutation 現在要**同時對兩份 infinite cache 做手術**（各兩段 `updateInfiniteCaches`），重複度高。未來若 `useGetListInfiniteIdeas` 能退化為單純 `useGetList`（不帶 ideas），可砍掉一半 cache 手術。

### 13.3 dev-only console 噪音（2026-07-30 新增）

以下 dev 環境訊息**不影響 production**，勿誤判為 bug：

- **`CancelledError` (retryer.js)**：React Strict Mode 的 mount → unmount → remount 讓第一次 `fetchQuery` 被 TanStack Query 內部 cancel。若該 promise 在 `useEffect` 內以 `void (async () => {...})()` 呼叫且未 catch，即成 unhandled rejection。**修法**：effect 內 async IIFE 一律包 try/catch（見 `idea/create/page.tsx`）。**不可**改用 `useAsyncAction` 替代 —— 該 hook 的 `inFlightRef` 是元件實例層級，Strict Mode 下兩個 instance 各自為 `false`，擋不住；且它缺 `active` cleanup flag，unmount 後仍會執行副作用。
- **每個 API 打兩次**：同上，Strict Mode 雙 mount。`npm run build && npm run start` 驗證 production 只打一次即可收工。
- **`Extra attributes from the server: data-new-gr-c-s-check-loaded, data-gr-ext-installed`**：Grammarly 瀏覽器擴充套件注入 DOM attribute 造成 hydration mismatch。與本專案程式碼無關。

---

## 14. 開發者 Onboarding 清單

1. 安裝 Node v22.23.4（建議 `nvm install && nvm use`，版本讀自 `.nvmrc`）。
2. 建立 `.env.local`，至少填 `NEXT_PUBLIC_API_BASE_URL`、`NEXT_PUBLIC_GOOGLE_CLIENT_ID`、`NEXT_PUBLIC_SITE_URL`。
3. `npm i`。
4. `npm run dev`（=`lingui extract && lingui compile && next dev -p 8080`）。
5. 在瀏覽器以 mobile user-agent 開啟（Chrome DevTools → Device Toolbar → iPhone）。桌機 UA 也能開啟，但版面會撐滿視窗。
6. 開 React Query Devtools 觀察 query key 行為（左下角 logo）。
7. 改動 i18n 字串後跑 `npm run build-lang` 重新編譯 catalog。
8. 提交前 `npm run tsc` + `npm run lint` + `npm run format`。

---

## 15. 給 AI 模型的提示（Conventions Cheatsheet）

當你被要求「在此 repo 加功能 / 改 bug」時，請預設遵守下列規約，能大幅減少 review 摩擦：

- 未完成或要分階段上線的功能，用 `src/constants/features.ts` 的 `FEATURES` 開關（只用環境變數，見 §10）；不要自己另外讀 `process.env` 或 localStorage 當開關。
- **永遠**使用 `@/` 絕對路徑 import，**不要**用相對路徑，包含同資料夾的 `./x`（ESLint `no-restricted-imports` 會報 error；只有 `src/api/{contracts,schemas}/index.ts` barrel 例外）。
- **永遠**透過 `useStrictNavigateNext` 導航，不要 `router.push` / `<Link>` 直連動態路由（`<Link>` 可用於純 static href）。
- **永遠**使用 `t` / `<Trans>` 包覆使用者可見字串，**不要**留中英硬編字串在 JSX/錯誤訊息。
- **永遠**先檢查 `constants/queryKeys.ts` 或 `hooks/api/<resource>/keys.ts` 是否已有對應 key 再新增。
- **`localStorage.getItem` 只允許用在一個地方**：`src/lib/storage.ts` 的 `checkAndMigrateStorage` 做 `STORAGE_VERSION` 比對。其他任何地方必須使用 `getLocalStorage / setLocalStorage / removeLocalStorage`（`src/lib/utils.ts`）搭配 zod schema，以確保 runtime 型別安全，防止讀取到格式損壞的資料。
- **不要**在 mutation onError 內手刻 toast，axios 攔截器已按 §4.3 決策流程彈過；除非要客製化文案（此時用 `STATUS_WHITELIST` 靜默 + 呼叫端自行 toast），否則只處理 rollback。
- **不要**對 401 自行處理跳轉；axios 攔截器已自動 logout + redirect。
- **新 mutation hook 照 §4.5 模板**：`onSuccess` 傳 `content`、try/catch/finally、快取走 `updateEntryCaches` / `updateInfiniteCaches`、error 型別 `ErrorResponse<typeof contract>`。
- **不要**手寫 `setQueryData` immutable 樣板，也**不要**就地 mutate cache 物件（`page.body.totalElements++` 之類）— 一律走 utils。
- **順序變更類 mutation**（reorder 等）對無限捲快取用 `invalidateQueries`，不要嘗試手動 surgery（offset 分頁下未 fetch 部分救不了）。
- **不要**模仿 `hooks/queries/*`、`hooks/mutations/use{Create,Edit,Delete}*` 的寫法 — 它們是零引用的待刪死碼。
- 元件外觀差異請走 `class-variance-authority` 變體 + `cn(...)`，避免一堆三元 className。
- 「需要登入才能執行的事件」一律包 `withAuth(...)` 或 `protect(...)`；不要自己讀 `isLoggedIn` 比對。
- 增加 fetch 時若是非同步 race condition（例如連續點擊），先看 `useLikeAction` 是否能直接複用。
- 改動 LocalStorage 結構時只需更新 `package.json` 的 `version` — `STORAGE_VERSION` 由 `next.config.mjs` 自動注入同步（見 §5 LocalStorage 說明）。
- 不要打開 service worker / PWA / RSC mutation 等與既有架構衝突的 Next 14 功能，除非有明確需求並更新此文件。

---

維護紀錄：

- 2026-05：以 `dev` 分支（HEAD `4fbe01b`）為快照初版。
- 2026-06-11：深度盤點更新 — ts-rest 遷移 consumer 層完成（§4.2）、axios 狀態碼管理實作落地（§4.3）、新增 §4.5 mutation 標準模式（fetcher 錯誤轉換 / cache utils / 快取型別）、STORAGE_VERSION 自動同步完成（§5）、§13 重整（legacy 死碼盤點清單、axios 非法 hook 呼叫、useFollowAction 債務與重構計劃連結）。
- 2026-07-03：`feature/free-demo` 期間更新 — §4.4 標記 followUnfollow 模組化完成（optimistic/ 共用 infra + likeUnlike 待接線）、新增 §4.6 發佈額度模式（fetchQuery 命令式查詢 / useQueries 動態 N 筆 / Drawer open-time 鎖定）、§13 更新盤點（queries/ 死碼已清、axios hook bug 已修、schema `||` bug、like 接線最後一哩、SignupDrawer dead prop）。工作交接紀錄見 `docs/handoff/`。
- 2026-07-30：新增 §13.1 SSR hydration 身分汙染（follow / like 兩起同源 bug 的成因、修法與通用規則）、§13.2 ideas 資料源雙軌（`GET /ideas` 上線後的職責切分與 cache 手術重複債）、§13.3 dev-only console 噪音（Strict Mode 雙打 / CancelledError / Grammarly）；§13 內 `GET /{userCode}/lists` 缺 `totalElements` 一項標記已解除（後端已補，infinite scroll 上線）。
- 2026-07-31：§13 對照現況重新校準 — legacy 死碼清除、like/unlike 接線、`followUnfollow/schema.ts` 的 `||` bug 三項經 grep 驗證**早已完成**，改標 ✅（原文件仍列為待辦，會誤導接手者）。新增三項債務：`constants/apiPath.ts` 零引用孤兒檔、`useCheckCreateQuota` 的 N+1 序列 await、`isLiked`/`isFollowing` 的型別謊言（schema 說 `boolean` 但 hydration 塞 `undefined`，且 store 把未知塌縮成 `false`）。§13.1 補「依附 per-user 欄位的計數」衍生 bug：`likeCount` 因 ref 轉換偵測誤把 seed 當用戶操作而多算，改為衍生值修正；並新增通用規則第 5 條（計數禁用 ref 累加）＋ 驗證 follow 計數走 mutation cache 手術路徑不受影響。
- 2026-08-18：建立測試基礎建設 —— Playwright E2E（mock API server 依 Authorization 分歧、storageState 繞過 Google OAuth、mobile-chrome/mobile-safari 雙 project + smoke project）+ Vitest 單元測試（offset / cache helper / path matcher / zod 契約 / 額度 / like store，7 檔 51 個測試）+ GitHub Actions CI（tsc / lint / unit / build / e2e）。過程中連帶修正兩個真實安全與正確性問題：mock server 曾把登出用戶的空 `Bearer` header 誤判為已登入、造成 private list 對匿名洩漏；mock 的 list type 慣例與真實 `ListType` enum（PUBLIC=1/PRIVATE=2）不符，導致私人小眼睛圖示永遠測不到。§13 測試項與 §3 目錄結構同步更新。
- 2026-10-22：`feature/new-list-type` 期間更新 — 新增 `docs/api/`（名單上鎖 Mock API 文件）與 §13「名單上鎖 API 串接」現況；`ListType` / `ListLockMethod` 拆分原則寫入 §12；§4.1 / §8 FakePage 改為三種 type，§13 記錄 payload 型別債；§8 新增 SwitchWithIcon variants、Collapsible 間距規則、動畫 a11y 規約（`motion-safe:` 優先、焦點管理、`key` 重播）；§11 標註型別檢查必須用 `npm run tsc`（`tsc -p .` 只會出現 TS6305、不檢查型別）及 e2e 檔的 ESLint parsing error；§13 測試數量更新，並補「本機跑 E2E 前先關 dev server」陷阱；§2 Contract 列移除過時的「共存中」。
- 2026-10-27：FakePage payload 型別修正（`getPayload` + 每頁一份 payload，§4.1 / §8 / §12 / §13 同步）；Node 版本改為 `.nvmrc` 的 22.23.4，並記錄舊版 Node 下 `npm run tsc` 假通過的陷阱（§1 / §14）。

- 2026-10-28：資料夾結構盤點 — §3 修正 `[userCode]` 與 `/user` 的實際結構（profile 編輯路由為 `/user/edit`，§6.1 同步）、補上 `_layout` / `_shared` 分開、`JsonLd`、`SwitchWithIcon`、`useAsyncAction`、`useLogin`、`lib/{queryClient, identity, seo}`、`types/response.ts`；constants 移除已不存在的 queryKeys / apiPath。§11 記錄 ESLint 雙設定（CI 只跑 `.eslintrc.json`，69 條規則未被 CI 檢查）。§13：apiPath / ui/form / ui/switch / NavigationEvents 刪除標 ✅；扁平 .tsx 清單補齊為 8 處；新增 ESLint 雙設定（#1）、圖片放置規則（#7）、元件結構整理含巢狀 `_components` 規則（#8）、Provider 位置（#9）待辦。同日將 ESLint 統一為 `eslint.config.mjs`（§11 改寫、§13 標 ✅）。
- 2026-10-29：#8 巢狀 `_components` 全部攤平（§3 目錄樹與 Component Folder Rules 第 5 條、§13 #8 標 ✅、§13.1 / §13.2 連結路徑同步）；相對路徑 import 改為 `@/`，並以 ESLint `no-restricted-imports` 強制（§11、§15）；Lingui catalog 重新 extract。§13 測試補 V6。
- 2026-10-30：§3 / §13 補上 `ResetTitleWarnDrawer`（套用範例主題前確認取代已輸入的 title）、分類 pill 改為只在 `isEdit` 顯示、上鎖編輯模式骨架（`isEdit` 傳遞、`EditLockTypeDrawer`、`LOCK_TYPE_EDIT_DRAWER_ID` / `RESET_TITLE_WARN_DRAWER_ID`）；`DrawerComponent` 關閉鈕改用 `IconClose`。§13 #8 修正「元件私有 hook」與 §3 第 5 條一致；測試項標註新 UI 尚無 e2e。
- 2026-11-02：上鎖階段 2：`ListFormSchema` 拆出 `ListBaseSchema`（舊 API／`idea/create/list` 用，不含 lock），新增 `ListLockSchema`（discriminatedUnion，question code point 1～60）與 `LOCK_QUESTION_MAX_LENGTH`；list Form 送舊 API 前以 `ListBaseSchema.parse` 去掉 lock（§3、§7、§13 同步）；`list-create` / `list-edit` e2e 加上「body 不含 lock」的斷言。
- 2026-11-02：本文件由 `docs/ARCHITECTURE.md` 改名為 `docs/AGENTS.md`。仍在使用的引用（README、API 文件、上鎖串接計劃、`eslint.config.mjs` 與 `src` 內的註解）已一併更新。歷史紀錄保留舊名，不另外修改。
- 2026-11-02：本文件再由 `docs/AGENTS.md` 搬到 repo 根目錄 `AGENTS.md`，讓 coding agent 工具能自動讀到。文件內的相對連結改為以根目錄為基準（`../src/` → `src/`、`api/` → `docs/api/`）；§3 Component Folder Rules 的來源連結改指 `src/components/README.md`（原本指向 `docs/README.md` 文檔索引，是錯的）。README、API 文件、上鎖串接計劃的引用同步更新。
- 2026-11-02：上鎖階段 3 — 開關改為只反映 form 的 `lock`（設定中仍為關）、設定頁題目暫存與 `ListLockSchema` 驗證、`QuestionConfigSection` 受控輸入與 `n/60`、建立時回覆數 0 與「回覆列表」disabled、`LockTypeDrawer` 文案改 `<Trans>` 並移除 `onCancel`、草稿還原 `type` / `lock`；e2e V1 / V3 改寫、新增 V7～V10（§3、§13 同步）。
- 2026-11-02：新增 feature toggle 機制：`src/constants/features.ts` 的 `FEATURES.listLock`，由 `NEXT_PUBLIC_FEATURE_LIST_LOCK` 控制，只有 `'true'` 算開啟。e2e 新增 toggle 關閉的第二份 build（`.next-flags-off`、port 8081）和 `flags-off` project，CI 一併執行；`next.config.mjs` 的 `distDir` 可用 `NEXT_DIST_DIR` 指定（§10、§13、§15 同步）。
- 2026-11-03：上鎖階段 4 — 建立名單接上 `POST /creator/lists`（schema / contract / query、`toCreatorListPostRequest`、`usePostCreatorList` 與 `Idempotency-Key`、共用的 `applyCreatedListToCaches`），由 `FEATURES.listLock` 切換；Form 的 `completedCallback` 改傳完整表單值。e2e mock 新增 `/creator/lists`，`list-create` 改斷言新 API 並新增問答上鎖建立測試（§10、§13 同步）。
- 2026-11-05：上鎖階段 5a — 編輯名單的 API 層：`GET` / `PATCH /creator/lists/:listId` 與名額 +10 的 schema / contract / query / hooks，`toListFormLock`、`toCreatorListPatchRequest`，從 `usePutList` 抽出共用的 `applyUpdatedListToCaches`，題目規則抽成 `LockQuestionSchema`。`ListFormSchema` 加上 `resetReadPermissions`（預設 `false`），PATCH 從表單值讀，只重置資格時送原方法。編輯頁尚未接上（§7、§13 同步）。單元測試 16 檔 92 個。
- 2026-11-10：FakePage 改為可疊加（`openedPages` 清單），`closeFakePage(pageType)` 只關指定的頁面且 `pageType` 必填；新增 `replyList`（問答設定頁的回覆列表，疊在 `lockConfig` 上）；`list-visibility` 新增 V11（§4.1、§8、§12、§13 同步）。
- 2026-11-06：上鎖階段 5a-3 — 編輯頁在 `FEATURES.listLock` 開啟時用 `useGetCreatorList` 判斷名單是否上過鎖（`hasLockHistory`），從未上過鎖就不顯示 `EditLockTypeDrawer` 和「更換上鎖方式／解除上鎖」；drawer 的選擇改為暫存，每次打開都是「保留」，按確認才寫入 form；這支 GET 的 404 加進 `STATUS_WHITELIST`；e2e mock 新增 `GET /creator/lists/:id`，`list-edit` 新增 3 條（§13 同步）。單元測試 16 檔 96 個。
- 2026-11-13：單元測試搬到 `tests/unit/`（鏡像 `src/`，`contract.test.ts` 依 schema 拆成 4 檔），`tsconfig.app.json` / `lint` / `vitest.config.ts` 同步；`docs/handoff/`、`docs/superpowers/` 移出 Git，本文件不再連到這兩個資料夾。上鎖：關閉上鎖與切成隱藏前的確認 drawer、疊加 FakePage 的觸控誤關修正、e2e V12（§3、§8、§11、§13 同步）。
- 2026-11-24：對齊 BE 2026-11-21 新契約（`docs/api/2026-11-21-*.md`）：移除 `Idempotency-Key`（刪 `src/lib/idempotency.ts`）與 `editToken`；`GET /lists/:id` 的 `lock.password`／`lock.question` 改為物件（含 ID 與名額 `capacity`），移除 `lock.token`；`capacitySchema` 移到 `api/schemas/common.ts` 共用。e2e mock 同步（§12、§13 同步）。
- 2026-11-27：讀者解鎖接上 `POST /lists/:id/unlock`（schema / contract / `usePostUnlockList` / 錯誤碼文案 / 名額提示）；§13.1 補 `access` 的 hydration strip；`closeFakePage` 沒開啟時不改 state；`GET /lists/:id` schema 對齊實際回應（PostgreSQL 時間字串、idea 預覽沒有 `externalLink`、頭像為 data URL）。e2e 新增 L4／L5（§13、§13.1 同步）。
- 2026-11-30：編輯名單在 `FEATURES.listLock` 開啟時改送 `PATCH /creator/lists/:id`，關閉時照舊 PUT；編輯頁資料來源同樣依 toggle 切換；`ListForm` 的 `lock` 由 `toListFormLock` 帶入目前設定。e2e mock 新增 PATCH，`list-edit` 改斷言 PATCH，flags-off 新增 F2（舊 PUT）（§10、§13 同步）。
- 2026-12-03：回覆列表接上 virtual list 與追蹤按鈕（共用元件 `components/FollowButton`，`UserConnectionRow` 一併改用）；lint warning 門檻 27 → 26，§11 寫明門檻只可調低、不可調高；新增 `components/LocalDate` 與 `getLocalDateParts`（§3、§11、§13 同步）。
- 2026-12-04：回覆列表點已刪除會員導向 `/error?reason=deleted-user`，錯誤頁依 `ErrorPageReason` 顯示專用文案；`list-edit` 新增對應 e2e（§13 同步）。
- 2026-12-10：記錄 `useIncreasePasswordCapacity` 與新契約不一致的情況（連點與衝突的 409、失敗後不重抓設定）及建議修法（§13）。另依 BE 實際回應，`POST /creator/lists` 的 response schema 加上 `password`（密碼上鎖時才有，§13）。
- 2026-12-11：建立上鎖名單的成功 drawer（`ListCreatedDrawer`）移到名單頁，經 `useCommonStore.createdLockedList` 帶資料；`list-create` 新增對應 e2e（§13）。
- 2026-12-11：新用戶沒完成個人檔案就離開時，名單頁會卡住、沒有解鎖入口，已修正；`locked-list` 新增登入後流程 L7～L9（§13）。
- 2026-12-11：解鎖失敗的密碼錯誤與名額已滿改用 `ErrorDrawer` 提示；`locked-list` 改 L4、新增 L6（§13）。
- 2026-12-11：提交前自我檢查修正：編輯名單送出失敗會還原上鎖設定、回覆列表抓下一頁失敗會一直重打 API；`list-edit` 新增對應 e2e（§13）。
- 2026-12-15：dev BE 已切換到新 API，`netlify.toml` 和 Dockerfile 開啟 `NEXT_PUBLIC_FEATURE_LIST_LOCK`；prod image 要等 prod BE 部署新 API 後再 build（§10、§13）。
- 2026-12-15：修正編輯頁有時把已上鎖名單顯示成未上鎖（帶入舊快取）；編輯名單由未上鎖改成上鎖時，回名單頁顯示 `ListCreatedDrawer`；個人頁名單列表顯示上鎖標示；`list-edit` 與新的 `profile-lists` 新增對應 e2e（§13）。`docs/api/2026-11-21-integration-list.md` 更新為 BE 2026-12-15 的版本。
- 2026-12-28：暫停 `ConditionalLayout` 對桌機的 `/goToMobile` 導向（原程式碼以註解保留，方便恢復），開放桌機瀏覽與編輯給 PM 試用（§4.1、§6.1、§14）。
- 2026-12-28：修正 `EditFieldFakePage` 會把上一個欄位的內容帶到下一個欄位、頭貼與封面編輯過一次後無法重新選圖；修正個人自介無法清空；新增 `edit-field` e2e 5 條（§8）。
- 2026-12-28：`playwright.config.ts` 三個 webServer 改為 `reuseExistingServer: false`，避免本機沿用 `npm run dev` 而連到真實後端；port 被占用時 Playwright 直接停止（§13）。
若日後架構大幅變動，請以 PR 更新本文件對應段落，避免被當作可信來源誤導後續工程師或 AI。

<!-- CODEGRAPH_START -->
## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.
<!-- CODEGRAPH_END -->
