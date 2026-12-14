import { useFakePage } from '@/components/FakePage/useFakePage';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import IconLeftArrowThin from '@/components/ui/icons/LeftArrowThinIcon';
import { useReplyFeed } from '@/hooks/api/lists/useReplyFeed';
import { Trans } from '@lingui/macro';
import dynamic from 'next/dynamic';
import React, { useEffect, useState } from 'react';

// virtual list 只在瀏覽器載入（原因見 ReplyFeedList）
const ReplyFeedList = dynamic(
  () =>
    import('@/app/list/_components/Form/VisibilityFields/LockConfigFakePage/QuestionConfigSection/ReplyListFakePage/ReplyFeedList'),
  { ssr: false }
);

interface ReplyListFakePageProps {
  listID: string;
}

const ReplyListFakePage: React.FC<ReplyListFakePageProps> = ({
  listID,
}: ReplyListFakePageProps) => {
  const { isOpen, closeFakePage } = useFakePage();
  const open = isOpen('replyList');

  // feed 含題目歷史（新到舊，含換掉的舊題目 inactive）與每題回答，全部列出
  const {
    data: items,
    markQuestionRead,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useReplyFeed({ listID, enabled: open });
  const questions = items?.find((item) => item.kind === 'question');
  const questionsData =
    questions?.kind === 'question' ? questions.question : undefined;
  // TODO: 標題要算全部題目的回覆數，等 BE 補欄位後改。暫時只算第一題（目前題目）
  const answerTotal = questionsData?.answerCount ?? 0;
  // 建立名單（沒有 listID）一定沒有回覆。編輯時等所有題目都載入後仍沒有任何回答才算空
  const isEmpty =
    !listID ||
    (items !== undefined &&
      !hasNextPage &&
      !items.some((item) => item.kind === 'answer'));

  // 暫時在打開時標記目前題目已讀；之後改為題目出現在畫面時呼叫 markQuestionRead。
  // 同一次打開同一題只送一次（hook 內去重，也擋 Strict Mode 重複執行）
  const activeQuestionID = questionsData?.id;
  useEffect(() => {
    if (open && activeQuestionID) markQuestionRead(activeQuestionID);
  }, [open, activeQuestionID, markQuestionRead]);

  const loadMore = () => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  };

  // onBottom 只在捲動時觸發。內容撐不滿捲動區時不會捲動，所以要自己接著抓下一頁
  // 抓失敗就停，否則每次失敗都會再觸發這個 effect，一直重打 API
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!scroller || !hasNextPage || isFetchingNextPage) return;
    if (isFetchNextPageError) return;
    // 等 VirtualList 把新項目畫上去再量高度
    const frame = requestAnimationFrame(() => {
      if (scroller.scrollHeight <= scroller.clientHeight) void fetchNextPage();
    });
    return () => cancelAnimationFrame(frame);
  }, [
    scroller,
    items,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  ]);

  const onClosePage = () => {
    closeFakePage('replyList');
  };

  return (
    <Dialog open={open} onOpenChange={onClosePage}>
      <DialogContent
        aria-describedby={undefined}
        className="flex h-dvh w-full items-center border-0 bg-transparent p-0"
      >
        <div className="z-20 flex h-full w-full flex-col items-center bg-gray-note-05 pt-10 md:max-w-mobile-max">
          <div className="fixed top-0 z-10 flex h-14 w-full justify-between overflow-hidden border-b border-b-note-gray-06 bg-white px-4 py-2">
            <div className="flex flex-1 items-center justify-between gap-1 font-bold">
              <div
                onClick={() => onClosePage()}
                data-testid="reply-list-back"
                aria-label="Previous"
                className="flex items-center justify-between gap-5 pl-4 text-h2 font-bold text-black-text-01"
              >
                <IconLeftArrowThin width={7.5} height={15} />
                <Trans>收到 {answerTotal} 則回覆</Trans>
              </div>
            </div>
          </div>
          {isEmpty ? (
            <div className="mx-auto mt-10 flex w-60 flex-col justify-center gap-6 px-4 pt-4 text-center text-t1 text-black-gray-03">
              <div className="">
                <Trans>尚無回覆</Trans>
              </div>
              <Trans>
                分享名單截圖在你的社群限動上，幫助更多人知道這份好名單！
              </Trans>
            </div>
          ) : (
            <div
              ref={setScroller}
              data-testid="reply-list-scroller"
              className="min-h-0 w-full flex-1 overflow-y-auto pt-4"
            >
              {scroller && items && (
                <ReplyFeedList
                  items={items}
                  scroller={scroller}
                  hasNextPage={hasNextPage}
                  onBottom={loadMore}
                />
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default ReplyListFakePage;
