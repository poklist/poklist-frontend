import { getLocalDateParts } from '@/lib/time';
import { Trans } from '@lingui/macro';
import React from 'react';

interface LocalDateProps {
  // BE 時間字串（ISO 8601 或 PostgreSQL 格式，見 getLocalDateParts）
  value: string;
  className?: string;
}

// 以使用者當地時區顯示「YYYY 年 M 月 D 日」。無法解析時不顯示。
// 注意：server 與瀏覽器時區不同時日期可能差一天，SSR 頁面使用會造成 hydration mismatch，
// 只用在 client 端渲染的內容
const LocalDate: React.FC<LocalDateProps> = ({ value, className }) => {
  const parts = getLocalDateParts(value);
  if (!parts) return null;
  const { year, month, day } = parts;
  return (
    <time dateTime={value} className={className}>
      <Trans>
        {year} 年 {month} 月 {day} 日
      </Trans>
    </time>
  );
};

export default LocalDate;
