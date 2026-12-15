# 名單上鎖 API：前端串接文件

更新：2026-11-21。對應本輪簡化程式，尚未部署；切換前先確認目標環境版本。已移除 editToken、lock.token／lockToken、Idempotency-Key 與操作回執流程，舊 mock JSON 只保留為歷史。

本文件查 request／response 與錯誤；畫面順序、ID 來源、狀態變更與資料關聯另見 [流程與欄位關聯](frontend-flows.md)。

## 1. 共通規則

- 路徑不加 /api/v1 或 /api/v2；沿用環境 base URL。一般閱讀可匿名，creator／unlock 需要既有 Authorization: Bearer access token。
- accessToken 是登入憑證，繼續保留；前端不再產生操作 key 或保存名單設定 token。
- 有 JSON body 時使用 Content-Type: application/json；POST answers/read **沒有 body**，不可自動補 {}。
- 沿用原本 Bind：未知欄位忽略；optional pointer 的 null 與省略相同。更新時 nil 不改，空字串依欄位清空；必填／型別／業務驗證仍有效。
- type 是數字 1 公開、2 隱藏；method 是 none／password／question。名單／密碼版本／題目／回答 ID 為字串，會員與分類 ID 為數字。
- creator／unlock 與個人化閱讀回應使用 Cache-Control: private, no-store。解鎖資格由後端每次檢查，不把回應旗標保存成授權憑證。
- 以下 ID、密碼及登入 token 都是示意值，不是可直接使用的測試憑證。Swagger source 已同步；產生的 Swagger 文件尚未重新生成。
- 新 creator API 的時間為 RFC3339 UTC；一般 GET 的 createdAt／updatedAt 沿用舊字串格式，不應把所有端點視為同一時間格式。

## 2. 路由與職責

| 用途 | Method／路由 | 身分 |
| --- | --- | --- |
| 建立名單與設定 | POST /creator/lists | 登入會員 |
| 編輯名單與設定 | PATCH /creator/lists/:listId | owner |
| 完整編輯資料／私人密碼 | GET /creator/lists/:listId | owner |
| 閱讀／解鎖資訊 | GET /lists/:id | optional auth |
| 密碼或問答解鎖 | POST /lists/:id/unlock | 登入會員 |
| 密碼額滿後 +10 | POST /creator/lists/:listId/passwords/:passwordId/increase-capacity | owner |
| 題目歷史 | GET /creator/lists/:listId/questions | owner |
| 單題回答 | GET /creator/lists/:listId/questions/:questionId/answers | owner |
| 單題標已讀 | POST /creator/lists/:listId/questions/:questionId/answers/read | owner |
| Google 登入／辨識新註冊 | POST /auth/google | Google ID token |
| 讀取名單分類 | GET /categories | 可匿名 |
| 個人頁名單列表（含是否上鎖） | GET /:code/lists | optional auth |
| 看看大家在寫什麼 | GET /creator/topic-suggestions | 登入會員 |

舊 POST／PUT /lists 保留並行；上鎖設定使用 creator API。沒有 creator 集合 GET、密碼自訂／輪替、題目／回答刪除 API，也沒有新增設定 token／操作回執端點。

## 3. 回應位置與名額欄位

成功時外層 `code` 是字串 `"200"`，HTTP 也是 200。一般 GET 的名單直接在 `content`，**沒有 `content.list`**；前端取值依下表，不從後端 BO／DTO 型別名稱推測包裝。

| 回應 | 名單 ID | 方法 | 密碼／題目 ID | 分頁 |
| --- | --- | --- | --- | --- |
| POST／PATCH creator list | content.id | content.lock.method | 儲存結果不含，接著 GET creator list | 無 |
| GET creator list | content.listID | content.method | content.password.id／content.question.id | 無 |
| GET 一般 list | content.id | content.lock.method | content.lock.password.id／content.lock.question.id | 頂層 offset／limit／totalElements 是靈感分頁 |
| POST unlock | content.listID | 不回傳 | 不回傳 | 無 |
| POST increase-capacity | content.listID | 不回傳 | content.passwordID | 無 |
| GET questions／answers | 路徑 listId | 不回傳 | content 為陣列，每筆 id | 頂層 offset／limit／totalElements |
| POST answers/read | content.listID | 不回傳 | content.questionID | 無 |

