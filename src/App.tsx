import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RouteAnalytics } from "@/components/RouteAnalytics";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";

import { lazy, Suspense, ComponentType, useEffect } from "react";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { CookieConsent } from "@/components/CookieConsent";
import { SupportWidget } from "@/components/support/SupportWidget";
import { bootConsent } from "@/lib/consent";
import { MobileInstallPrompt } from "@/components/MobileInstallPrompt";

// Wrap lazy() so stale-chunk errors after a deploy trigger a one-time reload
// instead of leaving the user on a blank screen.
function lazyWithReload<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err: any) {
      const msg = String(err?.message || err);
      const isChunkError =
        /Importing a module script failed|Failed to fetch dynamically imported module|ChunkLoadError|Loading chunk [\d]+ failed/i.test(
          msg
        );
      if (isChunkError && typeof window !== "undefined") {
        const KEY = "__chunk_reload_at";
        const last = Number(sessionStorage.getItem(KEY) || 0);
        if (Date.now() - last > 10000) {
          sessionStorage.setItem(KEY, String(Date.now()));
          window.location.reload();
          // Return a stub while the reload happens
          return { default: (() => null) as unknown as T };
        }
      }
      throw err;
    }
  });
}

// Eagerly loaded (landing — needed immediately for SEO/LCP)
import Index from "./pages/Index";
import { PUBLIC_LANGUAGES } from '@/lib/publicLanguage';
import NotFound from "./pages/NotFound";
const FinUxMockups = lazyWithReload(() => import("./mockups/finux/FinUxMockups"));
const GrowthMockups = lazyWithReload(() => import("./mockups/growth/GrowthMockups"));

// Lazy loaded (behind auth or rarely visited)
const RedirectKeepQuery = ({ to }: { to: string }) => { const l = useLocation(); return <Navigate to={to + l.search + l.hash} replace />; };
const AuthPage = lazyWithReload(() => import("./pages/AuthPage"));
const ProductUpdatesPage = lazyWithReload(() => import('./pages/ProductUpdatesPage'));
const DemoWorkspace = lazyWithReload(() => import('./components/demo/DemoWorkspace'));
const ResetPasswordPage = lazyWithReload(() => import("./pages/ResetPasswordPage"));
const Dashboard = lazyWithReload(() => import("./pages/Dashboard"));
const CalendarPage = lazyWithReload(() => import("./pages/CalendarPage"));
const ClientsPage = lazyWithReload(() => import("./pages/ClientsPage"));
const ClientDetailPage = lazyWithReload(() => import("./pages/ClientDetailPage"));
const ClientSourcesPage = lazyWithReload(() => import("./pages/ClientSourcesPage"));
const GroupsPage = lazyWithReload(() => import("./pages/GroupsPage"));
const GroupDetailPage = lazyWithReload(() => import("./pages/GroupDetailPage"));
const ServicesPage = lazyWithReload(() => import("./pages/ServicesPage"));
const IncomePage = lazyWithReload(() => import("./pages/IncomePage"));
const ExpensesPage = lazyWithReload(() => import("./pages/ExpensesPage"));
const BreakevenPage = lazyWithReload(() => import("./pages/BreakevenPage"));
const FinancialOverviewPage = lazyWithReload(() => import("./pages/FinancialOverviewPage"));
const CostEfficiencyPage = lazyWithReload(() => import("./pages/CostEfficiencyPage"));
const PracticeOverviewPage = lazyWithReload(() => import("./pages/PracticeOverviewPage"));
const PaymentAuditPage = lazyWithReload(() => import("./pages/PaymentAuditPage"));
const InvoiceRegisterPage = lazyWithReload(() => import("./pages/InvoiceRegisterPage"));
const ReferralProgramPage = lazyWithReload(() => import("./pages/ReferralProgramPage"));
const SettingsPage = lazyWithReload(() => import("./pages/SettingsPage"));
const GoogleCalendarReturn = lazyWithReload(() => import("./pages/oauth/GoogleCalendarReturn"));
const PracticeProfilePage = lazyWithReload(() => import("./pages/PracticeProfilePage"));
const CalendarSettingsPage = lazyWithReload(() => import("./pages/CalendarSettingsPage"));
const FinanceSettingsPage = lazyWithReload(() => import("./pages/FinanceSettingsPage"));
const PrivacyPage = lazyWithReload(() => import("./pages/PrivacyPage"));
const TermsPage = lazyWithReload(() => import("./pages/TermsPage"));
const CookiePolicyPage = lazyWithReload(() => import("./pages/CookiePolicyPage"));
const RefundPolicyPage = lazyWithReload(() => import("./pages/RefundPolicyPage"));
const CareersPage = lazyWithReload(() => import("./pages/CareersPage"));
const AboutBrandPage = lazyWithReload(() => import("./pages/AboutBrandPage"));
const StartPracticeGuidePage = lazyWithReload(() => import("./pages/StartPracticeGuidePage"));
const AdminBookingRequestsPage = lazyWithReload(() => import("./pages/AdminBookingRequestsPage"));
const ConfirmSessionPage = lazyWithReload(() => import("./pages/ConfirmSessionPage"));
const PublicBookingPage = lazyWithReload(() => import("./pages/PublicBookingPage"));
const PublicGroupSignupPage = lazyWithReload(() => import("./pages/PublicGroupSignupPage"));
const BookingInboxPage = lazyWithReload(() => import("./pages/BookingInboxPage"));
const SupervisionPage = lazyWithReload(() => import("./pages/SupervisionPage"));
const DiagnosticsPage = lazyWithReload(() => import("./pages/DiagnosticsPage"));
const PlansPage = lazyWithReload(() => import("./pages/PlansPage"));
const PurchaseSuccessPage = lazyWithReload(() => import("./pages/PurchaseSuccessPage"));
const CheckoutPage = lazyWithReload(() => import("./pages/CheckoutPage"));

