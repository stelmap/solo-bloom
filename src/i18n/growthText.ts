/** ENG-01 copy: achievements, greeting, messages. Order of every entry: uk, en, ru, pl, fr, de. */
import { FX_LANGS, type FxLang } from "./finUxText";

const G = {
  title: ["Мої досягнення", "My achievements", "Мои достижения", "Moje osiągnięcia", "Mes réussites", "Meine Erfolge"],
  earned: ["Здобуто", "Earned", "Получено", "Zdobyte", "Obtenues", "Erreicht"],
  next: ["Попереду", "Ahead", "Впереди", "Przed Tobą", "À venir", "Als Nächstes"],
  unmeasured: ["Поки не вимірюється", "Not measured yet", "Пока не измеряется", "Jeszcze niemierzone", "Pas encore mesuré", "Noch nicht gemessen"],
  empty: ["Досягнення з'являться тут у міру розвитку практики. Жодних термінів і очікувань.", "Achievements will appear here as your practice grows. No deadlines and no expectations.", "Достижения появятся здесь по мере развития практики. Никаких сроков и ожиданий.", "Osiągnięcia pojawią się tutaj wraz z rozwojem praktyki. Bez terminów i oczekiwań.", "Les réussites apparaîtront ici au fil du développement de votre cabinet. Sans échéance ni attente.", "Erfolge erscheinen hier, während Ihre Praxis wächst. Ohne Fristen und ohne Erwartungen."],
  progress: ["{0} з {1}", "{0} of {1}", "{0} из {1}", "{0} z {1}", "{0} sur {1}", "{0} von {1}"],
  opt: ["Показувати привітання та повідомлення про досягнення", "Show celebrations and achievement messages", "Показывать поздравления и сообщения о достижениях", "Pokazuj gratulacje i komunikaty o osiągnięciach", "Afficher les félicitations et les messages de réussite", "Glückwünsche und Erfolgsmeldungen anzeigen"],
  optHint: ["Прогрес рахується й далі; вимикаються лише повідомлення та анімація.", "Progress is still counted; only messages and animation are switched off.", "Прогресс считается и дальше; отключаются только сообщения и анимация.", "Postęp jest nadal liczony; wyłączane są tylko komunikaty i animacja.", "La progression reste calculée ; seuls les messages et l'animation sont désactivés.", "Der Fortschritt wird weiter gezählt; nur Meldungen und Animation werden ausgeschaltet."],
  optFail: ["Не вдалося зберегти налаштування", "The setting could not be saved", "Не удалось сохранить настройку", "Nie udało się zapisać ustawienia", "Le réglage n'a pas pu être enregistré", "Die Einstellung konnte nicht gespeichert werden"],
  loadFail: ["Не вдалося завантажити досягнення", "Achievements could not be loaded", "Не удалось загрузить достижения", "Nie udało się wczytać osiągnięć", "Les réussites n'ont pas pu être chargées", "Die Erfolge konnten nicht geladen werden"],
  close: ["Закрити", "Close", "Закрыть", "Zamknij", "Fermer", "Schließen"],
  view: ["Переглянути", "View", "Посмотреть", "Zobacz", "Voir", "Ansehen"],
  newOne: ["Нове досягнення", "New achievement", "Новое достижение", "Nowe osiągnięcie", "Nouvelle réussite", "Neuer Erfolg"],
  nmVisitors: ["Відвідувачів почнемо рахувати, щойно підрахунок запрацює на опублікованій сторінці.", "Visitors are counted once counting is live on your published page.", "Посетителей начнём считать, как только подсчёт заработает на опубликованной странице.", "Odwiedzający będą liczeni, gdy liczenie zacznie działać na opublikowanej stronie.", "Les visiteurs seront comptés dès que le comptage sera actif sur votre page publiée.", "Besucher werden gezählt, sobald die Zählung auf Ihrer veröffentlichten Seite aktiv ist."],
  nmGoal: ["Власну ціль доходу в застосунку поки задати не можна.", "An income goal of your own cannot be set in the app yet.", "Собственную цель дохода в приложении пока задать нельзя.", "Własnego celu przychodu nie można jeszcze ustawić w aplikacji.", "Il n'est pas encore possible de définir votre propre objectif de revenu.", "Ein eigenes Einnahmenziel kann in der App noch nicht festgelegt werden."],
  nmOther: ["Даних для цього поки немає.", "There is no data for this yet.", "Данных для этого пока нет.", "Nie ma jeszcze danych na ten temat.", "Il n'y a pas encore de données pour cela.", "Dafür gibt es noch keine Daten."],
  // greeting
  gCovered: ["Витрати цього місяця вже покрито.", "This month's expenses are already covered.", "Расходы этого месяца уже покрыты.", "Koszty tego miesiąca są już pokryte.", "Les dépenses de ce mois sont déjà couvertes.", "Die Ausgaben dieses Monats sind bereits gedeckt."],
  gRecent: ["Нещодавнє досягнення: {0}.", "Recent achievement: {0}.", "Недавнее достижение: {0}.", "Ostatnie osiągnięcie: {0}.", "Réussite récente : {0}.", "Neuer Erfolg: {0}."],
  // short messages after an action
  mPayment: ["Оплату записано. Дякуємо за вашу роботу.", "Payment recorded. Thank you for your work.", "Оплата записана. Спасибо за вашу работу.", "Wpłata zapisana. Dziękujemy za Twoją pracę.", "Paiement enregistré. Merci pour votre travail.", "Zahlung erfasst. Danke für Ihre Arbeit."],
  mMeeting: ["Зустріч завершено. Гарна робота.", "Meeting completed. Well done.", "Встреча завершена. Хорошая работа.", "Spotkanie zakończone. Dobra robota.", "Rendez-vous terminé. Beau travail.", "Termin abgeschlossen. Gut gemacht."],
  mClient: ["Нового клієнта додано. Ваша практика зростає.", "New client added. Your practice is growing.", "Новый клиент добавлен. Ваша практика растёт.", "Dodano nowego klienta. Twoja praktyka rośnie.", "Nouveau client ajouté. Votre cabinet grandit.", "Neuer Klient hinzugefügt. Ihre Praxis wächst."],
  // major celebration
  cCoveredTitle: ["Витрати місяця покрито", "This month's expenses are covered", "Расходы месяца покрыты", "Koszty miesiąca pokryte", "Les dépenses du mois sont couvertes", "Die Monatsausgaben sind gedeckt"],
  cCoveredBody: ["Отримані за {0} гроші зрівнялися з внесеними витратами. Усе, що надійде далі, — понад витрати, до податків.", "Money received in {0} has reached the expenses you entered. Everything from here is above expenses, before tax.", "Полученные за {0} деньги сравнялись с внесёнными расходами. Всё, что поступит дальше, — сверх расходов, до налогов.", "Pieniądze otrzymane w okresie {0} zrównały się z wpisanymi kosztami. Wszystko, co wpłynie dalej, jest ponad koszty, przed podatkiem.", "L'argent reçu en {0} a atteint les dépenses saisies. Tout ce qui suit est au-delà des dépenses, avant impôts.", "Das im {0} erhaltene Geld hat die eingetragenen Ausgaben erreicht. Alles Weitere liegt über den Ausgaben, vor Steuern."],
  cRecordTitle: ["Особистий рекорд", "A personal record", "Личный рекорд", "Osobisty rekord", "Un record personnel", "Ein persönlicher Rekord"],
  cRecordBody: ["{0} — місяць із найбільшою сумою отриманих оплат за весь час ведення обліку.", "{0} is your highest month for money received since your records began.", "{0} — месяц с самой большой суммой полученных оплат за всё время ведения учёта.", "{0} to miesiąc z najwyższą kwotą otrzymanych wpłat od początku prowadzenia zapisów.", "{0} est votre meilleur mois en paiements reçus depuis le début de vos relevés.", "{0} ist Ihr bisher stärkster Monat bei den erhaltenen Zahlungen."],
  cGoalTitle: ["Ціль доходу досягнуто", "Income goal reached", "Цель дохода достигнута", "Cel przychodu osiągnięty", "Objectif de revenu atteint", "Einnahmenziel erreicht"],
  cGoalBody: ["Ви досягли цілі, яку самі поставили на {0}.", "You reached the goal you set yourself for {0}.", "Вы достигли цели, которую сами поставили на {0}.", "Osiągnięto cel, który wyznaczyłaś/wyznaczyłeś sobie na {0}.", "Vous avez atteint l'objectif que vous vous étiez fixé pour {0}.", "Sie haben das Ziel erreicht, das Sie sich für {0} gesetzt haben."],
  // catalogue
  aFirstPayment: ["Перша отримана оплата", "First payment received", "Первая полученная оплата", "Pierwsza otrzymana wpłata", "Premier paiement reçu", "Erste erhaltene Zahlung"],
  aFirstClient: ["Перший клієнт", "First client", "Первый клиент", "Pierwszy klient", "Premier client", "Erster Klient"],
  aClients: ["Клієнтів: {0}", "{0} clients", "Клиентов: {0}", "Klienci: {0}", "{0} clients", "{0} Klienten"],
  aFirstMeeting: ["Перша завершена зустріч", "First completed meeting", "Первая завершённая встреча", "Pierwsze zakończone spotkanie", "Premier rendez-vous terminé", "Erster abgeschlossener Termin"],
  aMeetings: ["Завершених зустрічей: {0}", "{0} completed meetings", "Завершённых встреч: {0}", "Zakończone spotkania: {0}", "{0} rendez-vous terminés", "{0} abgeschlossene Termine"],
  aFirstGroup: ["Перша завершена групова зустріч", "First completed group meeting", "Первая завершённая групповая встреча", "Pierwsze zakończone spotkanie grupowe", "Première séance de groupe terminée", "Erster abgeschlossener Gruppentermin"],
  aBreakEven: ["Витрати місяця покрито · {0}", "Month's expenses covered · {0}", "Расходы месяца покрыты · {0}", "Koszty miesiąca pokryte · {0}", "Dépenses du mois couvertes · {0}", "Monatsausgaben gedeckt · {0}"],
  aGoal: ["Власну ціль доходу досягнуто", "Your own income goal reached", "Собственная цель дохода достигнута", "Własny cel przychodu osiągnięty", "Votre objectif de revenu atteint", "Eigenes Einnahmenziel erreicht"],
  aRecord: ["Особистий рекорд · {0}", "Personal record · {0}", "Личный рекорд · {0}", "Osobisty rekord · {0}", "Record personnel · {0}", "Persönlicher Rekord · {0}"],
  aStreak: ["Три місяці поспіль із покритими витратами · {0}", "Three months in a row with expenses covered · {0}", "Три месяца подряд с покрытыми расходами · {0}", "Trzy miesiące z rzędu z pokrytymi kosztami · {0}", "Trois mois de suite avec les dépenses couvertes · {0}", "Drei Monate in Folge mit gedeckten Ausgaben · {0}"],
  aPublished: ["Публічну сторінку опубліковано", "Public page published", "Публичная страница опубликована", "Strona publiczna opublikowana", "Page publique publiée", "Öffentliche Seite veröffentlicht"],
  aFirstVisitor: ["Перший відвідувач публічної сторінки", "First visitor to your public page", "Первый посетитель публичной страницы", "Pierwszy odwiedzający stronę publiczną", "Premier visiteur de votre page publique", "Erster Besucher Ihrer öffentlichen Seite"],
  aVisitors: ["Відвідувачів публічної сторінки: {0}", "{0} visitors to your public page", "Посетителей публичной страницы: {0}", "Odwiedzający stronę publiczną: {0}", "{0} visiteurs de votre page publique", "{0} Besucher Ihrer öffentlichen Seite"],
  aProfileClient: ["Перший новий клієнт через публічну сторінку", "First new client through your public page", "Первый новый клиент через публичную страницу", "Pierwszy nowy klient przez stronę publiczną", "Premier nouveau client via votre page publique", "Erster neuer Klient über Ihre öffentliche Seite"],
  aBookers: ["10 клієнтів записалися онлайн", "10 clients booked online", "10 клиентов записались онлайн", "10 klientów zarezerwowało online", "10 clients ont réservé en ligne", "10 Klienten haben online gebucht"],
} as const;

export type GxKey = keyof typeof G;
export const GX_KEYS = Object.keys(G) as GxKey[];
export const gxRaw = (key: GxKey) => G[key];
export function gx(lang: FxLang, key: GxKey, ...args: Array<string | number>): string {
  const i = Math.max(0, FX_LANGS.indexOf(lang));
  return G[key][i].replace(/\{(\d)\}/g, (_, n) => String(args[Number(n)] ?? ""));
}
export const growthLang = (appLang: string): FxLang => ((FX_LANGS as readonly string[]).includes(appLang) ? appLang : "en") as FxLang;
export const GROWTH_LOCALE: Record<FxLang, string> = { uk: "uk-UA", en: "en-GB", ru: "ru-RU", pl: "pl-PL", fr: "fr-FR", de: "de-DE" };
/** "December 2026" in the interface language, first letter upper-cased. */
export function monthLabel(lang: FxLang, month: string): string {
  const s = new Date(`${month}-15T12:00:00Z`).toLocaleDateString(GROWTH_LOCALE[lang], { timeZone: "UTC", month: "long", year: "numeric" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export const dayLabel = (lang: FxLang, d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(GROWTH_LOCALE[lang], { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
