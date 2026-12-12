import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Breadcrumbs from '../components/Breadcrumbs';
import { useLanguage } from '../contexts/LanguageContext';

export default function PrivacyPolicy() {
  const { language } = useLanguage();
  const isFr = language === 'fr';

  return (
    <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black text-white">
      <Header />
      <main className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-4xl mx-auto">
          <Breadcrumbs className="mb-6" items={[{ label: isFr ? 'Politique de Confidentialité' : 'Privacy Policy' }]} />
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-6 sm:p-10 border border-white/10 space-y-6"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-krown-red/20 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-krown-red" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-4xl font-bold text-white">
                  {isFr ? 'Politique de Confidentialité' : 'Privacy Policy'}
                </h1>
                <p className="text-xs text-white/50">
                  {isFr ? 'Dernière mise à jour : Novembre 2026 — Krown Creative Factory (krowncf.com)' : 'Last updated: November 2026 — Krown Creative Factory (krowncf.com)'}
                </p>
              </div>
            </div>

            <div className="space-y-5 text-sm sm:text-base text-white/75 leading-relaxed">
              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '1. Données Collectées' : '1. Information We Collect'}
                </h2>
                <p>
                  {isFr
                    ? 'Lorsque vous créez un compte sur krowncf.com, achetez des crédits ou soumettez un questionnaire de branding ou de contact, nous collectons votre nom, nom d’utilisateur, adresse e-mail, numéro de téléphone (si fourni) et vos réponses au questionnaire.'
                    : 'When you create an account on krowncf.com, purchase download credits, or submit a logo/branding or contact questionnaire, we collect your name, username, email address, phone number (when provided), and project details.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '2. Compte, Crédits et Synchronisation Multi-Appareils' : '2. Accounts, Credits & Cross-Device Storage'}
                </h2>
                <p>
                  {isFr
                    ? 'Votre solde de crédits (y compris votre 1 crédit de bienvenue et tous les packs achetés), votre historique de transactions et vos designs débloqués sont enregistrés de manière sécurisée dans notre base de données serveur afin de rester disponibles lorsque vous vous connectez depuis n’importe quel appareil.'
                    : 'Your coin balance (including your 5 welcome coins, earned rewards, and purchased packs), transaction ledger, bookmarks, and unlocked designs are stored securely in our server database so your balance persists across sign-outs, reinstalls, and different devices.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '3. Traitement des Paiements' : '3. Payment Processing'}
                </h2>
                <p>
                  {isFr
                    ? 'Tous les paiements en ligne sont traités de façon sécurisée (Mobile Money, Cartes, Virements bancaires et Crypto). Krown Creative Factory ne stocke jamais vos numéros de carte bancaire ni vos codes PIN Mobile Money. Nous conservons uniquement les références de transaction et confirmations nécessaires au crédit de votre compte et à l’assistance client.'
                    : 'All online payments are securely processed via encrypted payment channels (Mobile Money, Cards, Bank Transfer, and Crypto). Krown Creative Factory never stores your payment card numbers or Mobile Money PINs. We store only transaction references, amounts, currencies, and verification statuses required to credit your account and provide support.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '4. Demandes de Branding et Contact' : '4. Branding Questionnaires & Support Inquiries'}
                </h2>
                <p>
                  {isFr
                    ? 'Les réponses soumises via nos formulaires de logo, de branding et de contact sont sauvegardées dans notre système et transmises à notre adresse officielle Info@krowncf.com afin que notre équipe puisse vous répondre.'
                    : 'Responses submitted through our logo, branding, and contact questionnaires are stored securely and transmitted to our official email address Info@krowncf.com so our creative team can follow up on your project.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '5. Vos Droits et Contact' : '5. Your Rights & Contact'}
                </h2>
                <p>
                  {isFr
                    ? 'Vous pouvez demander l’accès, la correction ou la suppression de vos données personnelles à tout moment en écrivant à '
                    : 'You may request access to, correction of, or deletion of your personal data at any time by emailing '}
                  <a href="mailto:Info@krowncf.com" className="text-krown-orange hover:underline font-medium">
                    Info@krowncf.com
                  </a>.
                </p>
              </section>
            </div>
          </motion.div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
