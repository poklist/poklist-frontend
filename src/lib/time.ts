import moment from 'moment';

// FUTURE: be aware of the future i18n support
export const getFormattedTime = (inputTime: string | Date, locale: string) => {
  let time: Date;
  if (!(inputTime instanceof Date)) {
    time = moment(inputTime, 'YYYY-MM-DD HH:mm:ss.SSSSS Z').toDate();
  } else {
    time = inputTime;
  }
  const dateFormat: Intl.DateTimeFormatOptions = {
    month: 'long',
    day: 'numeric',
  };
  if (time.getFullYear() !== new Date().getFullYear()) {
    dateFormat.year = 'numeric';
  }
  return time.toLocaleDateString(locale, dateFormat);
};

export const parsePostgresDate = (dateStr: string): Date | null => {
  const date = moment(dateStr, 'YYYY-MM-DD HH:mm:ss.SSSSS Z').toDate();
  return isNaN(date.getTime()) ? null : date;
};

export interface DateParts {
  year: number;
  // 1～12
  month: number;
  day: number;
}

// BE 時間字串轉成使用者當地時區的年月日，文字由元件用 Lingui 組（components/LocalDate）。
// 解析用 parsePostgresDate：creator API 的 ISO 8601（例 2026-11-24T09:50:05.002918Z）
// 和 GET /lists/:id 的 PostgreSQL 格式（例 2026-11-24 09:50:05.002918 +0000 UTC）都可以。
// 它是寬鬆解析，格式怪異的字串可能被猜成某個日期；完全無法解析時回傳 null
export const getLocalDateParts = (time: string): DateParts | null => {
  const date = parsePostgresDate(time);
  if (!date) return null;
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
  };
};

export const toBackendTimestamp = (date: Date): string => {
  const [main, ms = ''] = date
    .toISOString()
    .replace('T', ' ')
    .replace('Z', '')
    .split('.');
  return `${main}.${ms.padEnd(6, '0')} +0000 UTC`;
};
