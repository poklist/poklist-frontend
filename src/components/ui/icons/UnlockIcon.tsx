import { SVGProps } from 'react';

const IconUnlock = (props: SVGProps<SVGSVGElement>) => {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d="M13.5 0C15.9853 0 18 2.01472 18 4.5V7.25C18 7.66421 17.6642 8 17.25 8C16.8358 8 16.5 7.66421 16.5 7.25V4.5C16.5 2.84315 15.1569 1.5 13.5 1.5C11.8431 1.5 10.5 2.84315 10.5 4.5V8H12C13.1046 8 14 8.89543 14 10V16C14 17.1046 13.1046 18 12 18H2C0.895431 18 0 17.1046 0 16V10C0 8.89543 0.895431 8 2 8H9V4.5C9 2.01472 11.0147 0 13.5 0Z"
        fill="currentColor"
      />
    </svg>
  );
};

export default IconUnlock;
