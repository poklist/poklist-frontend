# 會員登入與登出的前端串接

更新：2026-11-21。以下依本機 Auth handler 和 DTO 整理。`isNewUser` 已有離線回應契約測試，真實 Google 登入及目標環境的部署版本仍待驗證。會員識別與資料規則見 [會員與登入](domain-model.md)。

## Google 登入

`POST /auth/google` 接受 Google 登入取得的 ID token，使用 `Content-Type: application/json`。此端點可在尚未取得 Poklist 登入憑證時呼叫。

```json
{
  "idToken": "example-google-id-token"
}
```

成功為 HTTP 200。新註冊的回應範例使用示意資料。

```json
{
  "code": "200",
  "message": "Successfully logged in",
  "content": {
    "isNewUser": true,
    "accessToken": "example-poklist-access-token",
    "user": {
      "id": 101,
      "displayName": "範例會員",
      "email": "reader@example.com",
      "userCode": "user_example",
      "bio": "",
      "listCount": 0,
      "followerCount": 0,
      "followingCount": 0,
      "socialLinks": {},
      "profileImage": ""
    }
  }
}
```

| 欄位 | 型別 | 前端用途 |
| --- | --- | --- |
| `content.isNewUser` | boolean | 本次登入建立會員回 `true`，既有會員登入回 `false`。新版兩種結果都會有此欄位 |
| `content.accessToken` | string | 按既有方式保存，呼叫需要登入的 API 時帶 `Authorization: Bearer <accessToken>` |
| `content.user` | object | 登入會員資料。既有欄位保留，`id` 及三個 count 為數字，`socialLinks` 為物件 |

來源：[Auth handler](../../../internal/controllers/portal/rest/user/ctrl_auth.go)、[Auth DTO](../../../internal/controllers/portal/rest/user/ctrl_auth_dto.go)、[Google 登入 UC](../../../internal/core/usecase/user/auth/uc_google_login.go)。

## 新註冊與 onboarding

1. 登入成功後先儲存 `accessToken` 與會員資料。
2. `content.isNewUser === true` 時開啟前端 onboarding。`false` 時接回既有登入後流程。若串接到尚未包含此欄位的環境，沿用既有登入後流程。
3. 如果登入由名單頁觸發，保留原 `listID`。登入或 onboarding 結束後，帶新的 Bearer token 重取 `GET /lists/:id`，以最新的 `content.access.canViewContent` 判斷顯示內容或解鎖表單。詳見 [讀者登入與解鎖](../list/frontend-flows.md#2-讀者登入與解鎖)。

`isNewUser` 是當次登入的註冊結果。會員下次再登入會回 `false`，即使上次沒有完成 onboarding。個人資料是否已填寫及 onboarding 進度沒有相應的後端旗標。

## 登出

`POST /logout` 使用 `Authorization: Bearer <accessToken>`，無 request body。成功時清除前端 session 與登入後的會員狀態。

```json
{
  "code": "200",
  "message": "Successfully logged out",
  "content": null
}
```

## 錯誤處理

| 操作 | HTTP | 前端處理 |
| --- | --- | --- |
| 登入 | 400 | 登入請求或資料轉換失敗，確認輸入與回應處理 |
| 登入 | 404 或 500 | 登入失敗，保留登入畫面。現有 handler 的部分內部錯誤會以 HTTP 404 帶 body `code: "500"` |
| 登出 | 401 | 登入憑證無效或已過期，清除本地登入狀態 |
| 登出 | 500 | 伺服器登出失敗，呈現失敗狀態 |

前端先讀 HTTP status 判斷成功或失敗。Auth 沿用既有錯誤格式，各分支的 `error` 形狀可能不同。
