import { motion } from 'framer-motion';
import { useCallback, useRef, useState } from 'react';
import {
  GraduationCap,
  Clock,
  Users,
  Star,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import EnrollmentModal from '../components/EnrollmentModal';
import { MATERIALS, formatNaira } from '../data/pricing';
import { courses, type Course } from '../data/courses';

function CourseCard({ course, index, onEnroll }: { course: Course; index: number; onEnroll: () => void }) {
  const [isHovered, setIsHovered] = useState(false);
  const { t } = useLanguage();
  const features = [1, 2, 3, 4].map((n) => t(`training.course.${course.id}.f${n}`));

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px' }}
      transition={{ duration: 0.5, delay: index * 0.08 }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group relative h-full"
    >
      <div
        className={`relative h-full flex flex-col overflow-hidden rounded-2xl glass-card transition-all duration-500 ${
          isHovered ? 'border-krown-red/30 shadow-glow' : ''
        }`}
      >
        {/* Gradient Background */}
        <div
          className={`absolute inset-0 bg-gradient-to-br ${course.gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500`}
        />

        {/* Content */}
        <div className="relative p-5 sm:p-6 flex flex-col flex-1">
          {/* Header */}
          <div className="flex items-start justify-between mb-4">
            <div
              className={`w-12 h-12 rounded-xl bg-gradient-to-br ${course.gradient} flex items-center justify-center shrink-0`}
            >
              <course.icon className={`w-6 h-6 ${course.iconColor}`} />
            </div>
            <div className="flex items-center gap-1 px-2.5 py-1 bg-white/5 rounded-lg border border-white/10">
              <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
              <span className="text-xs font-medium text-white/80">{course.rating}</span>
            </div>
          </div>

          {/* Title & Description */}
          <h3 className="text-lg sm:text-xl font-bold text-white mb-2 group-hover:text-krown-orange transition-colors duration-300 line-clamp-2 min-h-[3.25rem]">
            {course.title}
          </h3>
          <p className="text-sm text-white/60 mb-4 line-clamp-2 min-h-[2.5rem]">
            {t(`training.course.${course.id}.desc`)}
          </p>

          {/* Features */}
          <div className="grid grid-cols-2 gap-2 mb-5">
            {features.map((feature) => (
              <div key={feature} className="flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-krown-orange/80 flex-shrink-0 mt-0.5" />
                <span className="text-xs text-white/70 leading-tight">{feature}</span>
              </div>
            ))}
          </div>

          {/* Meta Info */}
          <div className="flex items-center gap-4 mb-5 text-xs text-white/50 mt-auto">
            <div className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {course.weeks} {t('training.weeks')}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              <span>
                {course.students} {t('training.students')}
              </span>
            </div>
          </div>

          {/* Price & CTA */}
          <div className="flex items-center justify-between gap-2 pt-4 border-t border-white/10">
            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-xl sm:text-2xl font-bold text-green-400">
                {t('training.free')}
              </span>
              <span className="text-[11px] font-medium text-white/60 bg-white/5 px-2 py-0.5 rounded-full inline-block truncate">
                {t('training.materialsOptional').replace('{price}', formatNaira(MATERIALS.ngn))}
              </span>
            </div>
            <button
              type="button"
              onClick={onEnroll}
              aria-haspopup="dialog"
              aria-label={t('training.enrollAria').replace('{course}', course.title)}
              className="flex items-center gap-1.5 px-4 py-2 min-h-[42px] shrink-0 bg-krown-orange text-white text-sm font-medium rounded-full hover:bg-krown-orange-dark transition-all duration-300 hover:shadow-glow group/btn"
            >
              {t('training.enroll')}
              <ArrowRight
                aria-hidden="true"
                className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform"
              />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function Training() {
  const { t } = useLanguage();
  const ref = useRef(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const closeModal = useCallback(() => setIsModalOpen(false), []);

  const handleEnrollClick = (course: Course) => {
    setSelectedCourse(course);
    setIsModalOpen(true);
  };

  return (
    <section id="training" className="relative py-16 sm:py-24 lg:py-28">
      {/* Background */}
      <div className="absolute inset-0 bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black" />

      <div className="relative z-10 w-full px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-7xl mx-auto" ref={ref}>
          {/* Section Header */}
          <motion.div
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="text-center mb-12 sm:mb-16"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 mb-4 sm:mb-6 glass rounded-full border border-white/10">
              <GraduationCap className="w-4 h-4 text-krown-orange" />
              <span className="text-sm text-white/80 font-medium">{t('training.title')}</span>
            </div>
            <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-white mb-4 tracking-tight">
              {t('training.title')}
            </h2>
            <p className="text-base sm:text-lg text-white/60 max-w-2xl mx-auto px-4">
              {t('training.subtitle')}
            </p>
          </motion.div>

          {/* Course Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 items-stretch">
            {courses.map((course, index) => (
              <CourseCard
                key={course.id}
                course={course}
                index={index}
                onEnroll={() => handleEnrollClick(course)}
              />
            ))}
          </div>

          {/* Bottom CTA */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="text-center mt-10 sm:mt-12"
          >
            <a
              href="#contact"
              onClick={(e) => {
                e.preventDefault();
                document.querySelector('#contact')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 text-sm text-white/60 hover:text-krown-orange transition-colors duration-300"
            >
              {t('training.customPrompt')}
              <span className="text-krown-orange font-medium hover:underline">
                {t('training.customCta')}
              </span>
            </a>
          </motion.div>
        </div>
      </div>

      <EnrollmentModal isOpen={isModalOpen} onClose={closeModal} course={selectedCourse} />
    </section>
  );
}
