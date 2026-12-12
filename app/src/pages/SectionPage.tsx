import { useEffect } from 'react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Breadcrumbs from '../components/Breadcrumbs';
import Categories from '../sections/Categories';
import Training from '../sections/Training';
import Podcasts from '../sections/Podcasts';
import Entertainment from '../sections/Entertainment';
import { useLanguage } from '../contexts/LanguageContext';
import { navItem } from '../data/navigation';

const SECTIONS = {
  categories: Categories,
  training: Training,
  podcast: Podcasts,
  entertainment: Entertainment,
};

/** A home-page section on its own page, so it can be reached directly from anywhere. */
export default function SectionPage({ section }: { section: keyof typeof SECTIONS }) {
  const { t } = useLanguage();
  const Section = SECTIONS[section];

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [section]);

  return (
    <div
      className="relative min-h-screen bg-custom text-white overflow-x-hidden"
      style={{ backgroundImage: 'url(/assets/background.png)' }}
    >
      {/* Smooth full-page dark contrast backdrop so the top banner and section blend seamlessly */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-krown-black/85 via-krown-black/95 to-krown-black" />

      <Header />
      <main className="relative z-10 pt-24 sm:pt-28">
        <div className="w-full px-4 sm:px-6 lg:px-12 xl:px-20">
          <div className="max-w-7xl mx-auto">
            <Breadcrumbs items={[{ label: t(navItem(section).labelKey) }]} />
          </div>
        </div>
        {/* The section keeps its own layout; only its top padding is reduced under the breadcrumbs. */}
        <div className="[&>section]:!pt-8 sm:[&>section]:!pt-12">
          <Section />
        </div>
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