### 名額

一般閱讀使用 `content.lock.password.capacity`；creator 使用 `content.password.capacity`／`content.question.capacity`；加額結果使用 `content.capacity`。欄位與型別相同：

| 欄位 | 型別／語意 |
| --- | --- |
| limitMode | limited／unlimited，唯一限制模式依據 |
| limitCount | number，總名額；unlimited 時不參與判斷 |
| usedCount | number，密碼永久占額帳號數／該題不同回答帳號數 |
| remainingCount | number 或 null；limited=總額−已占額，unlimited=null |
| isFull | boolean；limited 剩餘 0 名為 true，unlimited 永遠 false |

| 條件 | 提示 |
| --- | --- |
| isFull=true，remainingCount=0 | 已額滿 |
| remainingCount=1 或 2 | 即將額滿，可顯示剩餘 N 名 |
| remainingCount≥3 | 一般狀態 |

不另回 isAlmostFull／臨界狀態 enum，也不以 0／-1 表示不限。問答目前 unlimited，不顯示額滿提示。

`hasUsedCapacity` 是會員是否曾永久占額，放在 password 物件，與容量數值分開。已解鎖者不受滿額影響；曾占額但被 reset 的會員，即使 isFull=true 仍可驗密碼重新解鎖，前端不可將其表單一律停用。

## 4. 讀者流程與真實欄位形狀

1. 呼叫 `GET /lists/:id` 取得名單與 `content.access.canViewContent`。路徑的 `:id` 是名單 ID。
2. 需要登入時，保留原名單 ID，呼叫 `POST /auth/google`。登入或 onboarding 完成後，帶 access token 再呼叫 `GET /lists/:id`。
3. 如果已可讀，直接顯示內容。若仍需解鎖，依最新 `content.lock.method` 與版本 ID 呼叫 `POST /lists/:id/unlock`，解鎖成功後再用 `GET /lists/:id` 取得內容。

