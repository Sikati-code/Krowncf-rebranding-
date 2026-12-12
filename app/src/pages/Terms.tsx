import { motion } from 'framer-motion';
import { FileText } from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import Breadcrumbs from '../components/Breadcrumbs';
import { useLanguage } from '../contexts/LanguageContext';

export default function Terms() {
  const { language } = useLanguage();
  const isFr = language === 'fr';

  return (
    <div className="min-h-screen bg-gradient-to-b from-krown-black via-krown-dark/50 to-krown-black text-white">
      <Header />
      <main className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-12 xl:px-20">
        <div className="max-w-4xl mx-auto">
          <Breadcrumbs className="mb-6" items={[{ label: isFr ? 'Conditions d’Utilisation' : 'Terms of Service' }]} />
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card rounded-2xl p-6 sm:p-10 border border-white/10 space-y-6"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-krown-orange/20 flex items-center justify-center">
                <FileText className="w-6 h-6 text-krown-orange" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-4xl font-bold text-white">
                  {isFr ? 'Conditions d’Utilisation' : 'Terms of Service'}
                </h1>
                <p className="text-xs text-white/50">
                  {isFr ? 'Dernière mise à jour : Novembre 2026 — Krown Creative Factory (krowncf.com)' : 'Last updated: November 2026 — Krown Creative Factory (krowncf.com)'}
                </p>
              </div>
            </div>

            <div className="space-y-5 text-sm sm:text-base text-white/75 leading-relaxed">
              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '1. Comptes Utilisateurs et Crédit de Bienvenue' : '1. User Accounts & Welcome Credit'}
                </h2>
                <p>
                  {isFr
                    ? 'Un compte Krown Creative Factory est requis pour télécharger des fichiers sources. Chaque nouvel utilisateur éligible reçoit automatiquement 1 crédit de bienvenue unique lors de la création de son compte. Les comptes multiples créés pour contourner cette limite peuvent être suspendus.'
                    : 'A Krown Creative Factory account is required to download design source files. Each eligible new user automatically receives 5 one-time welcome coins upon account creation. Duplicate accounts created to abuse welcome coins may be suspended.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '2. Catalogue Mixte : Designs Gratuits et Designs à Crédits' : '2. Free vs. Credit-Based Designs'}
                </h2>
                <p>
                  {isFr
                    ? 'Notre catalogue comprend à la fois des catégories/designs gratuits (notamment des collections africaines sélectionnées, indiqués « GRATUIT ») et des designs payants coûtant 1 crédit (pièce). Les designs marqués gratuits ne débitent aucun crédit. Une fois qu’un design payant est débloqué avec 1 crédit, vous pouvez le retélécharger gratuitement depuis votre compte.'
                    : 'Our catalogue includes both free categories/designs (such as selected African-focused collections labeled "FREE") and credit-based designs costing 1 credit (coin). Free-labeled designs never deduct credits. Once a paid design is unlocked using 1 credit, you may re-download it at no additional credit cost from your account.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '3. Paiements et Packs de Crédits' : '3. Credit Packs & Payments'}
                </h2>
                <p>
                  {isFr
                    ? 'Les packs de crédits sont achetés en ligne de manière sécurisée et crédités automatiquement sur votre compte après confirmation du paiement. Les crédits n’expirent jamais tant que votre compte reste actif. Si un paiement est débité mais n’apparaît pas immédiatement, contactez Info@krowncf.com avec votre référence de transaction pour réconciliation.'
                    : 'Credit packs are purchased securely online and credited to your account database balance upon verified payment confirmation. Credits never expire while your account remains active. If a payment succeeds but credits do not appear immediately, contact Info@krowncf.com with your checkout reference for prompt reconciliation.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '4. Licence des Designs et Partage' : '4. Design Licensing & Sharing'}
                </h2>
                <p>
                  {isFr
                    ? 'Les designs téléchargés incluent une licence d’utilisation personnelle et commerciale pour vos projets clients, événements et promotions. La revente, la redistribution directe ou le partage massif des fichiers sources originaux sans autorisation écrite de Krown Creative Factory sont strictement interdits. Pour partager un aperçu avec un client avant achat, utilisez le bouton « Partager sur WhatsApp ».'
                    : 'Downloaded designs include a commercial and personal license for client projects, events, and promotional materials. Reselling, redistributing, or republishing original editable source files without written permission from Krown Creative Factory is prohibited. To preview or share a design before downloading, use the on-page preview and WhatsApp Share button.'}
                </p>
              </section>

              <section>
                <h2 className="text-lg font-bold text-white mb-2">
                  {isFr ? '5. Assistance' : '5. Support'}
                </h2>
                <p>
                  {isFr ? 'Pour toute question concernant ces conditions, contactez-nous à ' : 'For any questions regarding these Terms, contact us at '}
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
