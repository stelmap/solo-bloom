import type { AppLanguage } from "@/i18n/translations";

const en = {
  morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening", subtitle: "Your practice overview for today",
  practice: "Practice this month", meetings: "Meetings conducted", ofPlanned: "of {n} planned", clients: "Active clients", hours: "Therapy hours", hoursShort: "h", occupancy: "Monthly occupancy",
  today: "Today's schedule", tz: "Time zone", now: "Now", completed: "Completed", group: "Group", openCalendar: "Open calendar", shown: "Showing {a}–{b} of {n}", earlier: "Earlier meetings", later: "Later meetings",
  emptyTitle: "No meetings scheduled for today", emptyDesc: "Your day is free. Add a meeting or share your booking link so clients can book an appointment.", share: "Share booking link", copied: "Booking link copied",
  income: "Income this month", expected: "planned income — scheduled meetings, not yet earned", received: "received", ofExpected: "of planned", finances: "Open finances",
  attention: "Needs attention", pending: "Booking requests", pendingSub: "Review and confirm new requests.", groupApps: "Group applications", groupAppsSub: "Review and decide on new applications.", unpaid: "Unpaid meetings", unpaidSub: "{n} · {amount} outstanding", noNext: "Clients without a next meeting", noNextSub: "Schedule a follow-up.", lastMeeting: "Last meeting {d}", noMeetingYet: "No meetings yet", schedule: "Schedule",
  prepaid: "Prepayments ending", prepaidSub: "{n} clients with a low balance", left: "{n} prepaid meetings left", viewAll: "View all", allTitle: "You're all caught up", allDesc: "Booking requests, outstanding payments, follow-up meetings and prepayments will appear here when they need your attention.", error: "Could not load this section.", retry: "Retry",
};
type Dict = typeof en;
const DICTS: Record<AppLanguage, Dict> = {
  en,
  uk: {
    morning: "Доброго ранку", afternoon: "Добрий день", evening: "Добрий вечір", subtitle: "Огляд вашої практики сьогодні",
    practice: "Практика за місяць", meetings: "Проведено зустрічей", ofPlanned: "із {n} запланованих", clients: "Активних клієнтів", hours: "Годин терапії", hoursShort: "год", occupancy: "Заповненість місяця",
    today: "Розклад на сьогодні", tz: "Часовий пояс", now: "Зараз", completed: "Проведено", group: "Група", openCalendar: "Відкрити календар", shown: "Показано {a}–{b} із {n}", earlier: "Попередні зустрічі", later: "Наступні зустрічі",
    emptyTitle: "Сьогодні зустрічей не заплановано", emptyDesc: "Ваш день вільний. Додайте зустріч або поділіться посиланням для запису, щоб клієнти могли забронювати час.", share: "Поділитися посиланням", copied: "Посилання для запису скопійовано",
    income: "Дохід за місяць", expected: "запланований дохід — за запланованими зустрічами, ще не зароблено", received: "отримано", ofExpected: "від запланованого", finances: "Відкрити фінанси",
    attention: "Потребує уваги", pending: "Запити на бронювання", pendingSub: "Перегляньте та підтвердьте нові запити.", groupApps: "Заявки в групи", groupAppsSub: "Перегляньте нові заявки та прийміть рішення.", unpaid: "Неоплачені зустрічі", unpaidSub: "{n} · борг {amount}", noNext: "Клієнти без наступної зустрічі", noNextSub: "Заплануйте продовження.", lastMeeting: "Остання зустріч {d}", noMeetingYet: "Зустрічей ще не було", schedule: "Запланувати",
    prepaid: "Передплата завершується", prepaidSub: "Клієнтів із малим залишком: {n}", left: "Залишилось передплачених зустрічей: {n}", viewAll: "Переглянути всі", allTitle: "Немає нових завдань", allDesc: "Усе під контролем! Запити на бронювання, неоплачені зустрічі, наступні зустрічі та передплати відображатимуться тут, коли потребуватимуть вашої уваги.", error: "Не вдалося завантажити розділ.", retry: "Повторити",
  },
  ru: {
    morning: "Доброе утро", afternoon: "Добрый день", evening: "Добрый вечер", subtitle: "Обзор вашей практики сегодня",
    practice: "Практика за месяц", meetings: "Проведено встреч", ofPlanned: "из {n} запланированных", clients: "Активных клиентов", hours: "Часов терапии", hoursShort: "ч", occupancy: "Заполненность месяца",
    today: "Расписание на сегодня", tz: "Часовой пояс", now: "Сейчас", completed: "Проведено", group: "Группа", openCalendar: "Открыть календарь", shown: "Показано {a}–{b} из {n}", earlier: "Предыдущие встречи", later: "Следующие встречи",
    emptyTitle: "Сегодня встреч не запланировано", emptyDesc: "Ваш день свободен. Добавьте встречу или поделитесь ссылкой для записи, чтобы клиенты могли забронировать время.", share: "Поделиться ссылкой", copied: "Ссылка для записи скопирована",
    income: "Доход за месяц", expected: "запланированный доход — по запланированным встречам, ещё не заработано", received: "получено", ofExpected: "от запланированного", finances: "Открыть финансы",
    attention: "Требует внимания", pending: "Запросы на бронирование", pendingSub: "Просмотрите и подтвердите новые запросы.", groupApps: "Заявки в группы", groupAppsSub: "Просмотрите новые заявки и примите решение.", unpaid: "Неоплаченные встречи", unpaidSub: "{n} · долг {amount}", noNext: "Клиенты без следующей встречи", noNextSub: "Запланируйте продолжение.", lastMeeting: "Последняя встреча {d}", noMeetingYet: "Встреч ещё не было", schedule: "Запланировать",
    prepaid: "Предоплата заканчивается", prepaidSub: "Клиентов с малым остатком: {n}", left: "Осталось предоплаченных встреч: {n}", viewAll: "Смотреть все", allTitle: "Новых задач нет", allDesc: "Всё под контролем! Запросы, неоплаченные встречи, следующие встречи и предоплаты появятся здесь, когда потребуют вашего внимания.", error: "Не удалось загрузить раздел.", retry: "Повторить",
  },
  pl: {
    morning: "Dzień dobry", afternoon: "Dzień dobry", evening: "Dobry wieczór", subtitle: "Przegląd Twojej praktyki na dziś",
    practice: "Praktyka w tym miesiącu", meetings: "Odbyte spotkania", ofPlanned: "z {n} zaplanowanych", clients: "Aktywni klienci", hours: "Godziny terapii", hoursShort: "h", occupancy: "Obłożenie miesiąca",
    today: "Plan na dziś", tz: "Strefa czasowa", now: "Teraz", completed: "Odbyte", group: "Grupa", openCalendar: "Otwórz kalendarz", shown: "Pokazano {a}–{b} z {n}", earlier: "Wcześniejsze spotkania", later: "Późniejsze spotkania",
    emptyTitle: "Brak spotkań na dziś", emptyDesc: "Twój dzień jest wolny. Dodaj spotkanie lub udostępnij link do rezerwacji, aby klienci mogli zarezerwować termin.", share: "Udostępnij link", copied: "Link do rezerwacji skopiowany",
    income: "Przychód w tym miesiącu", expected: "planowany przychód — z zaplanowanych spotkań, jeszcze nie zarobiony", received: "otrzymano", ofExpected: "planowanego", finances: "Otwórz finanse",
    attention: "Wymaga uwagi", pending: "Prośby o rezerwację", pendingSub: "Przejrzyj i potwierdź nowe prośby.", groupApps: "Zgłoszenia do grup", groupAppsSub: "Przejrzyj nowe zgłoszenia i podejmij decyzję.", unpaid: "Nieopłacone spotkania", unpaidSub: "{n} · do zapłaty {amount}", noNext: "Klienci bez kolejnego spotkania", noNextSub: "Zaplanuj kontynuację.", lastMeeting: "Ostatnie spotkanie {d}", noMeetingYet: "Brak spotkań", schedule: "Zaplanuj",
    prepaid: "Przedpłata się kończy", prepaidSub: "Klienci z niskim saldem: {n}", left: "Pozostało opłaconych spotkań: {n}", viewAll: "Zobacz wszystkie", allTitle: "Wszystko załatwione", allDesc: "Prośby o rezerwację, zaległe płatności, kolejne spotkania i przedpłaty pojawią się tutaj, gdy będą wymagać uwagi.", error: "Nie udało się wczytać sekcji.", retry: "Ponów",
  },
  de: {
    morning: "Guten Morgen", afternoon: "Guten Tag", evening: "Guten Abend", subtitle: "Ihre Praxis heute im Überblick",
    practice: "Praxis diesen Monat", meetings: "Durchgeführte Termine", ofPlanned: "von {n} geplant", clients: "Aktive Klient:innen", hours: "Therapiestunden", hoursShort: "Std.", occupancy: "Monatsauslastung",
    today: "Heutiger Plan", tz: "Zeitzone", now: "Jetzt", completed: "Durchgeführt", group: "Gruppe", openCalendar: "Kalender öffnen", shown: "{a}–{b} von {n}", earlier: "Frühere Termine", later: "Spätere Termine",
    emptyTitle: "Heute sind keine Termine geplant", emptyDesc: "Ihr Tag ist frei. Fügen Sie einen Termin hinzu oder teilen Sie Ihren Buchungslink.", share: "Buchungslink teilen", copied: "Buchungslink kopiert",
    income: "Einnahmen diesen Monat", expected: "geplante Einnahmen — aus geplanten Terminen, noch nicht verdient", received: "erhalten", ofExpected: "der geplanten", finances: "Finanzen öffnen",
    attention: "Erfordert Aufmerksamkeit", pending: "Buchungsanfragen", pendingSub: "Neue Anfragen prüfen und bestätigen.", groupApps: "Gruppenanmeldungen", groupAppsSub: "Neue Anmeldungen prüfen und entscheiden.", unpaid: "Unbezahlte Termine", unpaidSub: "{n} · offen {amount}", noNext: "Klient:innen ohne nächsten Termin", noNextSub: "Folgetermin planen.", lastMeeting: "Letzter Termin {d}", noMeetingYet: "Noch keine Termine", schedule: "Planen",
    prepaid: "Vorauszahlung endet", prepaidSub: "Klient:innen mit niedrigem Guthaben: {n}", left: "Verbleibende vorausbezahlte Termine: {n}", viewAll: "Alle anzeigen", allTitle: "Alles erledigt", allDesc: "Buchungsanfragen, offene Zahlungen, Folgetermine und Vorauszahlungen erscheinen hier, wenn sie Ihre Aufmerksamkeit brauchen.", error: "Bereich konnte nicht geladen werden.", retry: "Erneut versuchen",
  },
  fr: {
    morning: "Bonjour", afternoon: "Bon après-midi", evening: "Bonsoir", subtitle: "Aperçu de votre cabinet aujourd’hui",
    practice: "Activité du mois", meetings: "Rendez-vous réalisés", ofPlanned: "sur {n} prévus", clients: "Clients actifs", hours: "Heures de thérapie", hoursShort: "h", occupancy: "Taux de remplissage",
    today: "Programme du jour", tz: "Fuseau horaire", now: "Maintenant", completed: "Réalisé", group: "Groupe", openCalendar: "Ouvrir le calendrier", shown: "{a}–{b} sur {n}", earlier: "Rendez-vous précédents", later: "Rendez-vous suivants",
    emptyTitle: "Aucun rendez-vous aujourd’hui", emptyDesc: "Votre journée est libre. Ajoutez un rendez-vous ou partagez votre lien de réservation.", share: "Partager le lien", copied: "Lien de réservation copié",
    income: "Revenus du mois", expected: "revenus prévus — rendez-vous planifiés, pas encore gagnés", received: "reçus", ofExpected: "des prévus", finances: "Ouvrir les finances",
    attention: "À traiter", pending: "Demandes de réservation", pendingSub: "Examinez et confirmez les nouvelles demandes.", groupApps: "Demandes d’inscription aux groupes", groupAppsSub: "Examinez les nouvelles demandes et décidez.", unpaid: "Rendez-vous impayés", unpaidSub: "{n} · {amount} dus", noNext: "Clients sans prochain rendez-vous", noNextSub: "Planifiez la suite.", lastMeeting: "Dernier rendez-vous {d}", noMeetingYet: "Aucun rendez-vous", schedule: "Planifier",
    prepaid: "Prépaiement bientôt épuisé", prepaidSub: "Clients avec un solde faible : {n}", left: "Rendez-vous prépayés restants : {n}", viewAll: "Tout voir", allTitle: "Tout est à jour", allDesc: "Les demandes, paiements en attente, suivis et prépaiements apparaîtront ici lorsqu’ils nécessiteront votre attention.", error: "Impossible de charger cette section.", retry: "Réessayer",
  },
};
export const dashboardText = (lang: string): Dict => DICTS[lang as AppLanguage] ?? en;
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
