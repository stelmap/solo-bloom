import type { EmailFailure, EmailTally } from "@/lib/emailOutcome";

/** Owner-facing wording for notification emails that were not sent (MAIL-02). */
export interface EmailOutcomeText {
  reasons: Record<EmailFailure, string>;
  /** After a failed send that the owner can repeat with the same button. */
  retryHint: string;
  /** After a failed notice for an action that is already saved and is not repeated. */
  manualHint: string;
  declinedNoEmail: string;
  decisionNoEmail: string;
  reviewNoEmail: string;
  cancelEmailsSent: (sent: number) => string;
  cancelEmailsMixed: (sent: number, failed: number) => string;
  /** Meetings cancelled before a bulk cancellation stopped on an error. */
  cancelledBeforeError: (n: number) => string;
}

type Lang = "en" | "uk" | "ru" | "pl" | "fr" | "de";
export const EMAIL_OUTCOME_TEXT: Record<Lang, EmailOutcomeText> = {
  uk: {
    reasons: {
      sign_in_required: "Сервер не зміг перевірити ваш вхід. Увійдіть в акаунт знову.",
      not_allowed: "Цей акаунт не має доступу до цієї дії.",
      not_found: "Запис не знайдено. Оновіть сторінку.",
      no_recipient: "У клієнта не вказано email.",
      suppressed: "Ця адреса не приймає листи від Solo .Bizz.",
      no_meeting: "Для запиту немає зустрічі в календарі. Створіть зустріч вручну.",
      skipped: "Для поточного статусу лист не надсилається.",
      provider_rejected: "Поштовий сервіс не прийняв лист. Перевірте адресу клієнта.",
      refused: "Сервер відхилив запит на надсилання. Оновіть сторінку.",
      server_error: "Тимчасова помилка сервера.",
      network: "Немає зв’язку із сервером. Перевірте інтернет.",
      unexpected_response: "Сервер не підтвердив надсилання, тому лист вважається ненадісланим.",
    },
    retryHint: "Після цього спробуйте надіслати ще раз.",
    manualHint: "Повідомте клієнта іншим способом.",
    declinedNoEmail: "Запит відхилено, але лист клієнту не надіслано",
    decisionNoEmail: "Рішення збережено, але лист не надіслано",
    reviewNoEmail: "Статус відгуку збережено, але лист автору не надіслано",
    cancelEmailsSent: (n) => `Листів про скасування надіслано: ${n}.`,
    cancelEmailsMixed: (s, f) => `Листи про скасування: надіслано ${s}, не надіслано ${f}.`,
    cancelledBeforeError: (n) => `Зустрічей скасовано до помилки: ${n}.`,
  },
  en: {
    reasons: {
      sign_in_required: "The server could not verify your sign-in. Please sign in again.",
      not_allowed: "This account is not allowed to do this.",
      not_found: "The record was not found. Refresh the page.",
      no_recipient: "The client has no email address.",
      suppressed: "This address does not accept emails from Solo .Bizz.",
      no_meeting: "This request has no meeting in the calendar. Create it manually.",
      skipped: "No email is sent for the current status.",
      provider_rejected: "The mail service did not accept the email. Check the client's address.",
      refused: "The server refused the send request. Refresh the page.",
      server_error: "Temporary server error.",
      network: "No connection to the server. Check your internet.",
      unexpected_response: "The server did not confirm the send, so the email counts as not sent.",
    },
    retryHint: "Then try sending again.",
    manualHint: "Please let the client know another way.",
    declinedNoEmail: "Request declined, but the email to the client was not sent",
    decisionNoEmail: "Decision saved, but the email was not sent",
    reviewNoEmail: "Review status saved, but the email to the author was not sent",
    cancelEmailsSent: (n) => `Cancellation emails sent: ${n}.`,
    cancelEmailsMixed: (s, f) => `Cancellation emails: ${s} sent, ${f} not sent.`,
    cancelledBeforeError: (n) => `Meetings cancelled before the error: ${n}.`,
  },
  ru: {
    reasons: {
      sign_in_required: "Сервер не смог проверить ваш вход. Войдите в аккаунт снова.",
      not_allowed: "У этого аккаунта нет доступа к этому действию.",
      not_found: "Запись не найдена. Обновите страницу.",
      no_recipient: "У клиента не указан email.",
      suppressed: "Этот адрес не принимает письма от Solo .Bizz.",
      no_meeting: "Для запроса нет встречи в календаре. Создайте встречу вручную.",
      skipped: "Для текущего статуса письмо не отправляется.",
      provider_rejected: "Почтовый сервис не принял письмо. Проверьте адрес клиента.",
      refused: "Сервер отклонил запрос на отправку. Обновите страницу.",
      server_error: "Временная ошибка сервера.",
      network: "Нет связи с сервером. Проверьте интернет.",
      unexpected_response: "Сервер не подтвердил отправку, поэтому письмо считается неотправленным.",
    },
    retryHint: "После этого попробуйте отправить ещё раз.",
    manualHint: "Сообщите клиенту другим способом.",
    declinedNoEmail: "Запрос отклонён, но письмо клиенту не отправлено",
    decisionNoEmail: "Решение сохранено, но письмо не отправлено",
    reviewNoEmail: "Статус отзыва сохранён, но письмо автору не отправлено",
    cancelEmailsSent: (n) => `Писем об отмене отправлено: ${n}.`,
    cancelEmailsMixed: (s, f) => `Письма об отмене: отправлено ${s}, не отправлено ${f}.`,
    cancelledBeforeError: (n) => `Встреч отменено до ошибки: ${n}.`,
  },
  pl: {
    reasons: {
      sign_in_required: "Serwer nie mógł potwierdzić logowania. Zaloguj się ponownie.",
      not_allowed: "To konto nie ma dostępu do tej czynności.",
      not_found: "Nie znaleziono wpisu. Odśwież stronę.",
      no_recipient: "Klient nie ma podanego adresu e-mail.",
      suppressed: "Ten adres nie przyjmuje wiadomości od Solo .Bizz.",
      no_meeting: "Ta prośba nie ma spotkania w kalendarzu. Utwórz je ręcznie.",
      skipped: "Dla obecnego statusu wiadomość nie jest wysyłana.",
      provider_rejected: "Serwis pocztowy nie przyjął wiadomości. Sprawdź adres klienta.",
      refused: "Serwer odrzucił prośbę o wysyłkę. Odśwież stronę.",
      server_error: "Tymczasowy błąd serwera.",
      network: "Brak połączenia z serwerem. Sprawdź internet.",
      unexpected_response: "Serwer nie potwierdził wysyłki, więc wiadomość uznaje się za niewysłaną.",
    },
    retryHint: "Następnie spróbuj wysłać ponownie.",
    manualHint: "Poinformuj klienta w inny sposób.",
    declinedNoEmail: "Prośba odrzucona, ale wiadomość do klienta nie została wysłana",
    decisionNoEmail: "Decyzja zapisana, ale wiadomość nie została wysłana",
    reviewNoEmail: "Status opinii zapisany, ale wiadomość do autora nie została wysłana",
    cancelEmailsSent: (n) => `Wysłane wiadomości o odwołaniu: ${n}.`,
    cancelEmailsMixed: (s, f) => `Wiadomości o odwołaniu: wysłane ${s}, niewysłane ${f}.`,
    cancelledBeforeError: (n) => `Spotkania odwołane przed błędem: ${n}.`,
  },
  fr: {
    reasons: {
      sign_in_required: "Le serveur n’a pas pu vérifier votre connexion. Reconnectez-vous.",
      not_allowed: "Ce compte n’a pas accès à cette action.",
      not_found: "Élément introuvable. Actualisez la page.",
      no_recipient: "Le client n’a pas d’adresse e-mail.",
      suppressed: "Cette adresse n’accepte pas les e-mails de Solo .Bizz.",
      no_meeting: "Cette demande n’a pas de rendez-vous au calendrier. Créez-le manuellement.",
      skipped: "Aucun e-mail n’est envoyé pour le statut actuel.",
      provider_rejected: "Le service de messagerie n’a pas accepté l’e-mail. Vérifiez l’adresse du client.",
      refused: "Le serveur a refusé la demande d’envoi. Actualisez la page.",
      server_error: "Erreur temporaire du serveur.",
      network: "Pas de connexion au serveur. Vérifiez votre connexion internet.",
      unexpected_response: "Le serveur n’a pas confirmé l’envoi : l’e-mail est considéré comme non envoyé.",
    },
    retryHint: "Réessayez ensuite l’envoi.",
    manualHint: "Prévenez le client par un autre moyen.",
    declinedNoEmail: "Demande refusée, mais l’e-mail au client n’a pas été envoyé",
    decisionNoEmail: "Décision enregistrée, mais l’e-mail n’a pas été envoyé",
    reviewNoEmail: "Statut de l’avis enregistré, mais l’e-mail à l’auteur n’a pas été envoyé",
    cancelEmailsSent: (n) => `E-mails d’annulation envoyés : ${n}.`,
    cancelEmailsMixed: (s, f) => `E-mails d’annulation : ${s} envoyés, ${f} non envoyés.`,
    cancelledBeforeError: (n) => `Rendez-vous annulés avant l’erreur : ${n}.`,
  },
  de: {
    reasons: {
      sign_in_required: "Der Server konnte Ihre Anmeldung nicht prüfen. Bitte melden Sie sich erneut an.",
      not_allowed: "Dieses Konto hat keinen Zugriff auf diese Aktion.",
      not_found: "Eintrag nicht gefunden. Bitte Seite neu laden.",
      no_recipient: "Beim Klienten ist keine E-Mail-Adresse hinterlegt.",
      suppressed: "Diese Adresse nimmt keine E-Mails von Solo .Bizz an.",
      no_meeting: "Zu dieser Anfrage gibt es keinen Termin. Legen Sie ihn manuell an.",
      skipped: "Für den aktuellen Status wird keine E-Mail gesendet.",
      provider_rejected: "Der E-Mail-Dienst hat die Nachricht nicht angenommen. Prüfen Sie die Adresse des Klienten.",
      refused: "Der Server hat die Sendeanfrage abgelehnt. Bitte Seite neu laden.",
      server_error: "Vorübergehender Serverfehler.",
      network: "Keine Verbindung zum Server. Prüfen Sie Ihre Internetverbindung.",
      unexpected_response: "Der Server hat den Versand nicht bestätigt, daher gilt die E-Mail als nicht gesendet.",
    },
    retryHint: "Versuchen Sie es danach erneut.",
    manualHint: "Bitte informieren Sie den Klienten auf anderem Weg.",
    declinedNoEmail: "Anfrage abgelehnt, aber die E-Mail an den Klienten wurde nicht gesendet",
    decisionNoEmail: "Entscheidung gespeichert, aber die E-Mail wurde nicht gesendet",
    reviewNoEmail: "Status der Bewertung gespeichert, aber die E-Mail an den Autor wurde nicht gesendet",
    cancelEmailsSent: (n) => `Gesendete Absage-E-Mails: ${n}.`,
    cancelEmailsMixed: (s, f) => `Absage-E-Mails: ${s} gesendet, ${f} nicht gesendet.`,
    cancelledBeforeError: (n) => `Vor dem Fehler abgesagte Termine: ${n}.`,
  },
};

