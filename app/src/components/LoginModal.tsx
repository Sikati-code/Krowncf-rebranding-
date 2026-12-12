import { motion, AnimatePresence } from 'framer-motion';
import { X, Mail, Lock, Crown, User, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUser } from '../contexts/UserContext';
import { useLanguage } from '../contexts/LanguageContext';
import { loginLiveUser, signupLiveUser, forgotPasswordLive } from '../lib/liveApi';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'signin' | 'signup' | 'forgot';
}

export default function LoginModal({ isOpen, onClose, initialMode = 'signin' }: LoginModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>(initialMode);
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [firstname, setFirstname] = useState('');
  const [lastname, setLastname] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const { signInWithLiveUser } = useUser();
  const { language, t } = useLanguage();

  const switchMode = (nextMode: 'signin' | 'signup' | 'forgot') => {
    setErrorMsg(null);
    setInfoMsg(null);
    setMode(nextMode);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsLoading(true);
    try {
      const res = await loginLiveUser(usernameOrEmail, password);
      if (res.status === 'success' && res.user) {
        await signInWithLiveUser(res.user, {
          credits: res.credits,
          ownedIds: res.owned_ids,
          ledger: res.ledger,
        });
        setIsLoading(false);
        onClose();
        toast.success(res.message || t('download.signedIn'));
      } else {
        setIsLoading(false);
        setErrorMsg(res.message || 'Invalid credentials');
      }
    } catch {
      setIsLoading(false);
      setErrorMsg('Unable to sign in. Please try again.');
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (password !== confirmPassword) {
      setErrorMsg(language === 'fr' ? 'Les mots de passe ne correspondent pas.' : 'Passwords do not match.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await signupLiveUser({
        firstname: firstname.trim(),
        lastname: lastname.trim(),
        email: email.trim(),
        username: username.trim() || email.split('@')[0],
        password,
        confirm: confirmPassword,
      });
      setIsLoading(false);
      if (res.status === 'success') {
        if (res.user) {
          await signInWithLiveUser(
            {
              ...res.user,
              username: username.trim() || email.split('@')[0],
            },
            { credits: res.credits ?? 1 },
          );
        }
        toast.success(res.message || 'Account created! 5 free welcome coins added.');
        setInfoMsg(res.message || 'Account created! 5 free welcome coins have been added to your account.');
        setTimeout(() => {
          onClose();
        }, 1200);
      } else {
        setErrorMsg(res.message || 'Could not create account.');
      }
    } catch {
      setIsLoading(false);
      setErrorMsg('Network error while creating account.');
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setIsLoading(true);
    try {
      const res = await forgotPasswordLive(email || usernameOrEmail);
      setIsLoading(false);
      if (res.status === 'success') {
        setInfoMsg(res.message || 'Password reset link sent to your email.');
        toast.success(res.message || 'Password reset email sent!');
      } else {
        setErrorMsg(res.message || 'Unable to process request.');
      }
    } catch {
      setIsLoading(false);
      setErrorMsg('Network error. Please try again.');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <div
              className="relative w-full max-w-md pointer-events-auto max-h-[92dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Transparent Glass Modal */}
              <div className="bg-krown-dark/95 backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-8 shadow-2xl">
                {/* Close Button */}
                <button
                  type="button"
                  onClick={onClose}
                  className="absolute top-4 right-4 p-2 text-white/50 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>

                {/* Logo */}
                <div className="flex items-center justify-center gap-3 mb-5">
                  <div className="w-12 h-12 rounded-xl bg-krown-red/20 flex items-center justify-center">
                    <Crown className="w-6 h-6 text-krown-red" />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white tracking-wider">KROWN</div>
                    <div className="text-[10px] tracking-[0.2em] text-white/40 uppercase">Creative Factory</div>
                  </div>
                </div>

                {/* Title */}
                <h2 className="text-2xl font-bold text-white text-center mb-1">
                  {mode === 'signin'
                    ? language === 'fr'
                      ? 'Bon Retour'
                      : 'Welcome Back'
                    : mode === 'signup'
                      ? language === 'fr'
                        ? 'Créer un Compte'
                        : 'Create Account'
                      : language === 'fr'
                        ? 'Mot de Passe Oublié'
                        : 'Forgot Password'}
                </h2>
                <p className="text-white/50 text-center text-sm mb-6">
                  {mode === 'signin'
                    ? language === 'fr'
                      ? 'Connectez-vous à votre compte Krown Creative Factory'
                      : 'Sign in to access your downloads, bookmarks & purchases'
                    : mode === 'signup'
                      ? language === 'fr'
                        ? 'Rejoignez Krown Creative Factory gratuitement'
                        : 'Join Krown Creative Factory to download and save designs'
                      : language === 'fr'
                        ? 'Entrez votre email pour réinitialiser votre mot de passe'
                        : 'Enter your email address to receive a password reset link'}
                </p>

                {errorMsg && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {mode === 'signin' && (
                  <form onSubmit={handleSignIn} className="space-y-4">
                    <div>
                      <label className="block text-sm text-white/60 mb-1.5">
                        {language === 'fr' ? 'Nom d’utilisateur ou Email' : 'Username or Email'}
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                        <input
                          type="text"
                          value={usernameOrEmail}
                          onChange={(e) => setUsernameOrEmail(e.target.value)}
                          placeholder={language === 'fr' ? 'Entrez votre email ou pseudo' : 'Enter your username or email'}
                          className="w-full h-11 pl-10 pr-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm text-white/60 mb-1.5">
                        {language === 'fr' ? 'Mot de passe' : 'Password'}
                      </label>
                      <div className="relative">
                        <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder={language === 'fr' ? 'Entrez votre mot de passe' : 'Enter your password'}
                          className="w-full h-11 pl-10 pr-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50 focus:bg-white/10 transition-all"
                          required
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <label className="flex items-center gap-2 text-white/50 cursor-pointer">
                        <input type="checkbox" className="rounded border-white/20 bg-white/5" />
                        <span>{language === 'fr' ? 'Se souvenir de moi' : 'Remember me'}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="text-krown-red hover:text-krown-orange transition-colors"
                      >
                        {language === 'fr' ? 'Mot de passe oublié ?' : 'Forgot password?'}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-11 bg-krown-red text-white font-medium rounded-xl hover:bg-krown-red-dark transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-glow"
                    >
                      {isLoading
                        ? language === 'fr'
                          ? 'Connexion...'
                          : 'Signing in...'
                        : language === 'fr'
                          ? 'Se Connecter'
                          : 'Sign In'}
                    </button>

                    <p className="text-center text-white/50 text-sm mt-5">
                      {language === 'fr' ? 'Pas encore de compte ?' : "Don't have an account?"}{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="text-krown-red hover:text-krown-orange transition-colors font-medium"
                      >
                        {language === 'fr' ? 'Créer un compte' : 'Sign up'}
                      </button>
                    </p>
                  </form>
                )}

                {mode === 'signup' && (
                  <form onSubmit={handleSignUp} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-white/60 mb-1">
                          {language === 'fr' ? 'Prénom' : 'First Name'}
                        </label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                          <input
                            type="text"
                            value={firstname}
                            onChange={(e) => setFirstname(e.target.value)}
                            placeholder="John"
                            className="w-full h-10 pl-9 pr-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs text-white/60 mb-1">
                          {language === 'fr' ? 'Nom' : 'Last Name'}
                        </label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                          <input
                            type="text"
                            value={lastname}
                            onChange={(e) => setLastname(e.target.value)}
                            placeholder="Doe"
                            className="w-full h-10 pl-9 pr-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                            required
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-white/60 mb-1">
                        {language === 'fr' ? 'Nom d’utilisateur' : 'Username'}
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="johndoe"
                          className="w-full h-10 pl-9 pr-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-white/60 mb-1">Email</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-10 pl-9 pr-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                          required
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-white/60 mb-1">
                          {language === 'fr' ? 'Mot de passe' : 'Password'}
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                          <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full h-10 pl-9 pr-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs text-white/60 mb-1">
                          {language === 'fr' ? 'Confirmer' : 'Confirm Password'}
                        </label>
                        <div className="relative">
                          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                          <input
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full h-10 pl-9 pr-3 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                            required
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-11 bg-krown-red text-white font-medium rounded-xl hover:bg-krown-red-dark transition-all duration-300 disabled:opacity-50 hover:shadow-glow mt-2"
                    >
                      {isLoading
                        ? language === 'fr'
                          ? 'Création...'
                          : 'Creating account...'
                        : language === 'fr'
                          ? 'Créer mon compte'
                          : 'Create Account'}
                    </button>

                    <p className="text-center text-white/50 text-sm mt-4">
                      {language === 'fr' ? 'Vous avez déjà un compte ?' : 'Already have an account?'}{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="text-krown-red hover:text-krown-orange transition-colors font-medium"
                      >
                        {language === 'fr' ? 'Se connecter' : 'Sign in'}
                      </button>
                    </p>
                  </form>
                )}

                {mode === 'forgot' && (
                  <form onSubmit={handleForgot} className="space-y-4">
                    <div>
                      <label className="block text-sm text-white/60 mb-1.5">Email</label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full h-11 pl-10 pr-4 bg-white/5 border border-white/10 rounded-xl text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-krown-red/50"
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full h-11 bg-krown-red text-white font-medium rounded-xl hover:bg-krown-red-dark transition-all duration-300 disabled:opacity-50 hover:shadow-glow"
                    >
                      {isLoading
                        ? language === 'fr'
                          ? 'Envoi en cours...'
                          : 'Sending reset link...'
                        : language === 'fr'
                          ? 'Envoyer le lien'
                          : 'Send Reset Link'}
                    </button>

                    <p className="text-center text-white/50 text-sm mt-4">
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className="text-krown-red hover:text-krown-orange transition-colors font-medium"
                      >
                        ← {language === 'fr' ? 'Retour à la connexion' : 'Back to Sign In'}
                      </button>
                    </p>
                  </form>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
