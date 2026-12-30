import type { AppLanguage } from "./translations";

type Period = "monthly" | "quarterly" | "yearly";
type Dict = {
  showAll: string;
  hideAll: string;
  allIncluded: string;
  renews: Record<Period, string>;
};

const TEXT: Record<AppLanguage, Dict> = {
  en: {
    showAll: "Show everything included",
    hideAll: "Hide the full list",
    allIncluded: "Everything included",
    renews: {
      monthly: "Renews automatically every month. Cancel anytime.",
      quarterly: "Renews automatically every 3 months. Cancel anytime.",
      yearly: "Renews automatically every year. Cancel anytime.",
    },
  },
  uk: {
    showAll: "Показати всі можливості",
    hideAll: "Згорнути повний перелік",
    allIncluded: "Усе, що входить у тариф",
    renews: {
      monthly: "Автоматично продовжується щомісяця. Скасувати можна будь-коли.",
      quarterly: "Автоматично продовжується кожні 3 місяці. Скасувати можна будь-коли.",
      yearly: "Автоматично продовжується щороку. Скасувати можна будь-коли.",
    },
  },
  pl: {
    showAll: "Pokaż wszystko, co zawiera plan",
    hideAll: "Zwiń pełną listę",
    allIncluded: "Wszystko w tym planie",
    renews: {
      monthly: "Odnawia się automatycznie co miesiąc. Anulujesz w dowolnej chwili.",
      quarterly: "Odnawia się automatycznie co 3 miesiące. Anulujesz w dowolnej chwili.",
      yearly: "Odnawia się automatycznie co rok. Anulujesz w dowolnej chwili.",
    },
  },
  de: {
    showAll: "Alle enthaltenen Funktionen anzeigen",
    hideAll: "Vollständige Liste ausblenden",
    allIncluded: "Alles im Tarif enthalten",
    renews: {
      monthly: "Verlängert sich automatisch jeden Monat. Jederzeit kündbar.",
      quarterly: "Verlängert sich automatisch alle 3 Monate. Jederzeit kündbar.",
      yearly: "Verlängert sich automatisch jedes Jahr. Jederzeit kündbar.",
    },
  },
  fr: {
    showAll: "Afficher tout ce qui est inclus",
    hideAll: "Masquer la liste complète",
    allIncluded: "Tout ce qui est inclus",
    renews: {
      monthly: "Renouvellement automatique chaque mois. Annulation à tout moment.",
      quarterly: "Renouvellement automatique tous les 3 mois. Annulation à tout moment.",
      yearly: "Renouvellement automatique chaque année. Annulation à tout moment.",
    },
  },
  ru: {
    showAll: "Показать все возможности",
    hideAll: "Свернуть полный список",
    allIncluded: "Всё, что входит в тариф",
    renews: {
      monthly: "Автоматически продлевается каждый месяц. Отменить можно в любой момент.",
      quarterly: "Автоматически продлевается каждые 3 месяца. Отменить можно в любой момент.",
      yearly: "Автоматически продлевается каждый год. Отменить можно в любой момент.",
    },
  },
};

export const plansPaywallText = (lang: AppLanguage): Dict => TEXT[lang] ?? TEXT.en;

/**
 * Paddle's payment form has no Ukrainian version, so Ukrainian users see it in
 * English. This short note names the English fields; other languages get the
 * form in their own language (or English) and need no note.
 */
export type PaddleFieldHelp = { title: string; fields: Array<{ en: string; meaning: string }> };

export function paddleFieldHelp(lang: AppLanguage): PaddleFieldHelp | null {
  if (lang !== "uk") return null;
  return {
    title: "Форма оплати Paddle відкриється англійською:",
    fields: [
      { en: "Country", meaning: "країна" },
      { en: "ZIP / Postal code", meaning: "поштовий індекс" },
      { en: "Subscribe now / Pay", meaning: "підтвердити оплату" },
    ],
  };
}
