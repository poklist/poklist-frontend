'use client';

import HeroSection from '@/app/user/_components/HeroSection';
import ListSection from '@/app/user/_components/ListSection';
import { TileBackground } from '@/app/user/_components/TileBackground';
import FloatingButtonFooter from '@/components/Footer/FloatingButtonFooter';
import Header from '@/components/Header';

export default function UserPage() {
  return (
    <>
      <TileBackground />
      <div className="relative flex min-h-[var(--frame-height,100vh)] flex-col sm:min-h-[var(--frame-height,calc(100vh-102px))]">
        <Header />
        <HeroSection />
        <ListSection />
        <FloatingButtonFooter />
      </div>
    </>
  );
}