完整分支與時序見 [流程文件](frontend-flows.md#2-讀者登入與解鎖)。

**`GET /lists/01M6RWSXSWKACMFMCCY7PZNP08`** 回應片段。此名單使用密碼上鎖，讀者尚未解鎖。

```json
{
  "code": "200",
  "content": {
    "id": "01M6RWSXSWKACMFMCCY7PZNP08",
    "type": 1,
    "description": "",
    "externalLink": "",
    "ideas": [],
    "access": {"isOwner": false, "canViewContent": false},
    "lock": {
      "method": "password",
      "password": {
        "id": "01M6RWSXT0R9B8YH2K7J5V3N6Q",
        "capacity": {"limitMode":"limited","limitCount":10,"usedCount":8,"remainingCount":2,"isFull":false},
        "hasUsedCapacity": false
      },
      "question": null
    }
  }
}
```

**`POST /lists/01M6RWSXSWKACMFMCCY7PZNP08/unlock`** 密碼解鎖請求。從 `GET /lists/:id` 的 `content.lock.password.id` 取得 `passwordID`，密碼由讀者輸入。

```json
{
  "method": "password",
  "passwordID": "01M6RWSXT0R9B8YH2K7J5V3N6Q",
  "password": "Ab7Xk2Mn9Qp4"
}
```

**`GET /lists/:id`** 問答模式回應的 `content.lock` 片段。

```json
{
  "method": "question",
  "password": null,
  "question": {"id":"01M6RWNTZQWN3TJDPYGQJKBM07","question":"你最推薦哪一家咖啡店？"}
}
```

**`POST /lists/:id/unlock`** 問答解鎖請求。從 `GET /lists/:id` 的 `content.lock.question.id` 取得 `questionID`。

```json
{
  "method": "question",
  "questionID": "01M6RWNTZQWN3TJDPYGQJKBM07",
  "answer": "路易莎"
}
```

answer 去頭尾空白後須為 1～350 Unicode code point；前端可用 Array.from(answer.trim()).length 計數，不用 JavaScript 字串 .length 代替。問答沒有標準答案與審核。

**`POST /lists/:id/unlock`** 成功回應。密碼與問答共用此回應格式。

```json
{"code":"200","message":"Success","content":{"listID":"01M6RWSXSWKACMFMCCY7PZNP08","access":{"isOwner":false,"canViewContent":true}}}
```

接著呼叫 `GET /lists/:id` 取得內容。此路由即使 caller 是 owner 也不回明碼密碼或私人回答。需解鎖時 ideas=[]、介紹與外連清空，已可讀時 lock.password／question=null。私人名單對非 owner 回 403。

## 5. 創作者建立／編輯流程

建立 password：

```json
{"title":"咖啡口袋名單","type":1,"lock":{"method":"password"}}
```

建立 question：

```json
{"title":"咖啡口袋名單","lock":{"method":"question","question":"你最推薦哪一家咖啡店？"}}
```

| body 欄位 | POST 建立 | PATCH 更新 |
| --- | --- | --- |
| title | 必填，trim 後 1～100 code point | 省略／null 不改；提供仍須符合長度 |
| categoryID | 省略／null 使用啟用中的「其他靈感」；提供須為啟用分類 | 省略／null 不改；提供須為啟用分類 |
| type | 省略／null 預設 1；可用 1／2 | 省略／null 不改；可用 1／2 |
| description | 省略為空，最多 500 code point | 省略／null 不改，空字串清空 |
| externalLink | 省略為空，最多 255 bytes | 省略／null 不改，空字串清空 |
| coverImage | 空值或 Base64；不能用外部 URL 建立圖片 | 省略／null 不改，空字串清空，Base64 換圖；URL 輸入視為沿用原圖，不會改綁 URL |
| lock | 省略／null 為 none | 省略／null 不改 |
| lock.method | 有 lock 時必填 | 有 lock 時必填 |
| lock.question | question 方法首次必填，trim 後 1～60 code point | question 方法可省略沿用；首次啟用且無保留題目時必填 |
| lock.resetReadPermissions | 不使用 | 有 lock 時必填 boolean，false 也要明確傳 |

建立至少需要有效標題。type 省略或 null 預設 1，lock 省略或 null 為 none。title 最多 100 code point、description 最多 500、externalLink 最多 255 bytes；圖片輸入沿用既有契約。密碼由系統產生，首次 10 名，不能自訂。

成功建立／更新的 content 欄位為 id、categoryID、type、title、description、coverImage、externalLink、lock.method 與 password，不包含 editToken。**目前使用密碼上鎖時，password 回傳 {id,status,password,capacity}（與 creator GET 的 content.password 同形狀），儲存成功畫面可直接顯示密碼；其他方法為 null。**（2026-12-05 依前端需求調整，原本不回密碼。）完整編輯表單、question 與 answerSummary 仍呼叫 GET /creator/lists/:listId。

儲存成功回應範例（POST／PATCH 相同形狀）：

```json
{
  "code": "200",
  "message": "Success",
  "content": {
    "id": "01M6RWSXSWKACMFMCCY7PZNP08",
    "categoryID": 16,
    "type": 1,
    "title": "咖啡口袋名單",
    "description": "",
    "coverImage": "",
    "externalLink": "",
    "lock": {"method": "password"},
    "password": {
      "id": "01M6RWSXSWKACMFMCCY7PZNP0A",
      "status": "active",
      "password": "Ab7Xk2Mn9Qp4",
      "capacity": {"limitMode": "limited", "limitCount": 10, "usedCount": 0, "remainingCount": 10, "isFull": false}
    }
  }
}
```

method 為 none／question 時 `"password": null`。

接著 GET creator list 的完整 content 範例：

```json
{
  "listID": "01M6RWSXSWKACMFMCCY7PZNP08",
  "categoryID": 16,
  "type": 1,
  "method": "password",
  "title": "咖啡口袋名單",
  "description": "",
  "coverImage": "",
  "externalLink": "",
  "password": {
    "id": "01M6RWSXT0R9B8YH2K7J5V3N6Q",
    "status": "active",
    "password": "Ab7Xk2Mn9Qp4",
    "capacity": {"limitMode":"limited","limitCount":10,"usedCount":8,"remainingCount":2,"isFull":false}
  },
  "question": null,
  "answerSummary": {"totalCount":0,"unreadCount":0}
}
```

creator GET 的 password／question 是保留的設定，可能兩者都有值；是否正在使用一律看 `content.method`。例如 method=none 仍可回 status=active 的舊密碼。這與一般 GET 僅提供當下所需表單不同。


編輯範例（PATCH /creator/lists/:listId）：

```json
{
  "title": "更新後名單",
  "lock": {
    "method": "question",
    "question": "你喜歡哪一種咖啡？",
    "resetReadPermissions": false
  }
}
```

- PATCH 省略或 null 的 optional 欄位不改；空字串清空可清除欄位，但 title 不可空白。只改標題不需附 lock。
- 提供 lock 時，method 與 resetReadPermissions 必須提供；question 只有 question 方法可帶，最多 60 code point。已有 active 題目可省略文字沿用，首次必填；文字改變新增版本，不刪舊回答。
- 不使用 editToken，最後成功儲存的欄位為準。不同分頁最後送出的 title 會覆蓋先前 title，但沒有提供的欄位維持當下資料。

`resetReadPermissions` 的意思：

| 值 | 行為 |
| --- | --- |
| false | 保留這份名單所有讀者已取得的解鎖資格 |
| true | 撤銷這份名單所有讀者現有資格，讓讀者重新解鎖 |

reset 不刪歷史回答／題目／密碼，不清永久占額；原占額者重新驗密碼不重扣額。換題／換方法本身不撤銷資格，只有 true 才撤銷。重複送出 true 會再次撤銷期間新取得的資格，失敗時先回讀確認，不自動重送。

## 6. 創作者名額／回答管理流程

| 操作 | 呼叫順序 |
| --- | --- |
| 查看密碼／名額 | GET creator list → content.password.id／password／capacity |
| 加 10 名 | GET creator list → POST passwords/:passwordId/increase-capacity，body={expectedLimitCount:目前上限} → GET 回讀 |
| 看題目歷史 | GET creator list/questions；active／inactive 題都保留 |
| 進入單題回答 | 選 questionID → POST questions/:questionId/answers/read，無 body → GET 同題 answers |

加額只接受目前 active、limited、已額滿且 expectedLimitCount 相符的密碼版本，固定 +10。相同舊上限再次送出回 409 CAPACITY_CONFLICT，不再次加額，也不回放原成功結果。密碼、版本、usedCount 與已取得資格不變。

題目／回答分頁使用 offset（預設 0）與 limit（預設 20，1～100），回應 content=[]、頂層 offset／limit／totalElements。GET 不清未讀；read 以後端處理當下作為該題所有分頁的已讀界線，其他題目不變。再次呼叫 read 會推進時間，可能把期間新增回答標已讀。

回答包含 id、answer、createdAt 與 user 公開欄位 id／displayName／userCode／profileImage／isFollowing。回答不因會員查無資料而消失；既有 fallback 為「已刪除會員」、原 ID 與其餘空白／false。本版不新增帳號刪除功能。

### 加額與回答回應範例

加額 request body：

```json
{"expectedLimitCount":10}
```

已使用 10／10 名時，加額成功：

```json
{"code":"200","message":"Success","content":{"listID":"01M6RWSXSWKACMFMCCY7PZNP08","passwordID":"01M6RWSXT0R9B8YH2K7J5V3N6Q","capacity":{"limitMode":"limited","limitCount":20,"usedCount":10,"remainingCount":10,"isFull":false}}}
```

GET questions?offset=0&limit=20：

```json
{"code":"200","message":"Success","content":[{"id":"01M6RWNTZQWN3TJDPYGQJKBM07","status":"active","question":"你最推薦哪一家咖啡店？","answerCount":1,"createdAt":"2026-11-21T02:00:00Z"}],"offset":0,"limit":20,"totalElements":1}
```

POST questions/:questionId/answers/read，**不送 body**，成功：

```json
{"code":"200","message":"Success","content":{"listID":"01M6RWSXSWKACMFMCCY7PZNP08","questionID":"01M6RWNTZQWN3TJDPYGQJKBM07","markedAt":"2026-11-21T03:00:00Z"}}
```

接著 GET 同題 answers?offset=0&limit=20：

```json
{"code":"200","message":"Success","content":[{"id":"01M6RXNTZQWN3TJDPYGQJKBM08","answer":"路易莎","user":{"id":101,"displayName":"範例讀者","userCode":"user_example","profileImage":"","isFollowing":false},"createdAt":"2026-11-21T02:30:00Z"}],"offset":0,"limit":20,"totalElements":1}
```

兩個歷史列表依 createdAt DESC、id DESC 排序；沒資料 content=[]、totalElements=0。answerCount／answerSummary 是回答筆數，question.capacity.usedCount 是不同回答帳號數，重答時不一定相等。完整關係見 [欄位關聯](frontend-flows.md#1-欄位關聯與-id-來源)。

## 7. 新註冊旗標

從名單頁完成登入後，`content.isNewUser === true` 時進入 onboarding。保留原名單 ID，返回時帶新的 access token 重新讀取名單。登入 request／response 與旗標語意見 [Auth 前端串接](../auth/frontend-integration.md#google-登入)。

## 8. 錯誤與失敗後操作

以下結構適用新增 creator／unlock API 的業務錯誤。**一般 GET /lists/:id 仍保留部分舊錯誤格式**：私人名單回 403，但不保證 error.code=FORBIDDEN；其 binding／內部錯誤也可能沿用原格式。認證 middleware 的 401 同樣先看 HTTP status，不要對所有路由直接讀 error.code。

新增流程錯誤範例：

```json
{"code":"409","message":"Reload list before unlocking","content":null,"error":{"code":"LOCK_STATE_CHANGED","message":"Reload list before unlocking"}}
```

| HTTP | error.code／情境 | 處理 |
| --- | --- | --- |
| 400 | INVALID_REQUEST：必填／型別／enum／字數／分頁錯誤、混用解鎖欄位 | 修正輸入 |
| 401 | 既有認證錯誤格式 | 重新登入，不能假設相同 error.code 結構 |
| 403 | FORBIDDEN／INVALID_PASSWORD／PUBLISH_LIMIT_EXCEEDED | 權限、密碼或發布額度處理 |
| 404 | RESOURCE_NOT_FOUND | 資源不存在或歷史子資源不屬該名單 |
| 409 | LOCK_STATE_CHANGED | 方法／版本已改，重新 GET 後顯示新表單 |
| 409 | CAPACITY_FULL | 從未占額的新會員遇額滿 |
| 409 | CAPACITY_CONFLICT | 加額前置條件不符，重讀容量 |
| 500 | INTERNAL_ERROR | 其他內部錯誤，需後端 log 定位 |

不再回 EDIT_CONFLICT、IDEMPOTENCY_KEY_REUSED 或 OPERATION_EXPIRED。owner／有效資格者不重驗密碼或重扣額；題目被正常取代／方法改變後用舊 ID 解鎖回 LOCK_STATE_CHANGED，DB 缺少必要 active 設定則是內部錯誤。

timeout／斷線／500 不能證明交易沒有提交：建立先查本人列表，編輯／加額查 creator 設定，解鎖查一般閱讀結果，再決定重新送出。建立重送可能產生第二份；按鈕防連點不等於後端去重，不加自動重試迴圈。

## 8.1 個人頁名單列表的上鎖欄位

**`GET /:code/lists`** 每筆名單新增 `lock.method`，值與 `GET /lists/:id` 的 `content.lock.method` 相同：`none` 未上鎖、`password` 密碼、`question` 問答。下方是回應片段。

```json
{"code":"200","message":"Success","content":[{"id":"01M6RWSXSWKACMFMCCY7PZNP08","title":"範例名單","description":"","coverImage":"","type":1,"lock":{"method":"password"}}],"offset":0,"limit":10,"totalElements":1}
```

- `lock.method !== "none"` 時顯示上鎖標示。這是名單的設定，owner 或已解鎖的讀者看到的值也相同；本次能否閱讀仍看 `GET /lists/:id` 的 `access.canViewContent`。
- `type` 是公開／隱藏，與上鎖無關。
- 列表的 `lock` 只有 `method`，不含密碼、題目、回答或解鎖用 ID。
- 舊 `GET /lists?userID=` 未加此欄位。

## 9. 版本與驗證邊界

本文件以本機本輪程式為準，不表示 dev 已部署。既有 dev「建立上鎖名單 500」仍待後端 runtime log 確認；前端保留 HTTP status、error.code 與發生時間提供後端定位，請勿附登入 token／實際密碼。部署配置見 [後端 API 設計](../../../.spec/2026-10-15--v0-6-list-unlock/system-design/api.md#13-配置與歷史範例)。

可重跑的流程見 [Go Flow](../../../tests/regression/flows.md)；歷史 mock-api.http／testdata 固定 token 不能作為新版本契約。舊報告只代表當時版本，最新驗證以 progress.md 為準。

## 10. 名單分類與主題建議

**`GET /categories`** 取得可選的分類，可匿名呼叫。依回應順序顯示，前端用 `name` 翻譯顯示文字。`GET /discovery/latest-list-groups` 使用同一組英文鍵分組。下方是回應片段，ID 為示例。

```json
{"code":"200","message":"Success","content":[{"id":16,"name":"other_inspiration"}]}
```

| `name` | 顯示文字 |
| --- | --- |
| `career_growth` | 工作成長 |
| `personal_finance` | 理財小技 |
| `lifestyle` | 生活風格 |
| `mind_body_training` | 身心訓練 |
| `food_travel` | 吃喝旅行 |
| `culture_trends` | 文化潮流 |
| `other_inspiration` | 其他靈感 |

上表即顯示順序（2026-12-15 調整，套用 `V0.1.14_03` 後生效），分類 `id` 不變。

`GET /discovery/latest-list-groups` 的 `content` 是以英文鍵為 key 的物件，**不帶順序**，首頁區塊順序請依 `GET /categories`。每類最多 15 筆，只含公開且至少有一個靈感的名單；沒有符合的名單時該分類回 `[]`。回應有 60 秒快取，名單換分類等變更最慢約一分鐘後出現。

分類換版後重新載入選項，建立或編輯時使用 API 回傳的數字 `id`。送已退役或不存在的 `categoryID` 時，`POST /creator/lists` 與 `PATCH /creator/lists/:listId` 回 `400 INVALID_REQUEST`，舊 `POST /lists` 與 `PUT /lists/:id` 回 `400`，訊息為 `Invalid list category`。舊 `POST /lists` 仍須帶分類，編輯省略分類時沿用原值。

舊 `POST /lists` 與 `PUT /lists/:id` 遇到內部錯誤時回 HTTP `500`，`message` 分別為 `Failed to create list` 和 `Failed to update list`，`content` 為 `null`。原始錯誤記在後端 log。

**`GET /creator/topic-suggestions`** 取得「看看大家在寫什麼…」的九筆主題建議。帶 `Authorization: Bearer <accessToken>`，沒有查詢參數或 request body。下方是回應片段。

```json
{
  "code": "200",
  "message": "Success",
  "content": [
    {
      "title": "讓我工作快一點的小技巧",
      "description": "推薦記錄：工作流程心法、效率的新方法、好用 AI 工具"
    }
  ]
}
```

按陣列順序呈現標題及說明。新版後端部署前，先套用分類 migration，讓 `GET /categories` 可依資料庫順序回傳。詳見 [0.6.50 設計](../../../.spec/2026-10-15--v0-6-list-unlock/system-design/list-categories-v0650.md)。
