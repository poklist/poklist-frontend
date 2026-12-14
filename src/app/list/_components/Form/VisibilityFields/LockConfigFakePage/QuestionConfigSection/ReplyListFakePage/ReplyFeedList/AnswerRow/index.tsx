import FollowButton from '@/components/FollowButton';
import LocalDate from '@/components/LocalDate';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ErrorPageReason } from '@/constants/routes';
import { QuestionAnswer } from '@/hooks/api/lists/replyFeed';
import useStrictNavigateNext from '@/hooks/useStrictNavigateNext';
import React from 'react';

interface AnswerRowProps {
  answer: QuestionAnswer;
}

const AnswerRow: React.FC<AnswerRowProps> = ({ answer }) => {
  const navigateTo = useStrictNavigateNext();

  return (
    <div
      data-testid="reply-answer"
      data-answer-id={answer.id}
      className="flex flex-col gap-2.5 border-b border-t border-gray-08 bg-white p-4"
    >
      <div className="flex items-center justify-between text-t3 font-semibold text-black-text-01">
        {/* 已刪除會員的 userCode 是空字串，導向錯誤頁 */}
        <div
          data-testid="reply-answer-user"
          onClick={() =>
            answer.user.userCode
              ? navigateTo.user(answer.user.userCode)
              : navigateTo.error(ErrorPageReason.DELETED_USER)
          }
          className="flex items-center gap-2"
        >
          <Avatar className="h-12 w-12 border border-black-text-01">
            <AvatarImage
              src={answer.user.profileImage || undefined}
              alt={`${answer.user.displayName} profile image`}
            />
            <AvatarFallback>{answer.user.displayName[0]}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col text-t1 font-semibold text-black-tint-04">
            <div className="text-black-text-01">{answer.user.displayName}</div>
            {answer.user.userCode && (
              <div data-testid="reply-answer-user-code">
                @{answer.user.userCode}
              </div>
            )}
          </div>
        </div>
        <FollowButton targetUser={answer.user} />
      </div>
      <div className="flex flex-col gap-2 whitespace-pre-wrap break-words text-t1 text-black-05">
        {answer.answer}
        <LocalDate
          value={answer.createdAt}
          className="text-end text-t2 text-gray-09"
        />
      </div>
    </div>
  );
};

export default AnswerRow;
