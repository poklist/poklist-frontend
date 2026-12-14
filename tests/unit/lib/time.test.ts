import { getLocalDateParts } from '@/lib/time';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// 年月日依使用者當地時區，固定成台灣時區（UTC+8）讓結果可預期
beforeAll(() => {
  vi.stubEnv('TZ', 'Asia/Taipei');
});
afterAll(() => {
  vi.unstubAllEnvs();
});

describe('getLocalDateParts', () => {
  it('解析 BE 的 ISO 8601（6 位小數秒）', () => {
    expect(getLocalDateParts('2026-11-24T09:50:05.002918Z')).toEqual({
      year: 2026,
      month: 11,
      day: 24,
    });
  });

  it('沒有小數秒', () => {
    expect(getLocalDateParts('2026-11-21T02:00:00Z')).toEqual({
      year: 2026,
      month: 11,
      day: 21,
    });
  });

  it('UTC 換算成當地時區後跨日', () => {
    expect(getLocalDateParts('2026-11-24T20:00:00Z')).toEqual({
      year: 2026,
      month: 11,
      day: 25,
    });
  });

  it('跨年，月份從 1 開始', () => {
    expect(getLocalDateParts('2026-12-31T16:00:00.000Z')).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });

  it('也支援 PostgreSQL 格式（GET /lists/:id）', () => {
    expect(getLocalDateParts('2026-11-24 20:00:00.002918 +0000 UTC')).toEqual({
      year: 2026,
      month: 11,
      day: 25,
    });
  });

  it('無法解析時回傳 null', () => {
    expect(getLocalDateParts('')).toBeNull();
    expect(getLocalDateParts('not a date')).toBeNull();
  });
});
