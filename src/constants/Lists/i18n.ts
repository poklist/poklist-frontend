import { Category } from '@/enums/Lists/index.enum';
import { msg } from '@lingui/macro';

export const CategoriesI18n: Record<number, { id: string }> = {
  [Category.LIFESTYLE]: msg`生活風格`,
  [Category.FOOD]: msg`美食`,
  [Category.TRAVELING]: msg`旅遊`,
  [Category.FOOD_TRAVEL]: msg`吃喝旅行`,
  [Category.CULTURE]: msg`文化`,
  [Category.ENTERTAINMENT]: msg`娛樂`,
  [Category.CULTURE_TRENDS]: msg`文化潮流`,
  [Category.TECHNOLOGY]: msg`數位科技`,
  [Category.CAREER_GROWTH]: msg`工作成長`,
  [Category.GROWTH]: msg`個人成長`,
  [Category.HEALTH]: msg`健康與健身`,
  [Category.MIND_BODY_TRAINING]: msg`身心訓練`,
  [Category.PERSONAL_FINANCE]: msg`理財小技`,
  [Category.OTHERS]: msg`其他`,
  [Category.OTHER_INSPIRATION]: msg`其他靈感`,
};
