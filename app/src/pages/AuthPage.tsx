import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router';
import { motion } from 'framer-motion';
import { Crown, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import Header from '../components/Header';
import Footer from '../components/Footer';
import LoginModal from '../components/LoginModal';
import { resetPasswordLive } from '../lib/liveApi';
import { useLanguage } from '../contexts/LanguageContext';

export default function AuthPage({ mode = 'signin' }: { mode?: 'signin' | 'signup' | 'forgot' | 'reset' }) {
  const { resetToken } = useParams();
  const navigate = useNavigate();
  const { language } = useLanguage();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (mode !== 'reset') {
    return (
      <div className="min-h-screen bg-custom text-white overflow-x-hidden" style={{ backgroundImage: 'url(/assets/background.png)' }}>
        <Header />
        <main className="pt-32 pb-20 min-h-[70vh]" />
        <LoginModal
          isOpen={true}
          initialMode={mode}
          onClose={() => navigate('/')}
        />
        <Footer />
      </div>
    );
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError(language === 'fr' ? 'Les mots de passe ne correspondent pas.' : 'Passwords do not match.');
      return;
    }
    if (!resetToken) {
      setError('Invalid reset token.');
      return;
    }
    setLoading(true);
    const res = await resetPasswordLive(resetToken, password);
    setLoading(false);
    if (res.status === 'success') {
      setDone(true);
      toast.success(res.message || 'Password updated!');
      setTimeout(() => navigate('/signin'), 2000);
    } else {
      setError(res.message || 'Could not reset password.');
    }
  };

  return (
    <div className="min-h-screen bg-custom text-white overflow-x-hidden" style={{ backgroundImage: 'url(/assets/background.png)' }}>
      <Header />
      <main className="pt-32 pb-20 px-4 flex items-center justify-center min-h-[80vh]">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md glass-card rounded-2xl p-6 sm:p-8 border border-white/10"
        >
          <div className="flex items-center justify-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-krown-red/20 flex items-center justify-center">
              <Crown className="w-6 h-6 text-krown-red" />
            </div>
            <div>
              <div className="text-xl font-bold text-white tracking-wider">KROWN</div>
              <div className="text-[10px] tracking-[0.2em] text-white/40 uppercase">Creative Factory</div>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-center mb-2">
            {language === 'fr' ? 'Réinitialiser le Mot de Passe' : 'Reset Your Password'}
          </h1>
          <p className="text-sm text-white/50 text-center mb-6">
            {language === 'fr' ? 'Choisissez un nouveau mot de passe sécurisé' : 'Enter a new password for your account'}
          </p>

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
              <span>{error}</span>
            </div>
          )}

          {done ? (
            <div className="text-center space-y-4 py-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
              <p className="text-sm text-white/80">
                {language === 'fr'
                  ? 'Votre mot de passe a été mis à jour avec succès !'
                  : 'Your password has been updated successfully!'}
              </p>
              <Link
                to="/signin"
                className="inline-block px-6 py-2.5 bg-krown-red rounded-xl font-medium text-white hover:bg-krown-red-dark transition-colors"
              >
                {language === 'fr' ? 'Se Connecter' : 'Sign In'}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label className="block text-sm text-white/60 mb-1.5">
                  {language === 'fr' ? 'Nouveau mot de passe' : 'New Password'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-krown-red/50"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm text-white/60 mb-1.5">
                  {language === 'fr' ? 'Confirmer le mot de passe' : 'Confirm Password'}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                  <input
                    type="password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-11 pl-10 pr-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white focus:outline-none focus:border-krown-red/50"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 bg-krown-red text-white font-medium rounded-xl hover:bg-krown-red-dark transition-all disabled:opacity-50"
              >
                {loading
                  ? language === 'fr'
                    ? 'Mise à jour...'
                    : 'Updating...'
                  : language === 'fr'
                    ? 'Enregistrer le mot de passe'
                    : 'Update Password'}
              </button>
            </form>
          )}
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}
