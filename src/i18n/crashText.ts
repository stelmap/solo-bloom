/** Shown instead of a blank page when a screen fails to draw. */
export interface CrashText { title: string; body: string; retry: string; reload: string }
type Lang = "en" | "uk" | "ru" | "pl" | "fr" | "de";
export const CRASH_TEXT: Record<Lang, CrashText> = {
  uk: { title: "Цей екран не вдалося показати", body: "Збережені дані не втрачено. Спробуйте ще раз або оновіть сторінку. Якщо у браузері ввімкнено автоматичний переклад сторінки, вимкніть його для Solo .Bizz.", retry: "Спробувати ще раз", reload: "Оновити сторінку" },
  en: { title: "This screen could not be shown", body: "Your saved data is not lost. Try again or reload the page. If your browser is translating the page automatically, turn that off for Solo .Bizz.", retry: "Try again", reload: "Reload page" },
  ru: { title: "Не удалось показать этот экран", body: "Сохранённые данные не потеряны. Попробуйте ещё раз или обновите страницу. Если в браузере включён автоматический перевод страницы, отключите его для Solo .Bizz.", retry: "Попробовать ещё раз", reload: "Обновить страницу" },
  pl: { title: "Nie udało się wyświetlić tego ekranu", body: "Zapisane dane nie zostały utracone. Spróbuj ponownie lub odśwież stronę. Jeśli przeglądarka automatycznie tłumaczy stronę, wyłącz to dla Solo .Bizz.", retry: "Spróbuj ponownie", reload: "Odśwież stronę" },
  fr: { title: "Impossible d’afficher cet écran", body: "Vos données enregistrées ne sont pas perdues. Réessayez ou rechargez la page. Si votre navigateur traduit la page automatiquement, désactivez-le pour Solo .Bizz.", retry: "Réessayer", reload: "Recharger la page" },
  de: { title: "Dieser Bildschirm konnte nicht angezeigt werden", body: "Ihre gespeicherten Daten sind nicht verloren. Versuchen Sie es erneut oder laden Sie die Seite neu. Falls Ihr Browser die Seite automatisch übersetzt, schalten Sie das für Solo .Bizz aus.", retry: "Erneut versuchen", reload: "Seite neu laden" },
};
