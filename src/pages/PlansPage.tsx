import { isBillingPeriod, periodPricing } from "@/lib/subscriptionPricing";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, Check, CheckCircle2, Loader2, Sparkles, ArrowLeft, Trash2, ShieldCheck, Users, Star, Lock, RefreshCw, ChevronRight, ChevronDown, Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { useHasDemoData } from "@/hooks/useDemoWorkspace";
import { ConfirmDeleteDialog } from "@/components/ConfirmDeleteDialog";
import { useLanguage } from "@/i18n/LanguageContext";
import { track } from "@/lib/analytics";
import { getFreshAccessToken } from "@/lib/checkoutAuth";
import { isApprovedHost, openPaddleCheckout } from "@/lib/paddleCheckout";
import { campaignText, isCampaignPlan, SUPPORT_UA_PROMO_CODE } from "@/lib/supportUkraine";
import { useSupportUkraine } from "@/hooks/useSupportUkraine";
import { SupportUkrainePrice } from "@/components/campaign/SupportUkrainePrice";
import { SupportUkrainePromoInput } from "@/components/campaign/SupportUkrainePromoInput";
import { describeError } from "@/lib/errorMessages";
import { BrandName } from "@/components/BrandName";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { askSupport } from "@/lib/support";
import { usePracticeAccess } from '@/hooks/usePracticeAccess';
import { oc, soloFeatureKeys } from '@/lib/landingOfferCopy';
import { plansPaywallText } from "@/i18n/plansPaywallText";
import { PaddleCheckoutHelp } from "@/components/billing/PaddleCheckoutHelp";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

type Plan = {
  id: string;
  name: string;
  code: "solo" | "pro" | string;
  description: string | null;
};

type PlanPrice = {
  id: string;
  plan_id: string;
  billing_period: "monthly" | "quarterly" | "yearly";
  price: number;
  currency: string;
  stripe_price_id: string | null;
};

type BillingPeriod = "monthly" | "quarterly" | "yearly";

const PLAN_ORDER = ["solo", "pro"];
const HIGHLIGHTED_CODE = "solo";

function formatPrice(amount: number, currency: string) {
  const symbol = currency === "EUR" ? "€" : currency === "USD" ? "$" : currency + " ";
  if (amount === 0) return `${symbol}—`;
  return `${symbol}${amount.toFixed(amount % 1 === 0 ? 0 : 2)}`;
}

// Compute savings vs paying monthly for the same total period
function savingsVsMonthly(
  prices: PlanPrice[],
  planId: string,
  period: BillingPeriod,
): number | null {
  if (period === "monthly") return null;
  const monthly = prices.find((p) => p.plan_id === planId && p.billing_period === "monthly");
  const target = prices.find((p) => p.plan_id === planId && p.billing_period === period);
  if (!monthly || !target) return null;
  const months = period === "quarterly" ? 3 : 12;
  const baseline = Number(monthly.price) * months;
  if (baseline <= 0) return null;
  const pct = Math.round(((baseline - Number(target.price)) / baseline) * 100);
  return pct > 0 ? pct : null;
}

const MIGRATION_NOTE: Record<string, string> = {
  en: "You are moving your existing subscription to our new payment provider. Choose the same plan you have now — your price stays the same and your current access continues until the switch is complete.",
  uk: "Ви переносите наявну підписку до нової платіжної системи. Оберіть той самий тариф, що й зараз — ціна залишається такою самою, а доступ працює до завершення переходу.",
  ru: "Вы переносите текущую подписку в новую платёжную систему. Выберите тот же тариф — цена остаётся прежней, а доступ работает до завершения перехода.",
  pl: "Przenosisz istniejącą subskrypcję do nowego operatora płatności. Wybierz ten sam plan — cena pozostaje bez zmian, a dostęp działa do zakończenia przeniesienia.",
  fr: "Vous transférez votre abonnement vers notre nouveau prestataire de paiement. Choisissez le même forfait — le prix reste identique et votre accès continue jusqu'à la fin du transfert.",
};