const AdminEmailPreviewPage = lazyWithReload(() => import("./pages/AdminEmailPreviewPage"));
const AdminUsersPage = lazyWithReload(() => import("./pages/AdminUsersPage"));
const AdminReviewsPage = lazyWithReload(() => import("./pages/AdminReviewsPage"));
const AdminSubscriptionsPage = lazyWithReload(() => import("./pages/AdminSubscriptionsPage"));
const AdminDomainsPage = lazyWithReload(() => import("./pages/AdminDomainsPage"));
const AdminAnalyticsPage = lazyWithReload(() => import("./pages/AdminAnalyticsPage"));
const AdminTestsPage = lazyWithReload(() => import("./pages/AdminTestsPage"));
const AdminSupportPage = lazyWithReload(() => import("./pages/AdminSupportPage"));
const AdminReferralPayoutsPage = lazyWithReload(() => import("./pages/AdminReferralPayoutsPage"));
const AdminLicenseRequestsPage = lazyWithReload(() => import("./pages/AdminLicenseRequestsPage"));
const AdminPaddleEventsPage = lazyWithReload(() => import("./pages/AdminPaddleEventsPage"));
const PublicTherapistProfilePage = lazyWithReload(() => import("./pages/PublicTherapistProfilePage"));
const ServerUpdatePage = lazyWithReload(() => import("./pages/ServerUpdatePage"));
const OAuthConsentPage = lazyWithReload(() => import("./pages/OAuthConsentPage"));
const AgreementTemplatesPage = lazyWithReload(() => import("./pages/AgreementTemplatesPage"));
const AgreementTemplateEditorPage = lazyWithReload(() => import("./pages/AgreementTemplateEditorPage"));
const PublicAgreementPage = lazyWithReload(() => import("./pages/PublicAgreementPage"));


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Avoid noisy refetches that block the main thread on tab focus /
      // reconnects. Hooks set their own staleTime when fresher data matters.
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
      staleTime: 30_000,
      gcTime: 5 * 60_000,
    },
  },
});

