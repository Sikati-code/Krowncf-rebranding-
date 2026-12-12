import { motion, useInView, AnimatePresence } from 'framer-motion';
import { useRef, useState } from 'react';
import { Crown, Mail, MessageCircle, Phone, Send, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { useLanguage } from '../contexts/LanguageContext';
import { submitLiveInquiry } from '../lib/liveApi';

const contactMethods = [
  {
    icon: Mail,
    label: 'Email',
    value: 'info@krowncf.com',
    link: 'mailto:info@krowncf.com',
    color: 'from-blue-500 to-blue-600',
    hoverColor: 'hover:border-blue-500/50'
  },
  {
    icon: Phone,
    label: 'Phone',
    value: '+234 813 680 4699',
    link: 'tel:+2348136804699',
    color: 'from-krown-red to-krown-red-dark',
    hoverColor: 'hover:border-krown-red/50'
  },
  {
    icon: MessageCircle,
    label: 'WhatsApp',
    value: '+234 813 680 4699',
    link: 'https://wa.me/2348136804699',
    color: 'from-green-500 to-green-600',
    hoverColor: 'hover:border-green-500/50'
  }
];

export default function Contact() {
  const ref = useRef(null);
  const isInView = useInView(ref, { once: true, margin: '0px' });
  const { t, language } = useLanguage();

  // Form validation state
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full name is required';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'Email address is required';
    } else if (!validateEmail(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'Phone number is required';
    }

    if (!formData.subject.trim()) {
      newErrors.subject = 'Subject is required';
    }

    if (!formData.message.trim()) {
      newErrors.message = 'Message is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    const res = await submitLiveInquiry({
      type: 'contact',
      source: 'Contact Page',
      ...formData,
    });

    setIsSubmitting(false);

    if (res.status === 'success') {
      setSubmitSuccess(true);
      toast.success(res.message || 'Message sent to Info@krowncf.com!');
      setFormData({
        fullName: '',
        email: '',
        phone: '',
        subject: '',
        message: ''
      });
    } else {
      setSubmitError(res.message);
      toast.error(res.message);
    }
  };

  return (
    <section id="contact" className="relative py-20 sm:py-28 lg:py-32 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black" />

      {/* Animated Gradient Background */}
      <div className="absolute inset-0">
        <motion.div
          animate={{
            backgroundPosition: ['0% 50%', '100% 50%', '0% 50%']
          }}
          transition={{
            duration: 15,
            repeat: Infinity,
            ease: "linear"
          }}
          className="absolute inset-0 opacity-30"
          style={{
            background: 'linear-gradient(90deg, rgba(220, 38, 38, 0.1) 0%, rgba(0, 0, 0, 0) 50%, rgba(220, 38, 38, 0.1) 100%)',
            backgroundSize: '200% 200%'
          }}
        />
      </div>

      {/* Background Elements */}
      <div className="absolute top-1/4 left-0 w-96 h-96 bg-krown-red/5 rounded-full blur-[150px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-0 w-80 h-80 bg-krown-red/3 rounded-full blur-[120px] pointer-events-none" />

      <div className="relative z-10 w-full px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-7xl mx-auto" ref={ref}>
          {/* Hero Section */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={isInView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.8 }}
            className="text-center mb-16 sm:mb-20"
          >
            <div className="inline-flex items-center gap-2 px-4 py-2 mb-4 sm:mb-6 glass rounded-full">
              <Crown className="w-4 h-4 text-krown-red" />
              <span className="text-sm text-white/70">{t('contact.title')}</span>
            </div>
            <motion.h2
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold text-white mb-4 sm:mb-6"
            >
              Let's Create Something{' '}
              <motion.span
                className="text-gradient"
                animate={{
                  backgroundPosition: ['0%', '100%', '0%']
                }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  ease: "linear"
                }}
                style={{
                  backgroundSize: '200% auto'
                }}
              >
                Legendary
              </motion.span>
            </motion.h2>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="text-base sm:text-lg text-white/60 max-w-2xl mx-auto"
            >
              Ready to bring your vision to life? Get in touch with our team and let's create something extraordinary together.
            </motion.p>
          </motion.div>

          {/* Contact Form & Info */}
          <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 mb-16 sm:mb-20">
            {/* Contact Form */}
            <motion.div
              initial={{ opacity: 0, x: -40 }}
              animate={isInView ? { opacity: 1, x: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.4 }}
            >
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Success / Error Messages */}
                <AnimatePresence>
                  {submitSuccess && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="p-4 bg-green-500/20 border border-green-500/50 rounded-xl"
                    >
                      <p className="text-sm text-green-400 text-center">
                        {t('contact.sent')} (Info@krowncf.com)
                      </p>
                    </motion.div>
                  )}
                  {submitError && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="p-4 bg-red-500/20 border border-red-500/50 rounded-xl"
                    >
                      <p className="text-sm text-red-300 text-center">{submitError}</p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Full Name */}
                <div className="relative">
                  <input
                    type="text"
                    id="fullName"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleInputChange}
                    className={`peer w-full px-4 py-4 bg-white/5 border rounded-xl text-white placeholder-transparent focus:outline-none focus:bg-white/10 transition-all ${errors.fullName ? 'border-red-500' : 'border-white/10 focus:border-krown-red/50'}`}
                    placeholder={t('contact.name')}
                  />
                  <label
                    htmlFor="fullName"
                    className="absolute left-4 top-4 text-white/50 transition-all peer-placeholder-shown:text-base peer-placeholder-shown:text-white/50 peer-placeholder-shown:top-4 peer-focus:-top-2.5 peer-focus:text-xs peer-focus:text-krown-red peer-focus:bg-krown-dark peer-focus:px-2 peer-focus:rounded"
                  >
                    {t('contact.name')}
                  </label>
                  {errors.fullName && (
                    <p className="absolute -bottom-5 left-0 text-xs text-red-400">{errors.fullName}</p>
                  )}
                  <div className="absolute inset-0 rounded-xl bg-krown-red/10 opacity-0 peer-focus:opacity-100 transition-opacity pointer-events-none" style={{ boxShadow: '0 0 20px rgba(220, 38, 38, 0.3)' }} />
                </div>

                {/* Email */}
                <div className="relative">
                  <input
                    type="email"
                    id="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                    className={`peer w-full px-4 py-4 bg-white/5 border rounded-xl text-white placeholder-transparent focus:outline-none focus:bg-white/10 transition-all ${errors.email ? 'border-red-500' : 'border-white/10 focus:border-krown-red/50'}`}
                    placeholder={t('contact.email')}
                  />
                  <label
                    htmlFor="email"
                    className="absolute left-4 top-4 text-white/50 transition-all peer-placeholder-shown:text-base peer-placeholder-shown:text-white/50 peer-placeholder-shown:top-4 peer-focus:-top-2.5 peer-focus:text-xs peer-focus:text-krown-red peer-focus:bg-krown-dark peer-focus:px-2 peer-focus:rounded"
                  >
                    {t('contact.email')}
                  </label>
                  {errors.email && (
                    <p className="absolute -bottom-5 left-0 text-xs text-red-400">{errors.email}</p>
                  )}
                  <div className="absolute inset-0 rounded-xl bg-krown-red/10 opacity-0 peer-focus:opacity-100 transition-opacity pointer-events-none" style={{ boxShadow: '0 0 20px rgba(220, 38, 38, 0.3)' }} />
                </div>

                {/* Phone */}
                <div className="relative">
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                    className={`peer w-full px-4 py-4 bg-white/5 border rounded-xl text-white placeholder-transparent focus:outline-none focus:bg-white/10 transition-all ${errors.phone ? 'border-red-500' : 'border-white/10 focus:border-krown-red/50'}`}
                    placeholder={t('contact.phone')}
                  />
                  <label
                    htmlFor="phone"
                    className="absolute left-4 top-4 text-white/50 transition-all peer-placeholder-shown:text-base peer-placeholder-shown:text-white/50 peer-placeholder-shown:top-4 peer-focus:-top-2.5 peer-focus:text-xs peer-focus:text-krown-red peer-focus:bg-krown-dark peer-focus:px-2 peer-focus:rounded"
                  >
                    {t('contact.phone')}
                  </label>
                  {errors.phone && (
                    <p className="absolute -bottom-5 left-0 text-xs text-red-400">{errors.phone}</p>
                  )}
                  <div className="absolute inset-0 rounded-xl bg-krown-red/10 opacity-0 peer-focus:opacity-100 transition-opacity pointer-events-none" style={{ boxShadow: '0 0 20px rgba(220, 38, 38, 0.3)' }} />
                </div>

                {/* Subject */}
                <div className="relative">
                  <input
                    type="text"
                    id="subject"
                    name="subject"
                    value={formData.subject}
                    onChange={handleInputChange}
                    className={`peer w-full px-4 py-4 bg-white/5 border rounded-xl text-white placeholder-transparent focus:outline-none focus:bg-white/10 transition-all ${errors.subject ? 'border-red-500' : 'border-white/10 focus:border-krown-red/50'}`}
                    placeholder={t('contact.subject')}
                  />
                  <label
                    htmlFor="subject"
                    className="absolute left-4 top-4 text-white/50 transition-all peer-placeholder-shown:text-base peer-placeholder-shown:text-white/50 peer-placeholder-shown:top-4 peer-focus:-top-2.5 peer-focus:text-xs peer-focus:text-krown-red peer-focus:bg-krown-dark peer-focus:px-2 peer-focus:rounded"
                  >
                    {t('contact.subject')}
                  </label>
                  {errors.subject && (
                    <p className="absolute -bottom-5 left-0 text-xs text-red-400">{errors.subject}</p>
                  )}
                  <div className="absolute inset-0 rounded-xl bg-krown-red/10 opacity-0 peer-focus:opacity-100 transition-opacity pointer-events-none" style={{ boxShadow: '0 0 20px rgba(220, 38, 38, 0.3)' }} />
                </div>

                {/* Message */}
                <div className="relative">
                  <textarea
                    id="message"
                    name="message"
                    value={formData.message}
                    onChange={handleInputChange}
                    rows={5}
                    className={`peer w-full px-4 py-4 bg-white/5 border rounded-xl text-white placeholder-transparent focus:outline-none focus:bg-white/10 transition-all resize-none ${errors.message ? 'border-red-500' : 'border-white/10 focus:border-krown-red/50'}`}
                    placeholder={t('contact.message')}
                  />
                  <label
                    htmlFor="message"
                    className="absolute left-4 top-4 text-white/50 transition-all peer-placeholder-shown:text-base peer-placeholder-shown:text-white/50 peer-placeholder-shown:top-4 peer-focus:-top-2.5 peer-focus:text-xs peer-focus:text-krown-red peer-focus:bg-krown-dark peer-focus:px-2 peer-focus:rounded"
                  >
                    {t('contact.message')}
                  </label>
                  {errors.message && (
                    <p className="absolute -bottom-5 left-0 text-xs text-red-400">{errors.message}</p>
                  )}
                  <div className="absolute inset-0 rounded-xl bg-krown-red/10 opacity-0 peer-focus:opacity-100 transition-opacity pointer-events-none" style={{ boxShadow: '0 0 20px rgba(220, 38, 38, 0.3)' }} />
                </div>

                {/* Submit Button */}
                <motion.button
                  type="submit"
                  disabled={isSubmitting}
                  whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
                  whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
                  animate={{
                    backgroundPosition: ['0% 50%', '100% 50%', '0% 50%']
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    ease: "linear"
                  }}
                  className="w-full py-4 bg-gradient-to-r from-krown-red to-krown-red-dark text-white font-medium rounded-xl hover:shadow-glow transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  style={{ backgroundSize: '200% auto' }}
                >
                  {isSubmitting ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full"
                      />
                      {t('contact.sending')}
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5" />
                      {t('contact.send')}
                    </>
                  )}
                </motion.button>
              </form>
            </motion.div>

            {/* Direct Contact Links */}
            <motion.div
              initial={{ opacity: 0, x: 40 }}
              animate={isInView ? { opacity: 1, x: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.5 }}
              className="space-y-6"
            >
              <h3 className="text-2xl sm:text-3xl font-bold text-white mb-8 text-center">
                {t('contact.direct')}
              </h3>
              <div className="flex flex-col md:flex-row gap-6 justify-center items-stretch">
                {contactMethods.map((method, index) => (
                  <motion.a
                    key={method.label}
                    href={method.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 30 }}
                    animate={isInView ? { opacity: 1, y: 0 } : {}}
                    transition={{ delay: 0.6 + index * 0.15 }}
                    whileHover={{ scale: 1.05, y: -8 }}
                    whileTap={{ scale: 0.98 }}
                    className={`flex-1 glass-card p-8 rounded-2xl border border-white/10 ${method.hoverColor} transition-all duration-300 group relative overflow-hidden`}
                  >
                    {/* Background Glow Effect */}
                    <div className={`absolute inset-0 bg-gradient-to-br ${method.color} opacity-0 group-hover:opacity-10 transition-opacity duration-300`} />

                    {/* Icon Container */}
                    <div className={`relative w-16 h-16 mx-auto mb-6 rounded-2xl bg-gradient-to-br ${method.color} flex items-center justify-center group-hover:scale-110 group-hover:rotate-6 transition-all duration-300 shadow-lg`}>
                      <method.icon className="w-8 h-8 text-white" />
                    </div>

                    {/* Text Content */}
                    <div className="relative text-center">
                      <h4 className="text-xl font-bold text-white mb-2">{method.label}</h4>
                      <p className="text-base text-white/80 font-medium">{method.value}</p>
                    </div>

                    {/* Hover Indicator */}
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-white/20 to-transparent transform scale-x-0 group-hover:scale-x-100 transition-transform duration-300" />
                  </motion.a>
                ))}
              </div>
            </motion.div>

            {/* Office Location - Dynamic based on language */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={isInView ? { opacity: 1, y: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.7 }}
              className="mt-8 pt-8 border-t border-white/10"
            >
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-6">
                {t('contact.office')}
              </h3>
              <motion.div
                key={t('location.full')}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                whileHover={{ scale: 1.02 }}
                className="glass-card p-5 rounded-xl border border-white/10 hover:border-krown-red/30 transition-all duration-300"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-krown-red/20 to-krown-red-dark/20 flex items-center justify-center flex-shrink-0">
                    <span className="text-2xl">{t('location.flag')}</span>
                  </div>
                  <div>
                    <h4 className="text-lg font-semibold text-white mb-1">{t('location.full')}</h4>
                    <p className="text-sm text-white/50">{t('location.language')}</p>
                    <a
                      href={
                        language === 'fr'
                          ? 'https://www.google.com/maps/search/?api=1&query=Yaounde%2C+Cameroon'
                          : 'https://www.google.com/maps/search/?api=1&query=Lagos%2C+Nigeria'
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-2 text-xs text-krown-red hover:text-krown-orange transition-colors"
                    >
                      <MapPin className="w-3 h-3" />
                      {t('contact.viewMap')}
                    </a>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