export default function PlansPage() {
  const [searchParams] = useSearchParams();
  const isMigrating = searchParams.get("migrate") === "1";
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user, subscription, subscriptionError } = useAuth();
  const { t, lang } = useLanguage();
  const practiceAccess = usePracticeAccess();
  // Every account sees the same Solo/Pro offer as the landing page.
  const newPolicy = true;
  const qc = useQueryClient();
  const { data: hasDemoData } = useHasDemoData();
  const {
    eligible: campaignEligible,
    applyPromoCode,
    baseEventProps: campaignEventProps,
  } = useSupportUkraine();
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [prices, setPrices] = useState<PlanPrice[]>([]);
  const [period, setPeriod] = useState<BillingPeriod>(() => {
    const fromUrl = searchParams.get("period");
    if (isBillingPeriod(fromUrl)) return fromUrl;
    try {
      const saved = JSON.parse(localStorage.getItem("preferred_subscription") ?? "null");
      if (isBillingPeriod(saved?.period)) return saved.period;
    } catch { /* ignore */ }
    return "monthly";
  });
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [slowCheckout, setSlowCheckout] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);
  // Manually entered Paddle discount code (any active code from the Paddle account).
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoInfo, setPromoInfo] = useState<{ code: string; type: "percentage" | "flat"; amount: number; currency: string | null } | null>(null);
  const [promoChecking, setPromoChecking] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  // Plan whose personal discount Paddle could not apply (asks before full price).
  const [discountProblemPlanId, setDiscountProblemPlanId] = useState<string | null>(null);

  useEffect(() => {
    track("pricing_page_viewed", { surface: "in_app_plans" });
    try {
      if (new URLSearchParams(window.location.search).get("checkout") === "cancel") {
        track("stripe_checkout_cancelled", { surface: "in_app_plans", locale: lang });
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Personal discount kept for customers moved over from the old provider.
  // The server applies it at checkout; here it is shown before paying.
  const { data: personalDiscount } = useQuery({
    queryKey: ["personal-discount", user?.id],
    enabled: !!user,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase.functions.invoke("create-checkout", { body: { preview: true } });
      return ((data as any)?.discount ?? null) as
        | { code: string; planCode: string; billingPeriod: string; type: "percentage" | "flat"; amount: number }
        | null;
    },
  });

  const isPaid = subscription.subscribed || subscription.on_trial;
  const canClearDemo = !isPaid && Boolean(hasDemoData);

  // ── Landing-page copy is the SOURCE OF TRUTH ──────────────────────────────
  // Every string below is copied verbatim from the pricing section of
  // src/pages/LandingPage.tsx (LANDING_COPY + the RU map). Do not reword here:
  // change the landing page first, then mirror it back into this block.
  type L = "en" | "fr" | "uk" | "pl" | "ru";
  const L: L = (["en", "fr", "uk", "pl", "ru"] as const).includes(lang as L) ? (lang as L) : "en";
  const tr = (m: Record<L, string>) => m[L];

  const COPY = {
    discountProblemTitle: { en: "Your personal discount couldn't be applied", fr: "Votre remise personnelle n'a pas pu être appliquée", uk: "Не вдалося застосувати вашу персональну знижку", pl: "Nie udało się zastosować Twojego osobistego rabatu", ru: "Не удалось применить вашу персональную скидку" },
    discountProblemBody: { en: "You can continue at the regular price or contact support so we can restore your discount.", fr: "Vous pouvez continuer au prix normal ou contacter le support pour rétablir votre remise.", uk: "Можна продовжити за звичайною ціною або звернутися в підтримку, щоб ми відновили знижку.", pl: "Możesz kontynuować w cenie regularnej lub skontaktować się z pomocą, abyśmy przywrócili rabat.", ru: "Можно продолжить по обычной цене или обратиться в поддержку, чтобы мы восстановили скидку." },
    regularPrice: { en: "Regular price", fr: "Prix normal", uk: "Звичайна ціна", pl: "Cena regularna", ru: "Обычная цена" },
    payRegular: { en: "Pay regular price", fr: "Payer le prix normal", uk: "Оплатити за звичайною ціною", pl: "Zapłać cenę regularną", ru: "Оплатить по обычной цене" },
    contactSupport: { en: "Contact support", fr: "Contacter le support", uk: "Звернутися в підтримку", pl: "Skontaktuj się z pomocą", ru: "Связаться с поддержкой" },
    originalPrice: { en: "Original price", fr: "Prix d'origine", uk: "Початкова ціна", pl: "Cena pierwotna", ru: "Исходная цена" },
    discountLabel: { en: "Discount", fr: "Remise", uk: "Знижка", pl: "Rabat", ru: "Скидка" },
    finalPrice: { en: "Final price", fr: "Prix final", uk: "Кінцева ціна", pl: "Cena końcowa", ru: "Итоговая цена" },
    taxNote: { en: "Paddle may add VAT for your country at checkout.", fr: "Paddle peut ajouter la TVA de votre pays lors du paiement.", uk: "Paddle може додати ПДВ вашої країни під час оплати.", pl: "Paddle może doliczyć VAT Twojego kraju przy płatności.", ru: "Paddle может добавить НДС вашей страны при оплате." },
    personalDiscount: { en: "Your personal discount", fr: "Votre remise personnelle", uk: "Ваша персональна знижка", pl: "Twój osobisty rabat", ru: "Ваша персональная скидка" },
    mfaSecurity: { en: "MFA & data protection", fr: "MFA et protection des données", uk: "MFA та захист даних", pl: "MFA i ochrona danych", ru: "MFA и защита данных" },
    promoTitle: { en: "Have a promo code?", fr: "Vous avez un code promo ?", uk: "Маєте промокод?", pl: "Masz kod promocyjny?", ru: "Есть промокод?" },
    promoAppliedOk: { en: "Promo code applied", fr: "Code promo appliqué", uk: "Промокод застосовано", pl: "Kod promocyjny zastosowany", ru: "Промокод применён" },
    promoCheckFailed: { en: "Couldn't check the code right now. Please try again.", fr: "Impossible de vérifier le code pour le moment. Réessayez.", uk: "Не вдалося перевірити код. Спробуйте ще раз.", pl: "Nie udało się sprawdzić kodu. Spróbuj ponownie.", ru: "Не удалось проверить код. Попробуйте ещё раз." },
    promoBelowMin: { en: "This code lowers the price below the minimum the payment provider can charge. Try another code or a longer billing period.", fr: "Ce code réduit le prix sous le minimum facturable par le prestataire de paiement. Essayez un autre code ou une période plus longue.", uk: "Цей код знижує ціну нижче мінімальної суми, яку може списати платіжна система. Спробуйте інший код або довший період.", pl: "Ten kod obniża cenę poniżej minimalnej kwoty, jaką może pobrać operator płatności. Spróbuj innego kodu lub dłuższego okresu.", ru: "Этот код снижает цену ниже минимальной суммы, которую может списать платёжная система. Попробуйте другой код или более длинный период." },
    promoPlaceholder: { en: "Enter code", fr: "Saisir le code", uk: "Введіть код", pl: "Wpisz kod", ru: "Введите код" },
    promoApply: { en: "Apply", fr: "Appliquer", uk: "Застосувати", pl: "Zastosuj", ru: "Применить" },
    promoRemove: { en: "Remove", fr: "Retirer", uk: "Прибрати", pl: "Usuń", ru: "Убрать" },
    promoApplied: { en: "Code applied. The discount is shown at payment.", fr: "Code appliqué. La remise s'affiche au paiement.", uk: "Код застосовано. Знижку буде видно під час оплати.", pl: "Kod zastosowany. Rabat zobaczysz przy płatności.", ru: "Код применён. Скидка будет видна при оплате." },
    promoInvalidTitle: { en: "Promo code not valid", fr: "Code promo non valide", uk: "Промокод недійсний", pl: "Kod promocyjny nieprawidłowy", ru: "Промокод недействителен" },
    promoInvalidBody: { en: "Check the code and try again, or continue without it.", fr: "Vérifiez le code et réessayez, ou continuez sans lui.", uk: "Перевірте код і спробуйте ще раз або продовжте без нього.", pl: "Sprawdź kod i spróbuj ponownie lub kontynuuj bez niego.", ru: "Проверьте код и попробуйте снова или продолжите без него." },
    billedMonthly: { en: "Billed monthly", fr: "Facturé mensuellement", uk: "Оплата щомісяця", pl: "Rozliczane co miesiąc", ru: "Оплата ежемесячно" },
    billedQuarterly: { en: "Billed every 3 months", fr: "Facturé tous les 3 mois", uk: "Оплата раз на 3 місяці", pl: "Rozliczane co 3 miesiące", ru: "Оплата раз в 3 месяца" },
    savingsLabel: { en: "Save", fr: "Économie", uk: "Економія", pl: "Oszczędzasz", ru: "Экономия" },
    billedYearly: { en: "Billed yearly", fr: "Facturé annuellement", uk: "Оплата раз на рік", pl: "Rozliczane co rok", ru: "Оплата раз в год" },
    docsNote: {
      en: "*Client document management is in development. Informed consent is already available.",
      fr: "*La gestion des documents clients est en développement. Le consentement éclairé est déjà disponible.",
      uk: "*Керування документами клієнтів у розробці. Поінформована згода вже доступна.",
      pl: "*Zarządzanie dokumentami klientów jest w budowie. Świadoma zgoda jest już dostępna.",
      ru: "*Управление документами клиентов в разработке. Информированное согласие уже доступно.",
    },
    free: {
      name: { en: "Free Starter", fr: "Free Starter", uk: "Free Starter", pl: "Free Starter", ru: "Free Starter" },
      foreverBadge: { en: "Free forever", fr: "Gratuit pour toujours", uk: "Безкоштовно назавжди", pl: "Za darmo na zawsze", ru: "Бесплатно навсегда" },
      noCard: { en: "No card required.", fr: "Sans carte bancaire.", uk: "Без картки.", pl: "Bez karty.", ru: "Без банковской карты." },
      pill: { en: "Up to 5 active clients", fr: "Jusqu'à 5 clients actifs", uk: "До 5 активних клієнтів", pl: "Do 5 aktywnych klientów", ru: "До 5 активных клиентов" },
      f2: { en: "Core Solo .Bizz functionality included", fr: "Fonctionnalités Solo .Bizz essentielles incluses", uk: "Базовий функціонал Solo .Bizz включено", pl: "Podstawowa funkcjonalność Solo .Bizz w zestawie", ru: "Базовый функционал Solo .Bizz включён" },
      f3: { en: "Calendar, clients, payments, reminders", fr: "Calendrier, clients, paiements, rappels", uk: "Календар, клієнти, оплати, нагадування", pl: "Kalendarz, klienci, płatności, przypomnienia", ru: "Календарь, клиенты, оплаты, напоминания" },
      f4: { en: "Basic income overview (full financial reports on paid plans)", fr: "Aperçu des revenus de base (rapports complets sur les offres payantes)", uk: "Базовий огляд доходу (повні фінансові звіти — у платних тарифах)", pl: "Podstawowy przegląd przychodów (pełne raporty w planach płatnych)", ru: "Базовый обзор дохода (полные финансовые отчёты — в платных тарифах)" },
      f5: { en: "Forever free, no card required", fr: "Gratuit pour toujours, sans carte", uk: "Назавжди безкоштовно, без картки", pl: "Za darmo na zawsze, bez karty", ru: "Навсегда бесплатно, без карты" },
      availableByDefault: {
        en: "Included by default — no action needed.",
        fr: "Inclus par défaut — aucune action requise.",
        uk: "Доступно за замовчуванням — без додаткових дій.",
        pl: "Dostępne domyślnie — bez dodatkowych działań.",
        ru: "Доступно по умолчанию — без дополнительных действий.",
      },
    },
    solo: {
      name: { en: "Solo Practice", fr: "Solo Practice", uk: "Solo Practice", pl: "Solo Practice", ru: "Solo Practice" },
      badge: { en: "Best for practice", fr: "Idéal pour la pratique", uk: "Найкраще для практики", pl: "Najlepsze dla praktyki", ru: "Лучший выбор для практики" },
      pill: { en: "Up to 20 active clients", fr: "Jusqu'à 20 clients actifs", uk: "До 20 активних клієнтів", pl: "Do 20 aktywnych klientów", ru: "До 20 активных клиентов" },
      f3: { en: "Clients, payments, debts and reminders", fr: "Clients, paiements, dettes et rappels", uk: "Клієнти, оплати, борги та нагадування", pl: "Klienci, płatności, długi i przypomnienia", ru: "Клиенты, оплаты, долги и напоминания" },
      f4: { en: "Financial analytics & reports", fr: "Analytique financière et rapports", uk: "Фінансова аналітика та звіти", pl: "Analityka finansowa i raporty", ru: "Финансовая аналитика и отчёты" },
      f5: { en: "Cancel anytime", fr: "Annulation à tout moment", uk: "Скасування будь-коли", pl: "Anulowanie w dowolnej chwili", ru: "Отмена в любой момент" },
      f6: { en: "Calendar and online booking", fr: "Calendrier et réservation en ligne", uk: "Календар та онлайн-запис", pl: "Kalendarz i rezerwacja online", ru: "Календарь и онлайн-запись" },
      f7: { en: "Client document management*", fr: "Gestion des documents clients*", uk: "Керування документами клієнтів*", pl: "Zarządzanie dokumentami klientów*", ru: "Управление документами клиентов*" },
      f8: { en: "Informed consent document available", fr: "Document de consentement éclairé disponible", uk: "Доступна поінформована згода", pl: "Dostępny dokument świadomej zgody", ru: "Доступно информированное согласие" },
      cta: { en: "Choose Solo Practice", fr: "Choisir Solo Practice", uk: "Обрати Solo Practice", pl: "Wybierz Solo Practice", ru: "Выбрать Solo Practice" },
    },
    pro: {
      name: { en: "Pro Practice", fr: "Pro Practice", uk: "Pro Practice", pl: "Pro Practice", ru: "Pro Practice" },
      badge: { en: "For a growing practice", fr: "Pour une pratique en croissance", uk: "Для практики, що росте", pl: "Dla rosnącej praktyki", ru: "Для растущей практики" },
      pill: { en: "Unlimited active clients", fr: "Clients actifs illimités", uk: "Необмежена кількість клієнтів", pl: "Nieograniczona liczba klientów", ru: "Неограниченное число клиентов" },
      f3: { en: "Priority support", fr: "Support prioritaire", uk: "Пріоритетна підтримка", pl: "Wsparcie priorytetowe", ru: "Приоритетная поддержка" },
      f4: { en: "Custom onboarding consultations", fr: "Consultations d'onboarding personnalisées", uk: "Індивідуальні консультації з налаштування", pl: "Indywidualne konsultacje wdrożeniowe", ru: "Индивидуальные консультации по настройке" },
      f5: { en: "All Solo Practice functionality", fr: "Toutes les fonctionnalités Solo Practice", uk: "Увесь функціонал Solo Practice", pl: "Cała funkcjonalność Solo Practice", ru: "Весь функционал Solo Practice" },
      f6: { en: "Group sessions and supervision", fr: "Séances de groupe et supervision", uk: "Групові сесії та супервізія", pl: "Sesje grupowe i superwizja", ru: "Групповые сессии и супервизия" },
      f7: { en: "Advanced financial control, invoices and printing", fr: "Contrôle financier avancé, factures et impression", uk: "Розширений фінансовий контроль, рахунки та друк", pl: "Zaawansowana kontrola finansów, faktury i druk", ru: "Расширенный финансовый контроль, счета и печать" },
      f8: { en: "Client document management*", fr: "Gestion des documents clients*", uk: "Керування документами клієнтів*", pl: "Zarządzanie dokumentami klientów*", ru: "Управление документами клиентов*" },
      cta: { en: "Choose Pro Practice", fr: "Choisir Pro Practice", uk: "Обрати Pro Practice", pl: "Wybierz Pro Practice", ru: "Выбрать Pro Practice" },
    },
    heroTitle: {
      en: "Choose the plan that fits you\nChoose a plan based on the number of active clients — not on missing features.",
      fr: "Choisissez le forfait qui vous convient\nChoisissez un forfait en fonction du nombre de clients actifs — pas des fonctionnalités manquantes.",
      uk: "Оберіть план, який підходить саме вам\nОберіть план за кількістю активних клієнтів — а не за відсутніми функціями.",
      pl: "Wybierz plan odpowiedni dla Ciebie\nWybierz plan na podstawie liczby aktywnych klientów — a nie brakujących funkcji.",
      ru: "Выберите план, который подходит именно вам\nВыбирайте план по количеству активных клиентов — а не по отсутствующим функциям.",
    },
    heroSubtitle: {
      en: "Solo .Bizz gives every independent professional a complete practice management system from the very first session.",
      fr: "Solo .Bizz offre à chaque professionnel indépendant un système complet de gestion de pratique dès la première séance.",
      uk: "Solo .Bizz дає кожному незалежному спеціалісту повну систему управління практикою з першої сесії.",
      pl: "Solo .Bizz daje każdemu niezależnemu specjaliście kompletny system zarządzania praktyką już od pierwszej sesji.",
      ru: "Solo .Bizz даёт каждому независимому специалисту полноценную систему управления практикой с самой первой сессии.",
    },
    selectedLabel: { en: "Selected", fr: "Sélectionné", uk: "Обрано", pl: "Wybrany", ru: "Выбрано" },
    trustPay: { en: "Secure payment via Paddle", fr: "Paiement sécurisé via Paddle", uk: "Безпечна оплата через Paddle", pl: "Bezpieczna płatność przez Paddle", ru: "Безопасная оплата через Paddle" },
    trustPaySub: { en: "Your data is protected", fr: "Vos données sont protégées", uk: "Ваші дані захищені", pl: "Twoje dane są chronione", ru: "Ваши данные защищены" },
    trustCancel: { en: "Cancel anytime", fr: "Annulation à tout moment", uk: "Скасування будь-коли", pl: "Anulowanie w dowolnej chwili", ru: "Отмена в любой момент" },
    trustCancelSub: { en: "No extra questions", fr: "Sans questions inutiles", uk: "Без зайвих питань", pl: "Bez zbędnych pytań", ru: "Без лишних вопросов" },
    trustPrivacy: { en: "Data privacy", fr: "Confidentialité des données", uk: "Конфіденційність даних", pl: "Prywatność danych", ru: "Конфиденциальность данных" },
    trustPrivacySub: { en: "GDPR compliant", fr: "Conforme au RGPD", uk: "Відповідно до GDPR", pl: "Zgodnie z GDPR", ru: "В соответствии с GDPR" },
  };

  const periodLabels: Record<BillingPeriod, string> = { monthly: t("plans.monthly"), quarterly: t("plans.quarterly"), yearly: t("plans.yearly") };
  const periodSuffix: Record<BillingPeriod, string> = { monthly: t("plans.month" as any), quarterly: t("plans.threeMonths" as any), yearly: t("plans.year" as any) };
  // Bullet order mirrors the landing pricing cards exactly.
  const planFeatures: Record<string, string[]> = {
    solo: newPolicy ? oc(lang,'soloFeatures').split('|') : [tr(COPY.solo.f6), tr(COPY.solo.f3), tr(COPY.solo.f4), tr(COPY.solo.f7), tr(COPY.solo.f8), tr(COPY.mfaSecurity), tr(COPY.solo.f5)],
    pro: newPolicy ? oc(lang,'proFeatures').split('|') : [tr(COPY.pro.f5), tr(COPY.pro.f6), tr(COPY.pro.f7), tr(COPY.pro.f8), tr(COPY.pro.f3), tr(COPY.pro.f4), tr(COPY.mfaSecurity)],
  };
  // Short list shown on the card; the full list above sits behind "show all".
  const planHighlights: Record<string, string[]> = {
    solo: oc(lang, 'soloHighlights').split('|'),
    pro: oc(lang, 'proHighlights').split('|'),
  };
  const paywall = plansPaywallText(lang);
  const planNames: Record<string, string> = {
    solo: tr(COPY.solo.name),
    pro: tr(COPY.pro.name),
  };
  const planPills: Record<string, string> = {
    solo: newPolicy ? oc(lang,'unlimited') : tr(COPY.solo.pill),
    pro: tr(COPY.pro.pill),
  };
  const planBadges: Record<string, string> = {
    solo: tr(COPY.solo.badge),
    pro: tr(COPY.pro.badge),
  };
  const planCtas: Record<string, string> = {
    solo: tr(COPY.solo.cta),
    pro: tr(COPY.pro.cta),
  };
  const freeFeatures = [tr(COPY.free.f2), tr(COPY.free.f3), tr(COPY.free.f4), tr(COPY.free.f5), tr(COPY.mfaSecurity)];
  const freePill = tr(COPY.free.pill);



  const checkHasRealData = async (): Promise<boolean> => {
    const tables = ["clients", "appointments", "income", "expenses"] as const;
    const results = await Promise.all(
      tables.map((t) =>
        supabase.from(t).select("id", { count: "exact", head: true }).eq("is_demo", false),
      ),
    );
    return results.some((r) => (r.count ?? 0) > 0);
  };

  const requestClearDemo = async () => {
    if (!user?.id) return;
    setClearing(true);
    try {
      const hasReal = await checkHasRealData();
      if (hasReal) {
        toast({
          title: t("plans.cantClearTitle"),
          description: t("plans.cantClearDesc"),
          variant: "destructive",
        });
        return;
      }
      setConfirmClearOpen(true);
    } catch (e: any) {
      toast({ title: t("plans.checkFailed"), description: describeError(e?.message ?? String(e)), variant: "destructive" });
    } finally {
      setClearing(false);
    }
  };

  const handleClearDemo = async () => {
    if (!user?.id) return;
    setClearing(true);
    try {
      const hasReal = await checkHasRealData();
      if (hasReal) {
        toast({
          title: t("plans.cantClearTitle"),
          description: t("plans.cantClearAborted"),
          variant: "destructive",
        });
        setConfirmClearOpen(false);
        return;
      }
      const { error } = await supabase.rpc("cleanup_demo_workspace", { p_user_id: user.id });
      if (error) throw error;
      toast({ title: t("plans.demoCleared"), description: t("plans.demoClearedDesc") });
      qc.invalidateQueries();
      sessionStorage.setItem(`demo_seed_attempted:${user.id}`, "1");
    } catch (e: any) {
      toast({ title: t("plans.failedClear"), description: describeError(e?.message ?? String(e)), variant: "destructive" });
    } finally {
      setClearing(false);
      setConfirmClearOpen(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const [plansRes, pricesRes] = await Promise.all([
        supabase.from("plans").select("id,name,code,description").eq("is_active", true),
        supabase
          .from("plan_prices")
          .select("id,plan_id,billing_period,price,currency,stripe_price_id")
          .eq("is_active", true),
      ]);
      if (cancelled) return;
      if (plansRes.error) toast({ title: t("plans.failedLoadPlans"), description: describeError(plansRes.error.message), variant: "destructive" });
      if (pricesRes.error) toast({ title: t("plans.failedLoadPrices"), description: describeError(pricesRes.error.message), variant: "destructive" });
      setPlans((plansRes.data ?? []) as Plan[]);
      setPrices((pricesRes.data ?? []) as PlanPrice[]);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  // Sort plans by predefined order: Solo → Pro
  const orderedPlans = useMemo(() => {
    const sorted = [...plans].sort((a, b) => {
      const ai = PLAN_ORDER.indexOf(a.code);
      const bi = PLAN_ORDER.indexOf(b.code);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });
    return sorted;
  }, [plans]);

  const priceFor = (planId: string, p: BillingPeriod) =>
    prices.find((pr) => pr.plan_id === planId && pr.billing_period === p);

  const availablePeriods = useMemo<BillingPeriod[]>(() => {
    const set = new Set<BillingPeriod>();
    prices.forEach((p) => set.add(p.billing_period));
    const order: BillingPeriod[] = ["monthly", "quarterly", "yearly"];
    const filtered = order.filter((p) => set.has(p));
    return filtered.length ? filtered : ["monthly"];
  }, [prices]);

  useEffect(() => {
    if (!availablePeriods.includes(period)) setPeriod(availablePeriods[0]);
  }, [availablePeriods, period]);

  const startCheckout = async (planId: string, opts: { acceptRegularPrice?: boolean } = {}) => {
    if (continuing) return; // guard against double-click
    const selectedPlan = plans.find((plan) => plan.id === planId);
    if (!selectedPlan) {
      toast({
        title: t("plans.checkoutUnavailable"),
        description: t("plans.checkoutChooseAgain"),
        variant: "destructive",
      });
      return;
    }
    setSelectedPlanId(planId);
    setContinuing(true);
    setSlowCheckout(false);

    const startedAt = Date.now();
    const baseProps = {
      plan_id: selectedPlan.id,
      plan_name: selectedPlan.code,
      plan_type: selectedPlan.code,
      billing_period: period,
      language: lang,
    } as const;

    track("cta_clicked", { ...baseProps, action: "plan_selected" });
    track("tariff_selected", baseProps);
    track("checkout_started", baseProps);
    track("stripe_checkout_opened", baseProps);
    track("stripe_checkout_started", { ...baseProps, locale: lang, campaign_applied: campaignEligible });
    if (campaignEligible && isCampaignPlan(selectedPlan.code)) {
      track("support_ukraine_plan_selected", { ...campaignEventProps, ...baseProps });
      track("support_ukraine_checkout_started", { ...campaignEventProps, ...baseProps });
    }

    // Persist a durable funnel event so admin analytics can show "Visited Stripe".
    // Fire-and-forget — never block the checkout flow on this insert.
    void (async () => {
      try {
        const { data: auth } = await supabase.auth.getUser();
        const uid = auth?.user?.id;
        if (!uid) return;
        await supabase.from("user_activity_events").insert({
          user_id: uid,
          event_name: "stripe_checkout_started",
          event_metadata: {
            plan_code: selectedPlan.code,
            billing_period: period,
            locale: lang,
          },
        });
      } catch {
        /* analytics-only; ignore */
      }
    })();

    // After 5s without a redirect, surface a soft warning to reassure the user.
    const slowTimer = window.setTimeout(() => setSlowCheckout(true), 5000);

    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) {
        window.clearTimeout(slowTimer);
        navigate(`/auth?plan=${selectedPlan.code}`);
        return;
      }
      const { data, error } = await supabase.functions.invoke("create-checkout", {
        headers: { Authorization: `Bearer ${accessToken}` },
        body: {
          planCode: selectedPlan.code,
          billingPeriod: period,
          withTrial: false,
          locale: lang,
          // A manually entered code wins; otherwise the backend re-validates
          // campaign eligibility and pre-applies the campaign coupon.
          promoCode: appliedPromo ?? (campaignEligible ? SUPPORT_UA_PROMO_CODE : null),
          acceptRegularPrice: opts.acceptRegularPrice === true,
        },
      });
      const durationMs = Date.now() - startedAt;
      if (error) {
        let serverMsg: string | undefined;
        let serverCode: string | undefined;
        try {
          const ctx: any = (error as any).context;
          if (ctx && typeof ctx.json === "function") {
            const j = await ctx.json();
            serverMsg = j?.error;
            serverCode = j?.code;
          }
        } catch {
          // ignore — fall back to error.message
        }
        if (serverCode === "invalid_promo_code") {
          window.clearTimeout(slowTimer);
          setSlowCheckout(false);
          setContinuing(false);
          setAppliedPromo(null);
          setPromoInfo(null);
          toast({
            title: tr(COPY.promoInvalidTitle),
            description: tr(COPY.promoInvalidBody),
            variant: "destructive",
          });
          return;
        }
        if (serverCode === "discount_below_minimum") {
          window.clearTimeout(slowTimer);
          setSlowCheckout(false);
          setContinuing(false);
          toast({ title: tr(COPY.promoInvalidTitle), description: tr(COPY.promoBelowMin), variant: "destructive" });
          return;
        }
        if (serverCode === "personal_discount_unavailable") {
          window.clearTimeout(slowTimer);
          setSlowCheckout(false);
          setContinuing(false);
          setDiscountProblemPlanId(planId);
          return;
        }
        if (serverCode === "checkout_not_enabled") {
          window.clearTimeout(slowTimer);
          setSlowCheckout(false);
          setContinuing(false);
          toast({
            title: t("plans.checkoutFailed"),
            description: t("plans.checkoutNotEnabled"),
            variant: "destructive",
          });
          return;
        }
        if (serverCode === "already_subscribed") {
          window.clearTimeout(slowTimer);
          toast({ title: t("plans.alreadySubscribed") || "You're already subscribed", description: serverMsg });
          navigate("/settings");
          return;
        }
        track("cta_clicked", {
          ...baseProps,
          action: "checkout_session_create_failed",
          duration_ms: durationMs,
          error_message: serverMsg || error.message,
        });
        throw new Error(serverMsg || error.message || "Checkout failed");
      }

      if (data?.transactionId || data?.url) {
        track("cta_clicked", {
          ...baseProps,
          action: "checkout_session_create_success",
          duration_ms: durationMs,
        });
        window.clearTimeout(slowTimer);
        // Non-approved origins (preview) cannot host the overlay: continue on
        // the production domain, which opens Paddle immediately.
        if (!data.transactionId || !isApprovedHost(window.location.host)) {
          track("cta_clicked", { ...baseProps, action: "checkout_redirect_started" });
          window.location.href = data.url;
          return;
        }
        await openPaddleCheckout(data.transactionId, lang, {
          onCompleted: () => {
            track("checkout_completed", { ...baseProps, surface: "in_app_plans" });
            track("payment_succeeded", { ...baseProps, surface: "in_app_plans" });
            navigate("/purchase-success");
          },
          onClosed: () => {
            setContinuing(false);
            setSlowCheckout(false);
            track("stripe_checkout_cancelled", { ...baseProps, surface: "in_app_plans" });
          },
          onError: () => {
            setContinuing(false);
            setSlowCheckout(false);
            track("payment_failed", { ...baseProps, surface: "in_app_plans" });
          },
        });
        track("cta_clicked", { ...baseProps, action: "checkout_overlay_opened" });
        return;
      }
      throw new Error("No checkout URL returned");
    } catch (e: any) {
      window.clearTimeout(slowTimer);
      setSlowCheckout(false);
      toast({
        title: t("plans.checkoutFailed"),
        description: describeError(e?.message ?? String(e)),
        variant: "destructive",
      });
      setContinuing(false);
    }
  };


  return (
    <AppLayout>
      <div className="animate-fade-in bg-muted/30 min-h-screen">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <button
            onClick={() => navigate("/settings")}
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("plans.backToSettings")}
          </button>
        </div>

        {isMigrating && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
              {MIGRATION_NOTE[lang] ?? MIGRATION_NOTE.en}
            </div>
          </div>
        )}

        <section className="px-4 sm:px-6 pt-4 pb-8 sm:pb-10">
          <div className="max-w-6xl mx-auto">
            <header className="text-center mb-6 space-y-1.5">
              <BrandName className="block text-xl font-bold text-foreground" />
              <h1 className="text-xl sm:text-2xl font-bold text-foreground leading-tight">
                {tr(COPY.heroTitle).split("\n")[0]}
              </h1>
              <p className="text-sm text-muted-foreground">
                {tr(COPY.heroTitle).split("\n")[1]}
              </p>
              <p className="text-sm text-muted-foreground max-w-xl mx-auto">
                {tr(COPY.heroSubtitle)}
              </p>
            </header>



            {subscriptionError && (
              <div className="mx-auto max-w-4xl mb-8 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-destructive">
                <div className="flex items-start gap-3">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold">{t("plans.billingError")}</p>
                    <p className="text-sm text-destructive">{subscriptionError}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Billing period toggle (landing style) */}
            {availablePeriods.length > 1 && (
              <div className="flex justify-center mb-10">
                <div className="inline-flex rounded-full border border-border bg-card p-1 shadow-sm">
                  {availablePeriods.map((p) => {
                    const isActive = period === p;
                    // Discount badge mirrors the landing switcher: real savings vs monthly.
                    const refPlanId = orderedPlans.find((pl) => pl.code === HIGHLIGHTED_CODE)?.id ?? orderedPlans[0]?.id;
                    const savePct = refPlanId ? savingsVsMonthly(prices, refPlanId, p) : null;
                    const saveLabel = savePct ? `−${savePct}%` : null;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPeriod(p)}
                        className={cn(
                          "relative px-4 sm:px-5 py-2 rounded-full text-sm font-medium transition-all",
                          isActive
                            ? "bg-primary text-primary-foreground shadow"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {periodLabels[p]}
                        {saveLabel && (
                          <span
                            className={cn(
                              "ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold",
                              isActive
                                ? "bg-primary-foreground/20 text-primary-foreground"
                                : "bg-emerald-100 text-emerald-700"
                            )}
                          >
                            {saveLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Plan grid (landing style) */}
            {loading ? (
              <div className="flex items-center justify-center py-24">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : orderedPlans.length === 0 ? (
              <div className="text-center py-16 bg-card border border-border rounded-2xl">
                <p className="text-muted-foreground">{t("plans.loadingNone")}</p>
              </div>
            ) : (
              <div className={cn('grid gap-x-5 gap-y-0 mx-auto pt-4', newPolicy ? 'max-w-4xl md:grid-cols-2' : 'max-w-6xl md:grid-cols-3')}>
                {/* Free Starter card */}
                {!newPolicy && <div className="relative p-6 rounded-2xl bg-card border border-border flex flex-col">
                  <h3 className="text-lg font-semibold text-foreground">{tr(COPY.free.name)}</h3>

                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-4xl font-bold text-foreground">€0</span>
                    <span className="text-muted-foreground text-sm">/ {periodSuffix["monthly"]}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tr(COPY.free.foreverBadge)} · {tr(COPY.free.noCard)}
                  </p>

                  <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-lg bg-muted/60 border border-border">
                    <Users className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-sm font-medium text-foreground">{freePill}</span>
                  </div>

                  <ul className="mt-4 space-y-2 flex-1">
                    {freeFeatures.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-foreground">
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-muted-foreground" />
                        <span className="text-sm leading-snug">{f}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-6 text-xs text-muted-foreground text-center">
                    {tr(COPY.free.availableByDefault)}
                  </p>
                </div>}


                {orderedPlans.map((plan) => {
                  const price = priceFor(plan.id, period);
                  const isHighlighted = plan.code === HIGHLIGHTED_CODE;
                  const isSelected = selectedPlanId === plan.id;
                  const features = planFeatures[plan.code] ?? [];
                  const pill = planPills[plan.code];
                  const equivPerMonth =
                    price && period !== "monthly"
                      ? Number(price.price) / (period === "quarterly" ? 3 : 12)
                      : null;
                  const billedLabel =
                    period === "monthly"
                      ? tr(COPY.billedMonthly)
                      : period === "quarterly"
                        ? tr(COPY.billedQuarterly)
                        : tr(COPY.billedYearly);
                  const isSolo = plan.code === "solo";
                  const isPro = plan.code === "pro";
                  const bulletColor = isSolo
                    ? "text-primary"
                    : isPro
                      ? "text-emerald-500"
                      : "text-muted-foreground";
                  const displayName = planNames[plan.code] || plan.name;
                  // description intentionally omitted for a compact card layout
                  const badgeText = planBadges[plan.code];
                  const ctaText = planCtas[plan.code] || t("plans.continueSelect");
                  const highlights = planHighlights[plan.code] ?? features.slice(0, 4);
                  const helpId = `paddle-help-${plan.code}`;

                  return (
                    <article
                      key={plan.id}
                      data-testid={`plan-card-${plan.code}`}
                      aria-labelledby={`plan-name-${plan.code}`}
                      className={cn(
                        "relative mb-5 grid row-span-5 grid-rows-subgrid gap-y-0 rounded-2xl bg-card p-5 text-left transition-shadow sm:p-6",
                        isSelected
                          ? "border-2 border-primary ring-4 ring-primary/15 shadow-lg"
                          : isHighlighted
                            ? "border-2 border-primary/50 shadow-md"
                            : "border border-border shadow-sm",
                      )}
                    >
                      <div>
                        {(isSelected || badgeText) && (
                          <span
                            className={cn(
                              "mb-3 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
                              isSelected
                                ? "bg-primary text-primary-foreground"
                                : isPro
                                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border border-primary/30 bg-primary/10 text-primary",
                            )}
                          >
                            {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Star className="h-3.5 w-3.5 shrink-0" />}
                            <span className="truncate">{isSelected ? tr(COPY.selectedLabel) : badgeText}</span>
                          </span>
                        )}
                        <h3 id={`plan-name-${plan.code}`} className="text-lg font-semibold text-foreground">{displayName}</h3>
                      </div>

                      <div className="mt-3" data-testid="plan-price">
                          {price && ((promoInfo && (promoInfo.type === "percentage" || !promoInfo.currency || promoInfo.currency === price.currency)) || (personalDiscount && personalDiscount.planCode === plan.code && personalDiscount.billingPeriod === period)) ? (() => {
                            const usedDiscount = (promoInfo && (promoInfo.type === "percentage" || !promoInfo.currency || promoInfo.currency === price.currency)) ? promoInfo : personalDiscount!;
                            const base = Number(price.price);
                            const final = Math.max(0, usedDiscount.type === "percentage"
                              ? base * (1 - usedDiscount.amount / 100)
                              : base - usedDiscount.amount);
                            return (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-baseline gap-2">
                                  <span className="text-4xl font-bold text-foreground">{formatPrice(Number(final.toFixed(2)), price.currency)}</span>
                                  <span className="text-muted-foreground text-sm">/ {periodSuffix[period]}</span>
                                  <span className="text-sm text-muted-foreground line-through">{formatPrice(base, price.currency)}</span>
                                </div>
                                <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">
                                  {(promoInfo ? tr(COPY.discountLabel) : tr(COPY.personalDiscount))} −{usedDiscount.type === "percentage"
                                    ? `${usedDiscount.amount}%`
                                    : formatPrice(usedDiscount.amount, price.currency)}
                                </span>
                                <dl className="mt-2 space-y-0.5 rounded-lg border border-border bg-muted/40 p-2 text-xs">
                                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{displayName}</dt><dd className="font-medium text-foreground">{billedLabel}</dd></div>
                                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{tr(COPY.originalPrice)}</dt><dd className="text-foreground">{formatPrice(base, price.currency)} {price.currency}</dd></div>
                                  <div className="flex justify-between gap-2"><dt className="text-muted-foreground">{tr(COPY.discountLabel)} ({usedDiscount.code})</dt><dd className="text-foreground">−{formatPrice(Number((base - final).toFixed(2)), price.currency)}</dd></div>
                                  <div className="flex justify-between gap-2"><dt className="font-semibold text-foreground">{tr(COPY.finalPrice)}</dt><dd className="font-semibold text-foreground">{formatPrice(Number(final.toFixed(2)), price.currency)} {price.currency}</dd></div>
                                  <p className="pt-1 text-muted-foreground">{tr(COPY.taxNote)}</p>
                                </dl>
                              </div>
                            );
                          })() : price ? (
                            <SupportUkrainePrice
                              lang={lang}
                              standardPrice={Number(price.price)}
                              cycle={period}
                              perLabel={`/ ${periodSuffix[period]}`}
                              eligible={campaignEligible && isCampaignPlan(plan.code)}
                              currencyFormat={(n) => formatPrice(n, price.currency)}
                            />
                          ) : (
                            <div className="flex items-baseline gap-1">
                              <span className="text-4xl font-bold text-foreground">—</span>
                              <span className="text-muted-foreground text-base">/ {periodSuffix[period]}</span>
                            </div>
                          )}
                        <p className="mt-1 text-xs text-muted-foreground">
                          {campaignEligible && isCampaignPlan(plan.code)
                            ? billedLabel
                            : equivPerMonth !== null && price
                              ? `${billedLabel} · ≈ ${formatPrice(Number(equivPerMonth.toFixed(2)), price.currency)} / ${periodSuffix["monthly"]}`
                              : billedLabel}
                        </p>
                        {price && period !== "monthly" && !(campaignEligible && isCampaignPlan(plan.code)) && (() => {
                          const monthly = priceFor(plan.id, "monthly");
                          if (!monthly) return null;
                          const pr = periodPricing(Number(monthly.price), period);
                          const savings = Number((pr.original - Number(price.price)).toFixed(2));
                          if (savings <= 0) return null;
                          return (
                            <p className="mt-1 text-xs text-muted-foreground">
                              <s>{formatPrice(pr.original, price.currency)}</s> · {tr(COPY.savingsLabel)} {formatPrice(savings, price.currency)}
                            </p>
                          );
                        })()}
                        <p className="mt-1 text-xs text-muted-foreground" data-testid="plan-renewal">{paywall.renews[period]}</p>
                      </div>

                      <ul className="mt-5 space-y-2.5" data-testid="plan-highlights">
                        {highlights.map((f) => (
                          <li key={f} className="flex items-start gap-2.5 text-foreground">
                            <CheckCircle2 className={cn("mt-0.5 h-4 w-4 shrink-0", bulletColor)} aria-hidden="true" />
                            <span className="text-sm leading-snug">{f}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-6">
                        <Button
                          type="button"
                          size="lg"
                          variant={isHighlighted || isSelected ? "default" : "outline"}
                          onClick={() => startCheckout(plan.id)}
                          disabled={continuing}
                          aria-describedby={helpId}
                          className={cn(
                            "h-12 w-full rounded-xl text-base font-semibold",
                            !(isHighlighted || isSelected) && "border-primary text-primary hover:bg-primary/10 hover:text-primary",
                          )}
                        >
                          {isSelected && continuing ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              {slowCheckout ? t("plans.checkoutSlowWarning") : t("plans.openingCheckout")}
                            </>
                          ) : (
                            ctaText
                          )}
                        </Button>
                        <PaddleCheckoutHelp id={helpId} className="mt-2" />
                      </div>

                      <Collapsible className="mt-4 border-t border-border pt-2">
                        <CollapsibleTrigger className="group -mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-lg px-2 text-left text-sm font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          <span className="group-data-[state=open]:hidden">{paywall.showAll}</span>
                          <span className="hidden group-data-[state=open]:inline">{paywall.hideAll}</span>
                          <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{paywall.allIncluded}</p>
                          <ul className="mt-2 space-y-2 pb-1">
                            {features.map((f) => (
                              <li key={f} className="flex items-start gap-2.5 text-foreground">
                                <Check className={cn("mt-0.5 h-4 w-4 shrink-0", bulletColor)} aria-hidden="true" />
                                <span className="text-sm leading-snug">{f}</span>
                              </li>
                            ))}
                          </ul>
                        </CollapsibleContent>
                      </Collapsible>
                    </article>
                  );
                })}

              </div>
            )}

            {!loading && orderedPlans.length > 0 && (
              <p className="mt-1 text-center text-xs text-muted-foreground">{tr(COPY.docsNote)}</p>
            )}

            {/* Promo code — any active discount code from the payment provider */}
            {!loading && orderedPlans.length > 0 && (
              <div className="mt-8 mx-auto w-full max-w-md rounded-2xl border border-border bg-card p-5">
                <label htmlFor="promo-code" className="block text-sm font-medium text-foreground">
                  {tr(COPY.promoTitle)}
                </label>
                <div className="mt-3 flex gap-2">
                  <Input
                    id="promo-code"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase().slice(0, 40))}
                    placeholder={tr(COPY.promoPlaceholder)}
                    disabled={Boolean(appliedPromo)}
                    autoComplete="off"
                    spellCheck={false}
                    className="uppercase"
                  />
                  {appliedPromo ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setAppliedPromo(null);
                        setPromoInfo(null);
                        setPromoInput("");
                      }}
                    >
                      {tr(COPY.promoRemove)}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={promoInput.trim().length < 3 || promoChecking}
                      onClick={async () => {
                        const code = promoInput.trim().toUpperCase();
                        setPromoChecking(true);
                        setPromoError(null);
                        try {
                          const { data } = await supabase.functions.invoke("create-checkout", { body: { preview: true, promoCode: code } });
                          const promo = (data as any)?.promo;
                          if (promo) {
                            setAppliedPromo(code);
                            setPromoInfo(promo);
                          } else {
                            setPromoError((data as any)?.code === "promo_check_failed" ? tr(COPY.promoCheckFailed) : tr(COPY.promoInvalidBody));
                          }
                        } catch {
                          setPromoError(tr(COPY.promoCheckFailed));
                        } finally {
                          setPromoChecking(false);
                        }
                      }}
                    >
                      {promoChecking ? <Loader2 className="h-4 w-4 animate-spin" /> : tr(COPY.promoApply)}
                    </Button>
                  )}
                </div>
                {appliedPromo && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    {tr(COPY.promoAppliedOk)}{promoInfo ? ` · ${appliedPromo} · −${promoInfo.type === "percentage" ? `${promoInfo.amount}%` : `${promoInfo.amount} ${promoInfo.currency ?? ""}`}` : ""}
                  </p>
                )}
                {promoError && !appliedPromo && <p className="mt-2 text-xs text-destructive">{promoError}</p>}
              </div>
            )}


            {/* Trust row */}
            <div className="mt-10 pt-8 border-t border-border grid gap-6 sm:grid-cols-3 max-w-4xl mx-auto">
              {[
                { icon: Lock, title: tr(COPY.trustPay), sub: tr(COPY.trustPaySub) },
                { icon: RefreshCw, title: tr(COPY.trustCancel), sub: tr(COPY.trustCancelSub) },
                { icon: ShieldCheck, title: tr(COPY.trustPrivacy), sub: tr(COPY.trustPrivacySub) },
              ].map(({ icon: Icon, title, sub }) => (
                <div key={title} className="flex items-start gap-3 justify-center sm:justify-start">
                  <Icon className="h-5 w-5 text-muted-foreground shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-foreground">{title}</p>
                    <p className="text-xs text-muted-foreground">{sub}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>


        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
          {/* Footer — trust messages live in the trust row above, not repeated here */}
          <div className="flex justify-end">
            {canClearDemo && (
              <Button
                variant="outline"
                size="lg"
                onClick={requestClearDemo}
                disabled={clearing}
              >
                <Trash2 className="h-4 w-4" />
                {clearing ? t("plans.clearing") : t("plans.clearDemo")}
              </Button>
            )}
          </div>
        </div>
      </div>


      <ConfirmDeleteDialog
        open={confirmClearOpen}
        onOpenChange={setConfirmClearOpen}
        onConfirm={handleClearDemo}
        loading={clearing}
        title={t("plans.confirmClearTitle")}
        description={t("plans.confirmClearDesc")}
      />
      <AlertDialog open={!!discountProblemPlanId} onOpenChange={(o) => { if (!o) setDiscountProblemPlanId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr(COPY.discountProblemTitle)}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr(COPY.discountProblemBody)}
              {(() => {
                const pr = discountProblemPlanId ? priceFor(discountProblemPlanId, period) : null;
                return pr ? (
                  <span className="mt-3 block font-semibold text-foreground">
                    {tr(COPY.regularPrice)}: {formatPrice(Number(pr.price), pr.currency)} {pr.currency} / {periodSuffix[period]}
                  </span>
                ) : null;
              })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => askSupport({ module: "Subscription", action: "personal_discount_unavailable" })}>
              {tr(COPY.contactSupport)}
            </AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              const id = discountProblemPlanId;
              setDiscountProblemPlanId(null);
              if (id) void startCheckout(id, { acceptRegularPrice: true });
            }}>
              {tr(COPY.payRegular)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