function PageFallback() {
  // Neutral shell: no text, no flash — just the app background while the
  // route chunk resolves.
  return <div className="min-h-screen bg-background" aria-hidden="true" />;
}

const App = () => {
  useEffect(() => {
    bootConsent();
  }, []);
  return (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <LanguageProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <RouteAnalytics />
            <CookieConsent />
            <MobileInstallPrompt />
            <AppErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Index />} />
                {PUBLIC_LANGUAGES.map(lang => <Route key={lang} path={`/${lang}`} element={<Index />} />)}
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/updates" element={<ProductUpdatesPage />} />
                <Route path="/demo" element={<DemoWorkspace />} />
                <Route path="/demo/:module" element={<DemoWorkspace />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />
                <Route path="/cookie-policy" element={<CookiePolicyPage />} />
                <Route path="/refund-policy" element={<RefundPolicyPage />} />
                <Route path="/careers" element={<CareersPage />} />
                <Route path="/about" element={<AboutBrandPage />} />
                <Route path="/guides/start-private-practice" element={<StartPracticeGuidePage />} />
                <Route path="/confirm-session" element={<ConfirmSessionPage />} />
                <Route path="/book/:token" element={<PublicBookingPage />} />
                <Route path="/group/:token" element={<PublicGroupSignupPage />} />
                <Route path="/therapist/:slug" element={<PublicTherapistProfilePage />} />
                <Route path="/agreement/:token" element={<PublicAgreementPage />} />
                <Route path="/server-update" element={<ServerUpdatePage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/.lovable/oauth/consent" element={<OAuthConsentPage />} />


                <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/calendar" element={<ProtectedRoute><CalendarPage /></ProtectedRoute>} />
                <Route path="/calendar/settings" element={<ProtectedRoute><CalendarSettingsPage /></ProtectedRoute>} />
                <Route path="/finances/settings" element={<ProtectedRoute><FinanceSettingsPage /></ProtectedRoute>} />
                <Route path="/clients" element={<ProtectedRoute><ClientsPage /></ProtectedRoute>} />
                <Route path="/clients/sources" element={<ProtectedRoute><ClientSourcesPage /></ProtectedRoute>} />
                <Route path="/clients/sources/:id" element={<ProtectedRoute><ClientSourcesPage /></ProtectedRoute>} />
                <Route path="/clients/:id" element={<ProtectedRoute><ClientDetailPage /></ProtectedRoute>} />
                <Route path="/groups" element={<ProtectedRoute><GroupsPage /></ProtectedRoute>} />
                <Route path="/groups/:id" element={<ProtectedRoute><GroupDetailPage /></ProtectedRoute>} />
                <Route path="/services" element={<ProtectedRoute><ServicesPage /></ProtectedRoute>} />

                {/* Finances module — available to all plans */}
                <Route path="/finances" element={<ProtectedRoute><PracticeOverviewPage /></ProtectedRoute>} />
                <Route path="/finances/overview" element={<ProtectedRoute><FinancialOverviewPage /></ProtectedRoute>} />
                <Route path="/finances/cost-efficiency" element={<ProtectedRoute><CostEfficiencyPage /></ProtectedRoute>} />
                <Route path="/payments" element={<ProtectedRoute><IncomePage /></ProtectedRoute>} />
                <Route path="/finances/income" element={<RedirectKeepQuery to="/payments" />} />
                <Route path="/finances/expenses" element={<ProtectedRoute><ExpensesPage /></ProtectedRoute>} />
                <Route path="/finances/breakeven" element={<ProtectedRoute><BreakevenPage /></ProtectedRoute>} />
                <Route path="/finances/payment-audit" element={<ProtectedRoute><PaymentAuditPage /></ProtectedRoute>} />
                <Route path="/finances/registers/invoices" element={<ProtectedRoute><InvoiceRegisterPage /></ProtectedRoute>} />
                <Route path="/referral" element={<ProtectedRoute><ReferralProgramPage /></ProtectedRoute>} />

                {/* Backwards-compatible redirects from old top-level routes */}
                <Route path="/income" element={<RedirectKeepQuery to="/payments" />} />
                <Route path="/expenses" element={<Navigate to="/finances/expenses" replace />} />
                <Route path="/breakeven" element={<Navigate to="/finances/breakeven" replace />} />
                <Route path="/financial" element={<Navigate to="/finances" replace />} />

                <Route path="/oauth/google-calendar/return" element={<GoogleCalendarReturn />} />
                <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
                <Route path="/settings/practice" element={<ProtectedRoute><PracticeProfilePage /></ProtectedRoute>} />
                <Route path="/settings/agreements" element={<ProtectedRoute><AgreementTemplatesPage /></ProtectedRoute>} />
                <Route path="/settings/agreements/version/:versionId" element={<ProtectedRoute><AgreementTemplateEditorPage /></ProtectedRoute>} />
                <Route path="/booking-inbox" element={<ProtectedRoute><BookingInboxPage /></ProtectedRoute>} />
                <Route path="/supervision" element={<ProtectedRoute><SupervisionPage /></ProtectedRoute>} />

                <Route path="/diagnostics" element={<ProtectedRoute><DiagnosticsPage /></ProtectedRoute>} />
                <Route path="/plans" element={<ProtectedRoute><PlansPage /></ProtectedRoute>} />
                <Route path="/purchase-success" element={<ProtectedRoute><PurchaseSuccessPage /></ProtectedRoute>} />
                <Route path="/admin/email-preview" element={<ProtectedRoute><AdminEmailPreviewPage /></ProtectedRoute>} />
                <Route path="/admin/booking-requests" element={<ProtectedRoute><AdminBookingRequestsPage /></ProtectedRoute>} />
                <Route path="/admin/users" element={<ProtectedRoute><AdminUsersPage /></ProtectedRoute>} />
                <Route path="/admin/reviews" element={<ProtectedRoute><AdminReviewsPage /></ProtectedRoute>} />
                <Route path="/admin/subscriptions" element={<ProtectedRoute><AdminSubscriptionsPage /></ProtectedRoute>} />
                <Route path="/admin/domains" element={<ProtectedRoute><AdminDomainsPage /></ProtectedRoute>} />
                <Route path="/admin/analytics" element={<ProtectedRoute><AdminAnalyticsPage /></ProtectedRoute>} />
                <Route path="/admin/tests" element={<ProtectedRoute><AdminTestsPage /></ProtectedRoute>} />
                <Route path="/admin/support" element={<ProtectedRoute><AdminSupportPage /></ProtectedRoute>} />
                <Route path="/admin/license-requests" element={<ProtectedRoute><AdminLicenseRequestsPage /></ProtectedRoute>} />
                <Route path="/admin/paddle-events" element={<ProtectedRoute><AdminPaddleEventsPage /></ProtectedRoute>} />
                <Route path="/admin/referral-payouts" element={<ProtectedRoute><AdminReferralPayoutsPage /></ProtectedRoute>} />
                {/* FIN-UX-01 mockups: fictional data, preview hosts only */}
                <Route path="/mockups/fin-ux-01" element={<FinUxMockups />} />
                <Route path="/mockups/fin-ux-01/:screen" element={<FinUxMockups />} />
                {/* ENG-01 preview states: fictional data, preview hosts only */}
                <Route path="/mockups/eng-01" element={<GrowthMockups />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
            </AppErrorBoundary>
            <SupportWidget />
          </BrowserRouter>
        </TooltipProvider>
      </LanguageProvider>
    </AuthProvider>
  </QueryClientProvider>
  );
};

export default App;
