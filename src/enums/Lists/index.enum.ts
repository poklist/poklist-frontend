export enum Category {
  OTHERS = 1,
  LIFESTYLE = 26, // 2
  FOOD = 3,
  CULTURE = 4,
  TRAVELING = 5,
  ENTERTAINMENT = 6,
  TECHNOLOGY = 7,
  GROWTH = 8,
  HEALTH = 9,
  CAREER_GROWTH = 22,
  PERSONAL_FINANCE = 23,
  MIND_BODY_TRAINING = 24,
  CULTURE_TRENDS = 25,
  FOOD_TRAVEL = 27,
  OTHER_INSPIRATION = 28,
}

export enum ListType {
  PUBLIC = 1,
  PRIVATE = 2,
}

export enum ListLockMethod {
  NONE = 'none',
  PASSWORD = 'password',
  QUESTION = 'question',
}

export enum LockConfigStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

// BE §3：名額限制模式；判斷不限人數只看這個，不看 limitCount／remainingCount
export enum CapacityLimitMode {
  LIMITED = 'limited',
  UNLIMITED = 'unlimited',
}

// creator／unlock API 錯誤回應的 error.code（docs/api/2026-11-21-integration-list.md §8）。
// 一般 GET /lists/:id 與 401 不保證有 error.code，要先看 HTTP status
export enum ListApiErrorCode {
  INVALID_REQUEST = 'INVALID_REQUEST',
  FORBIDDEN = 'FORBIDDEN',
  INVALID_PASSWORD = 'INVALID_PASSWORD',
  PUBLISH_LIMIT_EXCEEDED = 'PUBLISH_LIMIT_EXCEEDED',
  RESOURCE_NOT_FOUND = 'RESOURCE_NOT_FOUND',
  LOCK_STATE_CHANGED = 'LOCK_STATE_CHANGED',
  CAPACITY_FULL = 'CAPACITY_FULL',
  CAPACITY_CONFLICT = 'CAPACITY_CONFLICT',
  LOCK_NOT_CONFIGURED = 'LOCK_NOT_CONFIGURED',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
}
