export interface AdminRegistrationsText {
  tabSubscriptions: string; tabRegistrations: string;
  search: string; refresh: string; loading: string; empty: string; loadError: string;
  colUser: string; colRegistered: string; colTrialEnd: string; colDaysLeft: string; colStatus: string;
  noName: string; noDate: string; until: (date: string) => string; days: (n: number) => string;
  shown: (shown: number, all: number) => string;
  filter: Record<"all" | "trial_active" | "ending_soon" | "trial_ended" | "no_trial" | "paid_or_licence", string>;
  status: Record<"licence" | "paid" | "trial_active" | "trial_ended" | "no_trial", string>;
  stat: Record<"total" | "trial_active" | "ending_soon" | "trial_ended" | "no_trial" | "paid_or_licence", string>;
}
const T: Record<string, AdminRegistrationsText> = {
  uk: {
    tabSubscriptions: "Підписки", tabRegistrations: "Реєстрації та пробний період",
    search: "Пошук за іменем або email", refresh: "Оновити", loading: "Завантаження…", empty: "Нічого не знайдено", loadError: "Не вдалося завантажити реєстрації.",
    colUser: "Користувач", colRegistered: "Зареєстровано", colTrialEnd: "Кінець пробного періоду", colDaysLeft: "Залишилось", colStatus: "Доступ",
    noName: "Без імені", noDate: "—", until: (d) => `до ${d}`, days: (n) => `${n} дн.`,
    shown: (s, a) => `Показано ${s} із ${a}`,
    filter: { all: "Усі", trial_active: "Активний пробний період", ending_soon: "Завершується за 3 дні", trial_ended: "Пробний період завершився", no_trial: "Без пробного періоду", paid_or_licence: "Оплата або ліцензія" },
    status: { licence: "Ліцензія", paid: "Оплачено", trial_active: "Пробний період", trial_ended: "Пробний період завершився", no_trial: "Без пробного періоду" },
    stat: { total: "Усього реєстрацій", trial_active: "Активний пробний", ending_soon: "Завершується за 3 дні", trial_ended: "Пробний завершився", no_trial: "Без пробного", paid_or_licence: "Оплата або ліцензія" },
  },
  en: {
    tabSubscriptions: "Subscriptions", tabRegistrations: "Registrations and trial",
    search: "Search by name or email", refresh: "Refresh", loading: "Loading…", empty: "Nothing found", loadError: "Could not load registrations.",
    colUser: "User", colRegistered: "Registered", colTrialEnd: "Trial ends", colDaysLeft: "Remaining", colStatus: "Access",
    noName: "No name", noDate: "—", until: (d) => `until ${d}`, days: (n) => `${n} d`,
    shown: (s, a) => `Showing ${s} of ${a}`,
    filter: { all: "All", trial_active: "Active trial", ending_soon: "Ending within 3 days", trial_ended: "Trial ended", no_trial: "No trial", paid_or_licence: "Paid or licence" },
    status: { licence: "Licence", paid: "Paid", trial_active: "Trial", trial_ended: "Trial ended", no_trial: "No trial" },
    stat: { total: "Total registrations", trial_active: "Active trial", ending_soon: "Ending within 3 days", trial_ended: "Trial ended", no_trial: "No trial", paid_or_licence: "Paid or licence" },
  },
  ru: {
    tabSubscriptions: "Подписки", tabRegistrations: "Регистрации и пробный период",
    search: "Поиск по имени или email", refresh: "Обновить", loading: "Загрузка…", empty: "Ничего не найдено", loadError: "Не удалось загрузить регистрации.",
    colUser: "Пользователь", colRegistered: "Зарегистрирован", colTrialEnd: "Конец пробного периода", colDaysLeft: "Осталось", colStatus: "Доступ",
    noName: "Без имени", noDate: "—", until: (d) => `до ${d}`, days: (n) => `${n} дн.`,
    shown: (s, a) => `Показано ${s} из ${a}`,
    filter: { all: "Все", trial_active: "Активный пробный период", ending_soon: "Заканчивается за 3 дня", trial_ended: "Пробный период закончился", no_trial: "Без пробного периода", paid_or_licence: "Оплата или лицензия" },
    status: { licence: "Лицензия", paid: "Оплачено", trial_active: "Пробный период", trial_ended: "Пробный период закончился", no_trial: "Без пробного периода" },
    stat: { total: "Всего регистраций", trial_active: "Активный пробный", ending_soon: "Заканчивается за 3 дня", trial_ended: "Пробный закончился", no_trial: "Без пробного", paid_or_licence: "Оплата или лицензия" },
  },
  pl: {
    tabSubscriptions: "Subskrypcje", tabRegistrations: "Rejestracje i okres próbny",
    search: "Szukaj po imieniu lub e-mailu", refresh: "Odśwież", loading: "Wczytywanie…", empty: "Nic nie znaleziono", loadError: "Nie udało się wczytać rejestracji.",
    colUser: "Użytkownik", colRegistered: "Zarejestrowano", colTrialEnd: "Koniec okresu próbnego", colDaysLeft: "Pozostało", colStatus: "Dostęp",
    noName: "Bez imienia", noDate: "—", until: (d) => `do ${d}`, days: (n) => `${n} dni`,
    shown: (s, a) => `Pokazano ${s} z ${a}`,
    filter: { all: "Wszystkie", trial_active: "Aktywny okres próbny", ending_soon: "Kończy się w ciągu 3 dni", trial_ended: "Okres próbny zakończony", no_trial: "Bez okresu próbnego", paid_or_licence: "Płatność lub licencja" },
    status: { licence: "Licencja", paid: "Opłacone", trial_active: "Okres próbny", trial_ended: "Okres próbny zakończony", no_trial: "Bez okresu próbnego" },
    stat: { total: "Wszystkie rejestracje", trial_active: "Aktywny okres próbny", ending_soon: "Kończy się w ciągu 3 dni", trial_ended: "Okres próbny zakończony", no_trial: "Bez okresu próbnego", paid_or_licence: "Płatność lub licencja" },
  },
  fr: {
    tabSubscriptions: "Abonnements", tabRegistrations: "Inscriptions et période d'essai",
    search: "Rechercher par nom ou e-mail", refresh: "Actualiser", loading: "Chargement…", empty: "Aucun résultat", loadError: "Impossible de charger les inscriptions.",
    colUser: "Utilisateur", colRegistered: "Inscription", colTrialEnd: "Fin de l'essai", colDaysLeft: "Restant", colStatus: "Accès",
    noName: "Sans nom", noDate: "—", until: (d) => `jusqu'au ${d}`, days: (n) => `${n} j`,
    shown: (s, a) => `${s} sur ${a} affichés`,
    filter: { all: "Tous", trial_active: "Essai en cours", ending_soon: "Se termine sous 3 jours", trial_ended: "Essai terminé", no_trial: "Sans essai", paid_or_licence: "Payé ou licence" },
    status: { licence: "Licence", paid: "Payé", trial_active: "Essai", trial_ended: "Essai terminé", no_trial: "Sans essai" },
    stat: { total: "Total des inscriptions", trial_active: "Essai en cours", ending_soon: "Se termine sous 3 jours", trial_ended: "Essai terminé", no_trial: "Sans essai", paid_or_licence: "Payé ou licence" },
  },
  de: {
    tabSubscriptions: "Abonnements", tabRegistrations: "Registrierungen und Testzeitraum",
    search: "Nach Name oder E-Mail suchen", refresh: "Aktualisieren", loading: "Wird geladen…", empty: "Nichts gefunden", loadError: "Registrierungen konnten nicht geladen werden.",
    colUser: "Nutzer", colRegistered: "Registriert", colTrialEnd: "Ende des Testzeitraums", colDaysLeft: "Verbleibend", colStatus: "Zugang",
    noName: "Ohne Namen", noDate: "—", until: (d) => `bis ${d}`, days: (n) => `${n} T.`,
    shown: (s, a) => `${s} von ${a} angezeigt`,
    filter: { all: "Alle", trial_active: "Aktiver Testzeitraum", ending_soon: "Endet in 3 Tagen", trial_ended: "Testzeitraum beendet", no_trial: "Kein Testzeitraum", paid_or_licence: "Bezahlt oder Lizenz" },
    status: { licence: "Lizenz", paid: "Bezahlt", trial_active: "Testzeitraum", trial_ended: "Testzeitraum beendet", no_trial: "Kein Testzeitraum" },
    stat: { total: "Registrierungen gesamt", trial_active: "Aktiver Testzeitraum", ending_soon: "Endet in 3 Tagen", trial_ended: "Testzeitraum beendet", no_trial: "Kein Testzeitraum", paid_or_licence: "Bezahlt oder Lizenz" },
  },
};
export const adminRegistrationsText = (lang: unknown): AdminRegistrationsText => T[String(lang || "en").toLowerCase().slice(0, 2)] ?? T.en;
