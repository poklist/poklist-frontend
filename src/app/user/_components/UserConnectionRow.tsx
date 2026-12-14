import { GetFollowersResponse } from '@/api/query/followers';
import FollowButton from '@/components/FollowButton';
import useStrictNavigateNext from '@/hooks/useStrictNavigateNext';
import { SocialLink } from '@/types/Relation';
import Image from 'next/image';

export interface UserConnectionRowProps {
  follower: GetFollowersResponse['content'][number] | SocialLink;
  callback: () => void;
}

const UserConnectionRow = ({ follower, callback }: UserConnectionRowProps) => {
  const navigateTo = useStrictNavigateNext();
  return (
    <div className="mx-4 flex justify-between" key={follower.userCode}>
      <div
        onClick={() => {
          navigateTo.user(follower.userCode);
          callback();
        }}
        className="flex items-center gap-2"
      >
        <Image
          priority={true}
          src={follower.profileImage || ''}
          width={48}
          height={48}
          alt={`icon-${follower.displayName}`}
          className="rounded-full border border-black-text-01"
        />
        <div className="text-t1 font-semibold">
          {follower.displayName}
          <div className="text-black-tint-04">@{follower.userCode}</div>
        </div>
      </div>
      <FollowButton targetUser={follower} />
    </div>
  );
};

export default UserConnectionRow;
