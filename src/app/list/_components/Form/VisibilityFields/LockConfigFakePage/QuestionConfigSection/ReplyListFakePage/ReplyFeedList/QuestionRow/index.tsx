import LocalDate from '@/components/LocalDate';
import { LockQuestion } from '@/hooks/api/lists/replyFeed';
import { Trans } from '@lingui/macro';
import React from 'react';

interface QuestionRowProps {
  question: LockQuestion;
}

const QuestionRow: React.FC<QuestionRowProps> = ({ question }) => (
  <div
    data-testid="reply-question"
    data-question-id={question.id}
    className="flex flex-col gap-2.5 break-words border-t border-black-text-01 bg-yellow-bright-01 p-4 text-t2 font-semibold text-black-text-01"
  >
    <Trans>問題：</Trans>
    <div className="text-h2">{question.question}</div>
    <LocalDate value={question.createdAt} className="font-normal" />
  </div>
);

export default QuestionRow;
