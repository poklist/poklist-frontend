'use client';

import { Divider } from '@/app/official/_components/Divider';
import { FeatureSection } from '@/app/official/_components/FeatureSection';
import { Footer } from '@/app/official/_components/Footer';
import { TutorialSection } from '@/app/official/_components/TutorialSection';
import FloatingButtonFooter from '@/components/Footer/FloatingButtonFooter';
import Header from '@/components/Header';
import {
  FEATURE_SECTION,
  FOOTER_SECTION,
  LIST_SECTION,
  SOCIAL_MEDIA,
  TUTORIAL_SECTION,
} from '@/constants/Home/index.en';

export default function OfficialPage() {
  const content = {
    FEATURE_SECTION,
    LIST_SECTION,
    TUTORIAL_SECTION,
    FOOTER_SECTION,
    SOCIAL_MEDIA,
  };

  return (
    <>
      <Header bgColor="transparent" fakeBlockColor="primary" />
      <main className="flex min-h-[var(--frame-height,100vh)] flex-col">
        <FeatureSection
          content={content.FEATURE_SECTION}
          listContent={content.LIST_SECTION}
        />
        <Divider />
        <TutorialSection content={content.TUTORIAL_SECTION} />
        <Divider />
        <Footer
          content={content.FOOTER_SECTION}
          socialMedia={content.SOCIAL_MEDIA}
        />
        <FloatingButtonFooter hasCreateListButton={false} />
      </main>
    </>
  );
}
