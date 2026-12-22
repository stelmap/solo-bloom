export interface IncomeClientText {
  column: string; noClient: string; archived: string;
  searchPlaceholder: string; openClient: (name: string) => string;
  found: (shown: number, all: number) => string; loadError: string;
}
const T: Record<string, IncomeClientText> = {
  uk: { column: "Клієнт", noClient: "Без клієнта", archived: "архів", searchPlaceholder: "Пошук за клієнтом або описом", openClient: (n) => `Відкрити картку клієнта: ${n}`, found: (s, a) => `Знайдено записів: ${s} із ${a} за період`, loadError: "Не вдалося завантажити дохід. Оновіть сторінку." },
  en: { column: "Client", noClient: "No client", archived: "archived", searchPlaceholder: "Search by client or description", openClient: (n) => `Open client card: ${n}`, found: (s, a) => `Entries found: ${s} of ${a} in the period`, loadError: "Could not load income. Please refresh the page." },
  ru: { column: "Клиент", noClient: "Без клиента", archived: "архив", searchPlaceholder: "Поиск по клиенту или описанию", openClient: (n) => `Открыть карточку клиента: ${n}`, found: (s, a) => `Найдено записей: ${s} из ${a} за период`, loadError: "Не удалось загрузить доход. Обновите страницу." },
  pl: { column: "Klient", noClient: "Bez klienta", archived: "archiwum", searchPlaceholder: "Szukaj po kliencie lub opisie", openClient: (n) => `Otwórz kartę klienta: ${n}`, found: (s, a) => `Znalezione wpisy: ${s} z ${a} w okresie`, loadError: "Nie udało się wczytać przychodów. Odśwież stronę." },
  fr: { column: "Client", noClient: "Sans client", archived: "archivé", searchPlaceholder: "Rechercher par client ou description", openClient: (n) => `Ouvrir la fiche client : ${n}`, found: (s, a) => `Entrées trouvées : ${s} sur ${a} pour la période`, loadError: "Impossible de charger les revenus. Actualisez la page." },
  de: { column: "Klient", noClient: "Ohne Klient", archived: "archiviert", searchPlaceholder: "Nach Klient oder Beschreibung suchen", openClient: (n) => `Klientenkarte öffnen: ${n}`, found: (s, a) => `Gefundene Einträge: ${s} von ${a} im Zeitraum`, loadError: "Einnahmen konnten nicht geladen werden. Bitte Seite neu laden." },
};
export const incomeClientText = (lang: unknown): IncomeClientText => T[String(lang || "en").toLowerCase().slice(0, 2)] ?? T.en;
