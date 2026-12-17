/** Interface texts of the Information Agreement starter catalogue (AGR-06). Document bodies live in lib/agreementStarters. */
import type { StarterKey } from "@/lib/agreementStarters";

export interface AgreementCatalogText {
  title: string;
  intro: string;
  kinds: Record<StarterKey, { label: string; hint: string }>;
  add: string;
  open: string;
  adding: string;
  /** Accessible name of a catalogue button: action + native document title + language. */
  actionLabel: (action: string, title: string, language: string) => string;
  added: string;
  opened: string;
  failed: string;
  documentLanguage: string;
  blockedTitle: string;
  blockedDesc: (n: number, editButton: string) => string;
  markersLeft: (n: number) => string;
  editorMarkers: (n: number) => string;
  safetyTemplateNote: string;
  safetyDraftNote: string;
  titleLocked: string;
}

export const AGREEMENT_CATALOG_TEXT: Record<"uk" | "en" | "ru" | "pl" | "fr" | "de", AgreementCatalogText> = {
  uk: {
    title: "Обрати шаблон",
    intro: "Готові зразки, які можна редагувати. Мова документа не залежить від мови інтерфейсу. Поля у дужках [[…]] заповніть самі.",
    kinds: {
      informed_consent: { label: "Інформована згода", hint: "Умови роботи, конфіденційність, оплата та скасування." },
      personal_data: { label: "Обробка персональних даних", hint: "Це зразок, а не юридична консультація: перед використанням перевірте текст із юристом або фахівцем із захисту даних." },
      safety_plan: { label: "План безпеки у кризовій ситуації", hint: "Лише рамка. Особисті відомості клієнта вносьте в чернетку клієнта, а не в шаблон; перевірте зміст із супервізором." },
    },
    add: "Додати", open: "Відкрити", adding: "Додаємо…",
    actionLabel: (a, t, l) => `${a}: ${t} (${l})`,
    added: "Шаблон додано як чернетку",
    opened: "Цей шаблон уже є — відкрито його останню версію",
    failed: "Не вдалося додати шаблон",
    documentLanguage: "Мова документа",
    blockedTitle: "Спершу заповніть документ",
    blockedDesc: (n, b) => `Незаповнених полів [[…]]: ${n}. Натисніть «${b}» у чернетці клієнта, заповніть або видаліть ці поля і створіть посилання ще раз.`,
    markersLeft: (n) => `Незаповнених полів [[…]]: ${n}`,
    editorMarkers: (n) => `Незаповнених полів [[…]]: ${n}. Дані практики заповніть тут, відомості клієнта — лише в чернетці клієнта.`,
    safetyTemplateNote: "Не вносьте сюди особисті відомості клієнта: шаблон використовується повторно.",
    safetyDraftNote: "Ці відомості зберігаються лише в документі цього клієнта, не в шаблоні.",
    titleLocked: "Назву видно ще до підтвердження особи, тому в цьому документі вона не змінюється.",
  },
  en: {
    title: "Choose a template",
    intro: "Ready-made samples you can edit. The document language does not depend on the interface language. Fill in the [[…]] fields yourself.",
    kinds: {
      informed_consent: { label: "Informed consent", hint: "Terms of work, confidentiality, payment and cancellation." },
      personal_data: { label: "Personal data processing", hint: "A sample, not legal advice: have a lawyer or data protection specialist review the text before use." },
      safety_plan: { label: "Crisis safety plan", hint: "A framework only. Enter the client's personal details in the client draft, never in the template; review the content with your supervisor." },
    },
    add: "Add", open: "Open", adding: "Adding…",
    actionLabel: (a, t, l) => `${a}: ${t} (${l})`,
    added: "Template added as a draft",
    opened: "You already have this template — its latest version is open",
    failed: "Could not add the template",
    documentLanguage: "Document language",
    blockedTitle: "Complete the document first",
    blockedDesc: (n, b) => `Unfilled [[…]] fields: ${n}. Choose "${b}" on the client draft, fill in or remove these fields, then create the link again.`,
    markersLeft: (n) => `Unfilled [[…]] fields: ${n}`,
    editorMarkers: (n) => `Unfilled [[…]] fields: ${n}. Fill in your practice details here; client details go in the client draft only.`,
    safetyTemplateNote: "Do not enter a client's personal details here: the template is reused.",
    safetyDraftNote: "These details are saved only in this client's document, not in the template.",
    titleLocked: "The title is visible before identity is confirmed, so it cannot be changed for this document.",
  },
  ru: {
    title: "Выбрать шаблон",
    intro: "Готовые образцы, которые можно редактировать. Язык документа не зависит от языка интерфейса. Поля в скобках [[…]] заполните сами.",
    kinds: {
      informed_consent: { label: "Информированное согласие", hint: "Условия работы, конфиденциальность, оплата и отмена." },
      personal_data: { label: "Обработка персональных данных", hint: "Это образец, а не юридическая консультация: перед использованием проверьте текст с юристом или специалистом по защите данных." },
      safety_plan: { label: "План безопасности в кризисной ситуации", hint: "Только рамка. Личные сведения клиента вносите в черновик клиента, а не в шаблон; проверьте содержание с супервизором." },
    },
    add: "Добавить", open: "Открыть", adding: "Добавляем…",
    actionLabel: (a, t, l) => `${a}: ${t} (${l})`,
    added: "Шаблон добавлен как черновик",
    opened: "Этот шаблон уже есть — открыта его последняя версия",
    failed: "Не удалось добавить шаблон",
    documentLanguage: "Язык документа",
    blockedTitle: "Сначала заполните документ",
    blockedDesc: (n, b) => `Незаполненных полей [[…]]: ${n}. Нажмите «${b}» в черновике клиента, заполните или удалите эти поля и создайте ссылку ещё раз.`,
    markersLeft: (n) => `Незаполненных полей [[…]]: ${n}`,
    editorMarkers: (n) => `Незаполненных полей [[…]]: ${n}. Данные практики заполните здесь, сведения клиента — только в черновике клиента.`,
    safetyTemplateNote: "Не вносите сюда личные сведения клиента: шаблон используется повторно.",
    safetyDraftNote: "Эти сведения сохраняются только в документе этого клиента, не в шаблоне.",
    titleLocked: "Название видно ещё до подтверждения личности, поэтому в этом документе оно не меняется.",
  },
  pl: {
    title: "Wybierz szablon",
    intro: "Gotowe wzory, które można edytować. Język dokumentu nie zależy od języka interfejsu. Pola w nawiasach [[…]] uzupełnij samodzielnie.",
    kinds: {
      informed_consent: { label: "Świadoma zgoda", hint: "Zasady współpracy, poufność, płatności i odwoływanie spotkań." },
      personal_data: { label: "Przetwarzanie danych osobowych", hint: "To wzór, a nie porada prawna: przed użyciem skonsultuj treść z prawnikiem lub specjalistą ds. ochrony danych." },
      safety_plan: { label: "Plan bezpieczeństwa w sytuacji kryzysowej", hint: "Tylko rama. Dane osobiste klienta wpisuj w wersji roboczej klienta, nie w szablonie; omów treść z superwizorem." },
    },
    add: "Dodaj", open: "Otwórz", adding: "Dodawanie…",
    actionLabel: (a, t, l) => `${a}: ${t} (${l})`,
    added: "Szablon dodany jako wersja robocza",
    opened: "Ten szablon już istnieje — otwarto jego najnowszą wersję",
    failed: "Nie udało się dodać szablonu",
    documentLanguage: "Język dokumentu",
    blockedTitle: "Najpierw uzupełnij dokument",
    blockedDesc: (n, b) => `Nieuzupełnione pola [[…]]: ${n}. Wybierz „${b}” w wersji roboczej klienta, uzupełnij lub usuń te pola i utwórz link ponownie.`,
    markersLeft: (n) => `Nieuzupełnione pola [[…]]: ${n}`,
    editorMarkers: (n) => `Nieuzupełnione pola [[…]]: ${n}. Dane praktyki uzupełnij tutaj, dane klienta — wyłącznie w wersji roboczej klienta.`,
    safetyTemplateNote: "Nie wpisuj tu danych osobistych klienta: szablon jest używany wielokrotnie.",
    safetyDraftNote: "Te informacje są zapisywane tylko w dokumencie tego klienta, nie w szablonie.",
    titleLocked: "Tytuł jest widoczny przed potwierdzeniem tożsamości, dlatego w tym dokumencie nie można go zmienić.",
  },
  fr: {
    title: "Choisir un modèle",
    intro: "Des modèles prêts à l’emploi et modifiables. La langue du document ne dépend pas de la langue de l’interface. Complétez vous-même les champs [[…]].",
    kinds: {
      informed_consent: { label: "Consentement éclairé", hint: "Cadre de travail, confidentialité, paiement et annulation." },
      personal_data: { label: "Traitement des données personnelles", hint: "Un modèle, pas un conseil juridique : faites relire le texte par un juriste ou un spécialiste de la protection des données avant usage." },
      safety_plan: { label: "Plan de sécurité en situation de crise", hint: "Un cadre uniquement. Saisissez les informations personnelles du client dans son brouillon, jamais dans le modèle ; relisez le contenu avec votre superviseur." },
    },
    add: "Ajouter", open: "Ouvrir", adding: "Ajout…",
    actionLabel: (a, t, l) => `${a} : ${t} (${l})`,
    added: "Modèle ajouté comme brouillon",
    opened: "Ce modèle existe déjà — sa dernière version est ouverte",
    failed: "Impossible d’ajouter le modèle",
    documentLanguage: "Langue du document",
    blockedTitle: "Complétez d’abord le document",
    blockedDesc: (n, b) => `Champs [[…]] non remplis : ${n}. Choisissez « ${b} » dans le brouillon du client, complétez ou supprimez ces champs, puis créez de nouveau le lien.`,
    markersLeft: (n) => `Champs [[…]] non remplis : ${n}`,
    editorMarkers: (n) => `Champs [[…]] non remplis : ${n}. Renseignez ici les informations du cabinet ; celles du client uniquement dans son brouillon.`,
    safetyTemplateNote: "N’inscrivez pas ici les informations personnelles d’un client : le modèle est réutilisé.",
    safetyDraftNote: "Ces informations sont enregistrées uniquement dans le document de ce client, pas dans le modèle.",
    titleLocked: "Le titre est visible avant la vérification d’identité ; il ne peut donc pas être modifié pour ce document.",
  },
  de: {
    title: "Vorlage auswählen",
    intro: "Fertige, bearbeitbare Muster. Die Dokumentsprache hängt nicht von der Sprache der Oberfläche ab. Füllen Sie die Felder [[…]] selbst aus.",
    kinds: {
      informed_consent: { label: "Informierte Einwilligung", hint: "Rahmen der Zusammenarbeit, Vertraulichkeit, Zahlung und Absagen." },
      personal_data: { label: "Verarbeitung personenbezogener Daten", hint: "Ein Muster, keine Rechtsberatung: Lassen Sie den Text vor der Nutzung juristisch oder datenschutzrechtlich prüfen." },
      safety_plan: { label: "Sicherheitsplan für Krisensituationen", hint: "Nur ein Rahmen. Persönliche Angaben tragen Sie im Entwurf des Klienten ein, nie in der Vorlage; besprechen Sie den Inhalt in der Supervision." },
    },
    add: "Hinzufügen", open: "Öffnen", adding: "Wird hinzugefügt…",
    actionLabel: (a, t, l) => `${a}: ${t} (${l})`,
    added: "Vorlage als Entwurf hinzugefügt",
    opened: "Diese Vorlage gibt es schon – die neueste Version ist geöffnet",
    failed: "Vorlage konnte nicht hinzugefügt werden",
    documentLanguage: "Dokumentsprache",
    blockedTitle: "Bitte zuerst das Dokument ausfüllen",
    blockedDesc: (n, b) => `Nicht ausgefüllte Felder [[…]]: ${n}. Wählen Sie „${b}“ im Entwurf des Klienten, füllen oder entfernen Sie diese Felder und erstellen Sie den Link erneut.`,
    markersLeft: (n) => `Nicht ausgefüllte Felder [[…]]: ${n}`,
    editorMarkers: (n) => `Nicht ausgefüllte Felder [[…]]: ${n}. Praxisangaben hier eintragen, Angaben des Klienten nur in dessen Entwurf.`,
    safetyTemplateNote: "Tragen Sie hier keine persönlichen Angaben eines Klienten ein: Die Vorlage wird wiederverwendet.",
    safetyDraftNote: "Diese Angaben werden nur im Dokument dieses Klienten gespeichert, nicht in der Vorlage.",
    titleLocked: "Der Titel ist schon vor der Identitätsprüfung sichtbar und kann für dieses Dokument nicht geändert werden.",
  },
};

export function agreementCatalogText(lang: string): AgreementCatalogText {
  return AGREEMENT_CATALOG_TEXT[lang as keyof typeof AGREEMENT_CATALOG_TEXT] ?? AGREEMENT_CATALOG_TEXT.en;
}