export function emailOutcomeText(lang: string): EmailOutcomeText {
  return EMAIL_OUTCOME_TEXT[lang as Lang] ?? EMAIL_OUTCOME_TEXT.en;
}

/** Reason plus what to do next: repeat the send, or tell the client another way. */
export function emailFailureMessage(lang: string, code: EmailFailure, next: "retry" | "manual"): string {
  const x = emailOutcomeText(lang);
  const hint = next === "manual" ? x.manualHint : ["suppressed", "no_recipient", "skipped", "not_allowed"].includes(code) ? "" : x.retryHint;
  return [x.reasons[code], hint].filter(Boolean).join(" ");
}

/** One line for a bulk cancellation; undefined when no email was due (nothing to report). */
export function cancellationEmailSummary(lang: string, tally: EmailTally): string | undefined {
  if (tally.requested === 0) return undefined;
  const x = emailOutcomeText(lang);
  if (tally.failed === 0) return x.cancelEmailsSent(tally.sent);
  return [x.cancelEmailsMixed(tally.sent, tally.failed), tally.codes.length === 1 ? x.reasons[tally.codes[0]] : "", x.manualHint].filter(Boolean).join(" ");
}

/** What a bulk cancellation that stopped on an error had already done; undefined when nothing was cancelled. */
export function partialCancellationSummary(lang: string, error: unknown): string | undefined {
  const partial = (error as { partial?: { cancelled: number; emails: EmailTally } } | null)?.partial;
  if (!partial || partial.cancelled <= 0) return undefined;
  return [emailOutcomeText(lang).cancelledBeforeError(partial.cancelled), cancellationEmailSummary(lang, partial.emails)].filter(Boolean).join(" ");
}
