import { motion } from 'framer-motion';
import { X, Phone, Mail, Send, Loader2, CheckCircle2, AlertCircle, GripVertical } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { submitLiveInquiry } from '../lib/liveApi';

export default function FloatingCTA() {
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const constraintsRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const [formData, setFormData] = useState({
    brandName: '',
    email: '',
    phone: '',
    description: '',
    targetAudience: '',
    brandColors: '',
    logoType: '',
    brandValue: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    const res = await submitLiveInquiry({
      type: 'branding',
      source: 'Need Branding Floating Form',
      ...formData,
    });

    setIsSubmitting(false);

    if (res.status === 'success') {
      setIsSubmitted(true);
      setSubmitMessage(res.message);
      toast.success('Branding request sent to Info@krowncf.com!');
      setFormData({
        brandName: '',
        email: '',
        phone: '',
        description: '',
        targetAudience: '',
        brandColors: '',
        logoType: '',
        brandValue: '',
      });
    } else {
      setErrorMsg(res.message);
      toast.error(res.message);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  const handleButtonClick = () => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    setIsOpen((prev) => !prev);
    setIsSubmitted(false);
    setErrorMsg(null);
  };

  return (
    <>
      {/* Full-viewport invisible drag boundary so the button always stays on-screen */}
      <div
        ref={constraintsRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-5 z-30"
      />

      {/* Draggable Floating Button (sits at z-30 so navigation drawers & modals stay above it) */}
      <motion.div
        drag
        dragConstraints={constraintsRef}
        dragElastic={0.08}
        dragMomentum={false}
        onDragStart={() => {
          didDragRef.current = true;
        }}
        onDragEnd={() => {
          window.setTimeout(() => {
            didDragRef.current = false;
          }, 80);
        }}
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.8, duration: 0.35 }}
        className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-30 touch-none select-none cursor-grab active:cursor-grabbing"
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          onClick={handleButtonClick}
          title="Drag to move or tap to open branding form"
          className="bg-krown-dark/90 backdrop-blur-md text-white flex items-center gap-2 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-full border border-white/20 hover:border-krown-red/60 shadow-2xl transition-colors"
        >
          <GripVertical className="w-3.5 h-3.5 text-white/40 shrink-0" aria-hidden="true" />
          {isOpen ? (
            <>
              <X className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="text-xs sm:text-sm font-medium whitespace-nowrap">Close</span>
            </>
          ) : (
            <>
              <img src="/assets/logo.png" alt="Krown" className="w-5 h-5 sm:w-6 sm:h-6 object-contain pointer-events-none shrink-0" />
              <span className="text-xs font-medium whitespace-nowrap sm:hidden">Need Branding?</span>
              <span className="hidden sm:inline text-sm font-medium whitespace-nowrap">
                Need Branding? Let&apos;s Work Together
              </span>
            </>
          )}
        </motion.button>
      </motion.div>

      {/* Questionnaire Panel */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] sm:bg-transparent sm:backdrop-blur-none sm:pointer-events-none"
        />
      )}
      <motion.div
        initial={false}
        animate={isOpen ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 20, scale: 0.9 }}
        transition={{ duration: 0.25 }}
        className={`fixed bottom-20 left-4 right-4 sm:left-auto sm:bottom-24 sm:right-6 z-50 sm:w-96 max-h-[78dvh] overflow-y-auto glass-card p-5 sm:p-6 border border-krown-red/20 rounded-2xl shadow-2xl ${isOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
        style={{ opacity: isOpen ? 1 : 0 }}
      >
        {!isSubmitted ? (
          <>
            {/* Logo Header */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <div className="flex items-center gap-3">
                <img src="/assets/KCF Logo Rebrand Main.jpg" alt="Krown" className="w-10 h-10 rounded-lg object-cover" />
                <div>
                  <div className="text-sm font-bold text-white">Need Branding?</div>
                  <div className="text-xs text-white/50">Sent directly to Info@krowncf.com</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close branding form"
                className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-white/60 mb-5">
              Tell us about your brand and our design team will get back to you with a tailored proposal.
            </p>

            {errorMsg && (
              <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  What is your Brand Name? *
                </label>
                <input
                  type="text"
                  name="brandName"
                  value={formData.brandName}
                  onChange={handleChange}
                  placeholder="e.g., Royal Events"
                  className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Your Email *
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-1">
                    Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+237 / +234..."
                    className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Brief description of what the Brand does *
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  placeholder="We are an event planning company specializing in weddings and corporate events..."
                  rows={3}
                  className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30 resize-none"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Target audience *
                </label>
                <input
                  type="text"
                  name="targetAudience"
                  value={formData.targetAudience}
                  onChange={handleChange}
                  placeholder="e.g., Young professionals, ages 25-40"
                  className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Any Brand color in mind?
                </label>
                <input
                  type="text"
                  name="brandColors"
                  value={formData.brandColors}
                  onChange={handleChange}
                  placeholder="e.g., Royal blue and gold, or open to suggestions"
                  className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Logo type (Icon, Text or Initials) *
                </label>
                <select
                  name="logoType"
                  value={formData.logoType}
                  onChange={handleChange}
                  className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all"
                  required
                >
                  <option value="" className="bg-krown-dark">Select logo type</option>
                  <option value="Icon" className="bg-krown-dark">Icon</option>
                  <option value="Text" className="bg-krown-dark">Text</option>
                  <option value="Initials" className="bg-krown-dark">Initials</option>
                  <option value="Combination" className="bg-krown-dark">Combination</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/70 mb-1">
                  Brand value (what do you want the audience to see or feel?) *
                </label>
                <textarea
                  name="brandValue"
                  value={formData.brandValue}
                  onChange={handleChange}
                  placeholder="I want people to feel luxury, trust, and elegance..."
                  rows={2}
                  className="w-full px-3 py-2.5 text-sm text-white bg-white/5 border border-white/10 rounded-lg focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all placeholder:text-white/30 resize-none"
                  required
                />
              </div>

              <motion.button
                type="submit"
                disabled={isSubmitting}
                whileHover={{ scale: isSubmitting ? 1 : 1.02 }}
                whileTap={{ scale: isSubmitting ? 1 : 0.98 }}
                className="w-full py-3 bg-gradient-to-r from-krown-red via-krown-red-dark to-krown-red text-white text-sm font-semibold rounded-lg border border-krown-red/30 hover:border-krown-red/50 transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending to Info@krowncf.com...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Submit Request
                  </>
                )}
              </motion.button>
            </form>

            {/* Contact Info */}
            <div className="mt-5 pt-4 border-t border-white/10">
              <p className="text-xs text-white/50 mb-3 text-center">
                Official Branding Desk: Info@krowncf.com
              </p>
              <div className="flex gap-2">
                <a
                  href="tel:+2348136804699"
                  className="flex-1 flex items-center justify-center gap-2 py-2 text-xs text-white/60 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
                <a
                  href="mailto:Info@krowncf.com"
                  className="flex-1 flex items-center justify-center gap-2 py-2 text-xs text-white/60 hover:text-white hover:bg-white/5 rounded-lg transition-all"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email
                </a>
              </div>
            </div>
          </>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-8"
          >
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-400" />
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Request Received!</h3>
            <p className="text-sm text-white/70 mb-5">
              {submitMessage || 'Your branding questionnaire has been sent to Info@krowncf.com. We will get back to you within 24 hours.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setIsSubmitted(false);
                setIsOpen(false);
              }}
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-sm font-medium text-white transition-colors"
            >
              Done
            </button>
          </motion.div>
        )}
      </motion.div>
    </>
  );
}
