import AnswerRow from '@/app/list/_components/Form/VisibilityFields/LockConfigFakePage/QuestionConfigSection/ReplyListFakePage/ReplyFeedList/AnswerRow';
import QuestionRow from '@/app/list/_components/Form/VisibilityFields/LockConfigFakePage/QuestionConfigSection/ReplyListFakePage/ReplyFeedList/QuestionRow';
import { ReplyFeedItem } from '@/hooks/api/lists/replyFeed';
import { Loader2 } from 'lucide-react';
import React from 'react';
import VirtualList from 'react-virtual-sortable';

// react-virtual-sortable（sortable-dnd）載入時就讀 document，
// 所以這個元件只能用 next/dynamic（ssr: false）載入，否則 /list/create 預渲染會失敗
interface ReplyFeedListProps {
  items: ReplyFeedItem[];
  scroller: HTMLElement;
  hasNextPage: boolean;
  onBottom: () => void;
}

const ReplyFeedList: React.FC<ReplyFeedListProps> = ({
  items,
  scroller,
  hasNextPage,
  onBottom,
}) => (
  <VirtualList
    dataKey="key"
    dataSource={items}
    scroller={scroller}
    sortable={false}
    onBottom={onBottom}
    footer={hasNextPage ? <LoadingFooter /> : null}
  >
    {(item: ReplyFeedItem, _index, dataKey) => (
      <div key={dataKey}>
        {item.kind === 'question' ? (
          <QuestionRow question={item.question} />
        ) : (
          <AnswerRow answer={item.answer} />
        )}
      </div>
    )}
  </VirtualList>
);

const LoadingFooter: React.FC = () => (
  <div className="my-2 flex items-center justify-center">
    <Loader2 className="motion-safe:animate-spin" />
  </div>
);

export default ReplyFeedList;
