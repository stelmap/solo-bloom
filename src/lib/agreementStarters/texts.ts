// Bodies of the Information Agreement starter documents (AGR-06).
// Every document is an editable sample: practice-specific facts are left as [[…]] markers
// (see MARKER_RE in ./index.ts) and never invented here. No prices, currencies or session blocks.
import {
  STARTER_TEMPLATE_CONTENT,
  STARTER_TEMPLATE_CONTROLS,
  STARTER_TEMPLATE_DESCRIPTION,
  STARTER_TEMPLATE_NAME,
} from "@/lib/agreementStarterTemplate";

export type StarterControl = {
  id: string;
  type: "required_checkbox" | "optional_checkbox" | "typed_acknowledgement";
  label: string;
  required: boolean;
};
export type StarterSection = { id: string; heading: string; body: string };
export type StarterBody = {
  /** Template name in the document's own language (shown in the catalogue and the saved list). */
  name: string;
  description: string;
  /** Document title. Shown to the client before identity verification, so it stays neutral. */
  title: string;
  sections: StarterSection[];
  controls: StarterControl[];
  /** Only the informed consent carries the session formats / cycle block. */
  sessionBlock?: Record<string, unknown>;
};

const noSessionBlock = { sessionFormats: [], cycleMode: "hidden", cycleLength: "", frequency: "" };

/* ───────────────────────── Informed consent ───────────────────────── */

const { title: ukConsentTitle, sections: ukConsentSections, ...ukConsentSessionBlock } = STARTER_TEMPLATE_CONTENT;

export const INFORMED_CONSENT_UK: StarterBody = {
  name: STARTER_TEMPLATE_NAME,
  description: STARTER_TEMPLATE_DESCRIPTION,
  title: ukConsentTitle,
  sections: ukConsentSections,
  controls: STARTER_TEMPLATE_CONTROLS.map((c) => ({ ...c })),
  sessionBlock: ukConsentSessionBlock,
};

export const INFORMED_CONSENT_PL: StarterBody = {
  name: "Świadoma zgoda na korzystanie z usług psychologicznych",
  description:
    "Startowy szablon świadomej zgody klienta na usługi psychologiczne. Dostosuj sekcje do swojego sposobu pracy, uzupełnij pola w nawiasach i aktywuj wersję.",
  title: "Świadoma zgoda na korzystanie z usług psychologicznych",
  sessionBlock: noSessionBlock,
  sections: [
    {
      id: "intro",
      heading: "Wstęp",
      body:
        "Szanowna Pani / Szanowny Panie {{client.first_name}}, ten dokument potwierdza Pani/Pana dobrowolną zgodę na udział w procesie konsultacyjnym i wyjaśnia podstawowe zasady naszej współpracy. Pomaga to jasno podzielić odpowiedzialność i stworzyć bezpieczną przestrzeń do pracy.",
    },
    {
      id: "services",
      heading: "1. Opis usług",
      body:
        "Proces terapeutyczny opiera się na następującym podejściu: [[UZUPEŁNIJ: metoda lub podejście, w którym pracujesz, i krótki opis w zrozumiałym języku]].\n\nNa początku wspólnie ustalamy cele pracy. Efekty zależą od wielu czynników i nie mogą zostać zagwarantowane.",
    },
    {
      id: "rights",
      heading: "2. Prawa i obowiązki stron",
      body:
        "Klient ma prawo:\n• otrzymywać usługi w uzgodnionym zakresie i z należytą starannością;\n• zakończyć terapię w dowolnym momencie, informując o tym z wyprzedzeniem;\n• zadawać pytania dotyczące metody, przebiegu i granic pracy.\n\nPsycholog zobowiązuje się:\n• przestrzegać standardów zawodowych i etycznych;\n• zachować poufność w granicach opisanych poniżej;\n• z wyprzedzeniem informować o zmianach w grafiku lub w cenie usług.\n\nUdział w terapii jest dobrowolny. Zgodę można wycofać w każdej chwili; nie wpływa to na ustalenia dotyczące spotkań, które już się odbyły.",
    },
    {
      id: "confidentiality",
      heading: "3. Poufność i jej granice",
      body:
        "Wszystkie informacje uzyskane podczas spotkań są poufne. Szczegóły Pani/Pana życia nie są przekazywane osobom trzecim, niezależnie od tego, czy zna Pani/Pan te osoby.\n\n• Pozostając w relacji terapeutycznej, nie wchodzimy w inne relacje: przyjacielskie, romantyczne, handlowe, barterowe itp.\n\nWyjątki (granice poufności):\n1. Bezpośrednie zagrożenie życia klienta lub innych osób.\n2. Informacja o krzywdzeniu osób małoletnich lub osób niezdolnych do samodzielnej ochrony.\n3. Obowiązek ujawnienia wynikający z przepisów prawa, w tym żądanie sądu lub innego uprawnionego organu.\n4. Omawianie pracy w ramach superwizji zawodowej — wyłącznie w formie zanonimizowanej, bez imion i szczegółów pozwalających na identyfikację.",
    },
    {
      id: "place-time",
      heading: "4. Miejsce i czas spotkań",
      body:
        "Konsultacje odbywają się w uzgodnionym terminie, stacjonarnie lub zdalnie. Klient zobowiązuje się punktualnie przychodzić lub łączyć się, a przy spotkaniach zdalnych — zapewnić sobie odpowiednie miejsce.",
    },
    {
      id: "online",
      heading: "5. Praca online i związane z nią ryzyka",
      body:
        "Praca przez internet lub telefon wiąże się ze szczególnymi warunkami.\n\nPrywatność:\n✓ Klient zapewnia sobie ciche, odizolowane miejsce, w którym nie przebywają osoby trzecie (również bliscy) i w którym nie można zostać usłyszanym. Ważne, aby nie była to przestrzeń publiczna i aby mogła Pani / mógł Pan swobodnie rozmawiać na każdy temat.\n\nRyzyka techniczne:\n• możliwe przerwy w połączeniu oraz awarie platform i urządzeń;\n• żaden kanał komunikacji elektronicznej nie gwarantuje pełnego bezpieczeństwa przekazu.\n\nW razie zerwania połączenia: [[UZUPEŁNIJ: jak i w jakim czasie wznawiamy kontakt]].",
    },
    {
      id: "payments",
      heading: "6. Płatności i odwoływanie spotkań",
      body:
        "Zasady płatności:\n• Aktualne ceny i formy spotkań są uzgadniane indywidualnie.\n• Termin zapłaty za pojedynczą konsultację: [[UZUPEŁNIJ: termin płatności]]. Jeżeli płatność nie wpłynie w tym terminie, czas może zostać udostępniony innym klientom.\n• Płatność za cykl spotkań: [[UZUPEŁNIJ: zasady przedpłaty lub płatności w częściach albo usuń ten punkt]].\n\nOdwołanie i nieobecność:\n• O odwołaniu lub przełożeniu spotkania należy poinformować najpóźniej: [[UZUPEŁNIJ: termin, np. liczba godzin przed spotkaniem]].\n• Późniejsze odwołanie lub przełożenie: [[UZUPEŁNIJ: zasady opłaty za późne odwołanie]].\n• Nieobecność bez uprzedzenia: [[UZUPEŁNIJ: zasady opłaty za nieodwołane spotkanie]].\n\nSpóźnienia:\n• Jeżeli klient się spóźni, konsultacja nie jest przedłużana i kończy się o ustalonej godzinie.\n• Jeżeli spóźni się psycholog, czas zostaje wyrównany: spotkanie jest przedłużane albo niewykorzystany czas dodaje się do kolejnej konsultacji (według ustaleń).\n• O planowanych urlopach, wyjazdach lub zmianie cen psycholog informuje z wyprzedzeniem.\n\nSytuacje wyjątkowe (siła wyższa), na które nie mamy wpływu — np. awaria zasilania lub nagły stan zdrowia — omawiamy indywidualnie.",
    },
    {
      id: "signature",
      heading: "Podpisy stron",
      body:
        "Ja, {{client.first_name}} {{client.last_name}}, przeczytałam/przeczytałem ten tekst, rozumiem jego treść i zgadzam się z opisanymi warunkami.\n\nPsycholog: {{therapist.full_name}}\nData podpisania: {{document.signed_at}}",
    },
  ],
  controls: [
    {
      id: "read-and-agree",
      type: "required_checkbox",
      label: "Przeczytałam/przeczytałem ten tekst, rozumiem jego treść i zgadzam się z opisanymi warunkami.",
      required: true,
    },
    {
      id: "confidentiality-limits",
      type: "required_checkbox",
      label: "Znam granice poufności i rozumiem wyjątki, w których informacje mogą zostać ujawnione.",
      required: true,
    },
    {
      id: "cancellation-policy",
      type: "required_checkbox",
      label: "Akceptuję zasady płatności, odwoływania spotkań i spóźnień opisane w punkcie 6.",
      required: true,
    },
    {
      id: "typed-name",
      type: "typed_acknowledgement",
      label: "Wpisz swoje imię i nazwisko, aby potwierdzić zgodę (zostanie użyte jako podpis elektroniczny).",
      required: true,
    },
  ],
};

/* ───────────────────────── Personal data notice ───────────────────────── */

export const PERSONAL_DATA_UK: StarterBody = {
  name: "Обробка персональних даних",
  description:
    "Повідомлення про обробку персональних даних з окремою добровільною згодою на одну конкретну мету. Заповніть поля у дужках відповідно до вашої практики та застосовного законодавства.",
  title: "Обробка персональних даних",
  sessionBlock: noSessionBlock,
  sections: [
    {
      id: "intro",
      heading: "Про цей документ",
      body:
        "Шановний(-а) {{client.first_name}}, тут пояснено, які ваші персональні дані обробляються у зв'язку з наданням психологічних послуг, для чого, на якій підставі та які у вас є права.\n\nЦе інформаційне повідомлення. Ваш підпис підтверджує лише те, що ви його отримали. Єдина згода в цьому документі описана в розділі 10: вона добровільна і надається окремою позначкою.",
    },
    {
      id: "controller",
      heading: "1. Хто відповідає за обробку ваших даних",
      body:
        "Володілець (контролер) персональних даних: {{therapist.full_name}}\nФорма діяльності та реєстраційні дані: [[ВКАЖІТЬ: форма діяльності та реєстраційні дані практики]]\nАдреса: [[ВКАЖІТЬ: поштова адреса]]\nКонтакт із питань персональних даних: [[ВКАЖІТЬ: email або телефон]]\nВідповідальна особа з питань захисту даних: [[ВКАЖІТЬ: контакт відповідальної особи або «не призначено»]]",
    },
    {
      id: "purposes",
      heading: "2. Які дані, для чого і на якій підставі",
      body:
        "• Ім'я, прізвище та контактні дані (email, телефон) — щоб домовлятися про зустрічі та підтримувати з вами зв'язок.\n  Правова підстава: [[ВКАЖІТЬ: підстава для цієї мети, напр. укладення та виконання договору про надання послуг]]\n\n• Дані про зустрічі (дата, час, формат, статус) — щоб організувати роботу.\n  Правова підстава: [[ВКАЖІТЬ: підстава для цієї мети]]\n\n• Дані про оплату (суми, дати, спосіб оплати, рахунки) — для розрахунків і ведення обліку.\n  Правова підстава: [[ВКАЖІТЬ: підстава для цієї мети, напр. виконання договору та обов'язок, встановлений законом]]\n\n• Робочі записи спеціаліста про перебіг роботи — щоб надавати послугу належним чином.\n  Правова підстава: [[ВКАЖІТЬ: підстава для цієї мети]]; щодо чутливих даних — також розділ 3.",
    },
    {
      id: "health",
      heading: "3. Дані про здоров'я та інші чутливі дані",
      body:
        "Під час роботи можуть оброблятися відомості про ваш психічний і фізичний стан та інша чутлива інформація, яку ви повідомляєте. Такі дані потребують окремої правової підстави — додатково до зазначених у розділі 2.\n\nОкрема підстава для обробки цих даних: [[ВКАЖІТЬ: окрема правова підстава для даних про здоров'я згідно із застосовним правом, або видаліть розділ, якщо такі дані не обробляються]]\n\nЦі дані не використовуються для нагадувань, розсилок чи реклами.",
    },
    {
      id: "recipients",
      heading: "4. Хто може отримати доступ до даних",
      body:
        "Дані не продаються і не передаються для чужих маркетингових цілей. Доступ до них можуть мати лише:\n• постачальники технічних послуг, які обробляють дані за дорученням спеціаліста: [[ВКАЖІТЬ: категорії або назви обробників, напр. сервіс ведення практики, електронна пошта, відеозв'язок, бухгалтерія]];\n• супервізор — лише у знеособленому вигляді;\n• державні органи — лише тоді, коли цього прямо вимагає закон.",
    },
    {
      id: "transfers",
      heading: "5. Передача даних до інших країн",
      body:
        "[[ВКАЖІТЬ: чи передаються дані до інших країн, до яких саме і які гарантії захисту застосовуються, або «дані до інших країн не передаються»]]",
    },
    {
      id: "retention",
      heading: "6. Як довго зберігаються дані",
      body:
        "Дані зберігаються не довше, ніж це потрібно для зазначених цілей. Строк визначається за такими критеріями: тривалість нашої співпраці; строки, встановлені законом для облікових і професійних записів; строк, протягом якого можуть бути заявлені правові вимоги.\n\nСтроки зберігання: [[ВКАЖІТЬ: строки для контактних даних, фінансових документів і робочих записів]]\n\nПісля завершення строку дані видаляються або знеособлюються.",
    },
    {
      id: "rights",
      heading: "7. Ваші права",
      body:
        "Ви можете:\n• дізнатися, чи обробляються ваші дані, отримати доступ до них та їх копію;\n• вимагати виправлення неточних даних;\n• просити про видалення даних або обмеження їх обробки;\n• заперечити проти обробки;\n• отримати дані у форматі, придатному для перенесення, коли це застосовно;\n• відкликати надану згоду.\n\nОбсяг цих прав залежить від застосовного законодавства. Щоб скористатися ними, зверніться за контактом із розділу 1.\n\nЯкщо ви вважаєте, що ваші дані обробляються неналежно, ви можете подати скаргу до наглядового органу: [[ВКАЖІТЬ: назва та контакт органу з питань захисту персональних даних]]",
    },
    {
      id: "provision",
      heading: "8. Чи обов'язково надавати дані",
      body:
        "Контактні дані та дані, потрібні для запису й оплати, необхідні для надання послуги: без них неможливо домовитися про зустріч чи оформити оплату. Інші відомості ви повідомляєте на власний розсуд.\n\nЗгода з розділу 10 повністю добровільна. Відмова від неї не впливає на доступ до послуг, їх обсяг чи якість.",
    },
    {
      id: "automation",
      heading: "9. Автоматизовані рішення",
      body:
        "[[ВКАЖІТЬ: «Рішення, які мають для вас правові чи подібні суттєві наслідки, не ухвалюються виключно автоматизовано; профілювання не здійснюється» — або опишіть таку обробку, якщо вона є]]",
    },
    {
      id: "optional-consent",
      heading: "10. Окрема добровільна згода: нагадування електронною поштою",
      body:
        "Мета: надсилати вам електронною поштою нагадування про заплановані зустрічі.\nЯкі дані використовуються: ваша адреса електронної пошти, дата і час зустрічі. Нагадування не містять відомостей про здоров'я чи зміст нашої роботи.\nПідстава: ваша згода. Ви надаєте її, позначивши окреме необов'язкове поле нижче; спочатку воно не позначене. Підпис під цим документом сам по собі згодою не є.\nЯкщо ви не даєте згоди: нагадування не надсилаються, а послуги ви отримуєте так само.\nВідкликання: згоду можна відкликати будь-коли і так само просто, як її надано, — повідомленням за контактом із розділу 1 або усно на зустрічі. Відкликання не впливає на законність обробки, здійсненої до нього.",
    },
    {
      id: "signature",
      heading: "Підтвердження отримання",
      body:
        "Я, {{client.first_name}} {{client.last_name}}, отримав(-ла) цю інформацію. Це підтвердження не є згодою на обробку даних.\n\nСпеціаліст: {{therapist.full_name}}\nДата: {{document.signed_at}}",
    },
  ],
  controls: [
    {
      id: "receipt",
      type: "required_checkbox",
      label:
        "Я отримав(-ла) цю інформацію про обробку персональних даних і мав(-ла) можливість її прочитати. Це лише підтвердження отримання, а не згода.",
      required: true,
    },
    {
      id: "email-reminders-consent",
      type: "optional_checkbox",
      label:
        "Необов'язково: я даю згоду на використання моєї електронної адреси та часу зустрічі, щоб надсилати мені нагадування про зустрічі електронною поштою. Я можу відкликати цю згоду будь-коли; відмова не впливає на отримання послуг.",
      required: false,
    },
  ],
};

export const PERSONAL_DATA_PL: StarterBody = {
  name: "Przetwarzanie danych osobowych",
  description:
    "Informacja o przetwarzaniu danych osobowych z odrębną, dobrowolną zgodą na jeden konkretny cel. Uzupełnij pola w nawiasach zgodnie ze swoją praktyką i właściwymi przepisami.",
  title: "Przetwarzanie danych osobowych",
  sessionBlock: noSessionBlock,
  sections: [
    {
      id: "intro",
      heading: "O tym dokumencie",
      body:
        "Szanowna Pani / Szanowny Panie {{client.first_name}}, poniżej wyjaśniamy, jakie Pani/Pana dane osobowe są przetwarzane w związku ze świadczeniem usług psychologicznych, w jakim celu, na jakiej podstawie oraz jakie prawa Pani/Panu przysługują.\n\nTo dokument informacyjny. Podpis potwierdza wyłącznie jego otrzymanie. Jedyna zgoda w tym dokumencie jest opisana w punkcie 10: jest dobrowolna i wyraża się ją osobnym zaznaczeniem.",
    },
    {
      id: "controller",
      heading: "1. Kto odpowiada za przetwarzanie danych",
      body:
        "Administrator danych osobowych: {{therapist.full_name}}\nForma działalności i dane rejestrowe: [[UZUPEŁNIJ: forma działalności i dane rejestrowe praktyki]]\nAdres: [[UZUPEŁNIJ: adres korespondencyjny]]\nKontakt w sprawach danych osobowych: [[UZUPEŁNIJ: e-mail lub telefon]]\nInspektor ochrony danych: [[UZUPEŁNIJ: dane kontaktowe inspektora albo „nie wyznaczono”]]",
    },
    {
      id: "purposes",
      heading: "2. Jakie dane, w jakim celu i na jakiej podstawie",
      body:
        "• Imię, nazwisko i dane kontaktowe (e-mail, telefon) — aby umawiać spotkania i pozostawać z Panią/Panem w kontakcie.\n  Podstawa prawna: [[UZUPEŁNIJ: podstawa dla tego celu, np. zawarcie i wykonanie umowy o świadczenie usług]]\n\n• Dane o spotkaniach (data, godzina, forma, status) — aby zorganizować pracę.\n  Podstawa prawna: [[UZUPEŁNIJ: podstawa dla tego celu]]\n\n• Dane o płatnościach (kwoty, daty, sposób płatności, faktury lub rachunki) — do rozliczeń i prowadzenia dokumentacji księgowej.\n  Podstawa prawna: [[UZUPEŁNIJ: podstawa dla tego celu, np. wykonanie umowy i obowiązek wynikający z przepisów]]\n\n• Notatki robocze specjalisty dotyczące przebiegu pracy — aby należycie świadczyć usługę.\n  Podstawa prawna: [[UZUPEŁNIJ: podstawa dla tego celu]]; w odniesieniu do danych wrażliwych — także punkt 3.",
    },
    {
      id: "health",
      heading: "3. Dane o zdrowiu i inne dane wrażliwe",
      body:
        "W trakcie pracy mogą być przetwarzane informacje o Pani/Pana stanie psychicznym i fizycznym oraz inne wrażliwe informacje, które Pani/Pan przekazuje. Takie dane wymagają odrębnej podstawy prawnej — dodatkowej wobec wskazanych w punkcie 2.\n\nOdrębna podstawa przetwarzania tych danych: [[UZUPEŁNIJ: odrębna podstawa prawna dla danych o zdrowiu zgodnie z właściwymi przepisami albo usuń ten punkt, jeśli takich danych nie przetwarzasz]]\n\nDane te nie są wykorzystywane do przypomnień, wysyłek informacyjnych ani reklamy.",
    },
    {
      id: "recipients",
      heading: "4. Kto może mieć dostęp do danych",
      body:
        "Dane nie są sprzedawane ani przekazywane do cudzych celów marketingowych. Dostęp do nich mogą mieć wyłącznie:\n• dostawcy usług technicznych przetwarzający dane na zlecenie specjalisty: [[UZUPEŁNIJ: kategorie lub nazwy podmiotów przetwarzających, np. system do prowadzenia praktyki, poczta elektroniczna, wideorozmowy, księgowość]];\n• superwizor — wyłącznie w formie zanonimizowanej;\n• organy publiczne — tylko wtedy, gdy wprost wymagają tego przepisy.",
    },
    {
      id: "transfers",
      heading: "5. Przekazywanie danych do innych państw",
      body:
        "[[UZUPEŁNIJ: czy dane są przekazywane do innych państw, do których i jakie zabezpieczenia są stosowane, albo „dane nie są przekazywane do innych państw”]]",
    },
    {
      id: "retention",
      heading: "6. Jak długo dane są przechowywane",
      body:
        "Dane są przechowywane nie dłużej, niż jest to potrzebne do wskazanych celów. Okres ustala się według następujących kryteriów: czas trwania naszej współpracy; okresy wymagane przepisami dla dokumentacji księgowej i zawodowej; okres, w którym mogą zostać zgłoszone roszczenia.\n\nOkresy przechowywania: [[UZUPEŁNIJ: okresy dla danych kontaktowych, dokumentów finansowych i notatek roboczych]]\n\nPo upływie tego okresu dane są usuwane lub anonimizowane.",
    },
    {
      id: "rights",
      heading: "7. Pani/Pana prawa",
      body:
        "Może Pani/Pan:\n• uzyskać potwierdzenie, czy dane są przetwarzane, dostęp do nich oraz ich kopię;\n• żądać sprostowania nieprawidłowych danych;\n• żądać usunięcia danych lub ograniczenia ich przetwarzania;\n• wnieść sprzeciw wobec przetwarzania;\n• otrzymać dane w formacie umożliwiającym ich przeniesienie, gdy ma to zastosowanie;\n• wycofać udzieloną zgodę.\n\nZakres tych praw zależy od właściwych przepisów. Aby z nich skorzystać, proszę skontaktować się, używając danych z punktu 1.\n\nJeżeli uważa Pani/Pan, że dane są przetwarzane nieprawidłowo, można wnieść skargę do organu nadzorczego: [[UZUPEŁNIJ: nazwa i dane kontaktowe organu właściwego w sprawach ochrony danych osobowych]]",
    },
    {
      id: "provision",
      heading: "8. Czy podanie danych jest obowiązkowe",
      body:
        "Dane kontaktowe oraz dane potrzebne do umówienia spotkania i rozliczenia są niezbędne do świadczenia usługi: bez nich nie można umówić spotkania ani rozliczyć płatności. Pozostałe informacje przekazuje Pani/Pan według własnego uznania.\n\nZgoda z punktu 10 jest w pełni dobrowolna. Jej brak nie wpływa na dostęp do usług, ich zakres ani jakość.",
    },
    {
      id: "automation",
      heading: "9. Zautomatyzowane decyzje",
      body:
        "[[UZUPEŁNIJ: „Decyzje wywołujące wobec Pani/Pana skutki prawne lub podobnie istotne nie są podejmowane wyłącznie w sposób zautomatyzowany; profilowanie nie jest stosowane” — albo opisz takie przetwarzanie, jeśli występuje]]",
    },
    {
      id: "optional-consent",
      heading: "10. Odrębna dobrowolna zgoda: przypomnienia e-mail",
      body:
        "Cel: wysyłanie pocztą elektroniczną przypomnień o zaplanowanych spotkaniach.\nWykorzystywane dane: adres e-mail oraz data i godzina spotkania. Przypomnienia nie zawierają informacji o zdrowiu ani o treści naszej pracy.\nPodstawa: Pani/Pana zgoda. Wyraża się ją, zaznaczając osobne, nieobowiązkowe pole poniżej; początkowo pole jest odznaczone. Sam podpis pod tym dokumentem nie oznacza zgody.\nBrak zgody: przypomnienia nie są wysyłane, a z usług korzysta Pani/Pan na takich samych zasadach.\nWycofanie: zgodę można wycofać w dowolnym momencie, równie łatwo, jak się ją wyraziło — wiadomością na kontakt z punktu 1 lub ustnie podczas spotkania. Wycofanie zgody nie wpływa na zgodność z prawem przetwarzania dokonanego przed jej wycofaniem.",
    },
    {
      id: "signature",
      heading: "Potwierdzenie otrzymania",
      body:
        "Ja, {{client.first_name}} {{client.last_name}}, otrzymałam/otrzymałem tę informację. To potwierdzenie nie jest zgodą na przetwarzanie danych.\n\nSpecjalista: {{therapist.full_name}}\nData: {{document.signed_at}}",
    },
  ],
  controls: [
    {
      id: "receipt",
      type: "required_checkbox",
      label:
        "Otrzymałam/otrzymałem tę informację o przetwarzaniu danych osobowych i miałam/miałem możliwość się z nią zapoznać. To wyłącznie potwierdzenie otrzymania, a nie zgoda.",
      required: true,
    },
    {
      id: "email-reminders-consent",
      type: "optional_checkbox",
      label:
        "Nieobowiązkowo: wyrażam zgodę na wykorzystanie mojego adresu e-mail oraz terminu spotkania do wysyłania mi przypomnień o spotkaniach pocztą elektroniczną. Mogę wycofać tę zgodę w każdej chwili; jej brak nie wpływa na korzystanie z usług.",
      required: false,
    },
  ],
};

/* ───────────────────────── Crisis safety plan ───────────────────────── */

export const SAFETY_PLAN_UK: StarterBody = {
  name: "План безпеки у кризовій ситуації",
  description:
    "Спільна рамка плану безпеки на випадок суїцидальної кризи. Шаблон не містить особистих даних: відомості клієнта вносьте лише в чернетку конкретного клієнта перед надсиланням.",
  title: "План безпеки",
  sessionBlock: noSessionBlock,
  sections: [
    {
      id: "urgent",
      heading: "Якщо є безпосередня небезпека",
      body:
        "Якщо ви в безпосередній небезпеці або відчуваєте, що не можете себе вберегти:\n1. Одразу зателефонуйте до місцевої служби екстреної допомоги: [[ВКАЖІТЬ: номер екстреної служби там, де перебуває клієнт]]\n2. Попросіть людину, з якою вам безпечно, побути поруч, доки не надійде допомога.\n3. Не чекайте на відповідь терапевта: спеціаліст може бути недоступний і не замінює екстрену допомогу.",
    },
    {
      id: "about",
      heading: "Про цей план",
      body:
        "{{client.first_name}}, цей план ми складаємо разом. У ньому — ваші власні кроки на випадок, коли з'являються думки про самогубство або стає надто важко.\n\nПлан не є договором, обіцянкою чи умовою нашої роботи. Він нічого від вас не вимагає, не передбачає жодних наслідків, якщо щось піде інакше, і нічого не гарантує. Його можна змінити будь-коли.",
    },
    {
      id: "warning-signs",
      heading: "1. Мої попереджувальні сигнали",
      body:
        "Думки, образи, настрій, ситуації чи поведінка, які підказують, що криза наближається:\n• [[ВКАЖІТЬ: сигнал 1]]\n• [[ВКАЖІТЬ: сигнал 2]]\n• [[ВКАЖІТЬ: сигнал 3]]",
    },
    {
      id: "coping",
      heading: "2. Що я можу зробити сам(-а)",
      body:
        "Те, що допомагає мені пережити найважчі хвилини без сторонньої допомоги:\n• [[ВКАЖІТЬ: крок 1]]\n• [[ВКАЖІТЬ: крок 2]]\n• [[ВКАЖІТЬ: крок 3]]",
    },
    {
      id: "distraction",
      heading: "3. Люди та місця, які допомагають відволіктися",
      body:
        "Тут не обов'язково говорити про те, що відбувається, — достатньо побути серед людей або змінити обстановку.\n• Людина: [[ВКАЖІТЬ: ім'я та телефон]]\n• Людина: [[ВКАЖІТЬ: ім'я та телефон]]\n• Місце: [[ВКАЖІТЬ: місце, де мені спокійніше]]",
    },
    {
      id: "trusted-contacts",
      heading: "4. Кого я можу попросити про допомогу",
      body:
        "Люди, яким я довіряю і яким можу сказати, що мені важко:\n• Довірена особа: [[ВКАЖІТЬ: ім'я та телефон]]\n• Запасний контакт: [[ВКАЖІТЬ: ім'я та телефон]]\n\nЩо я можу сказати, наприклад: «Мені зараз дуже важко, і я не хочу залишатися наодинці. Можеш побути зі мною або поговорити?»",
    },
    {
      id: "professionals",
      heading: "5. Фахівці та служби",
      body:
        "• Мій спеціаліст: {{therapist.full_name}}, [[ВКАЖІТЬ: телефон і години, коли можна звернутися]]\n• У неробочий час: [[ВКАЖІТЬ: до кого звертатися поза робочими годинами спеціаліста]]\n• Місцева лінія кризової підтримки: [[ВКАЖІТЬ: назва та номер]]\n• Найближче відділення невідкладної допомоги: [[ВКАЖІТЬ: назва та адреса]]\n• Екстрена служба: [[ВКАЖІТЬ: номер]]",
    },
    {
      id: "environment",
      heading: "6. Як зробити моє оточення безпечнішим",
      body:
        "Що я приберу або зроблю менш доступним на цей час: [[ВКАЖІТЬ: що саме і як]]\nХто з довірених людей мені в цьому допоможе: [[ВКАЖІТЬ: ім'я]]",
    },
    {
      id: "copy-sharing",
      heading: "7. Де зберігається план і хто про нього знає",
      body:
        "Де лежить моя копія плану: [[ВКАЖІТЬ: місце, де план легко знайти]]\nЗ ким я погоджуюся поділитися планом: [[ВКАЖІТЬ: імена або «ні з ким»]]",
    },
    {
      id: "review",
      heading: "8. Коли ми переглянемо план",
      body: "Наступний перегляд: [[ВКАЖІТЬ: дата або подія]]\nМи також повертаємося до плану щоразу, коли щось змінюється.",
    },
    {
      id: "signature",
      heading: "Підтвердження",
      body:
        "Я, {{client.first_name}} {{client.last_name}}, брав(-ла) участь у складанні цього плану і знаю, де його знайти. Це не обіцянка і не зобов'язання.\n\nСпеціаліст: {{therapist.full_name}}\nДата: {{document.signed_at}}",
    },
  ],
  controls: [
    {
      id: "participation",
      type: "required_checkbox",
      label: "Я брав(-ла) участь у складанні цього плану і знаю, де знайти його копію.",
      required: true,
    },
  ],
};

export const SAFETY_PLAN_PL: StarterBody = {
  name: "Plan bezpieczeństwa w sytuacji kryzysowej",
  description:
    "Wspólna rama planu bezpieczeństwa na wypadek kryzysu samobójczego. Szablon nie zawiera danych osobistych: informacje klienta wpisuj wyłącznie w wersji roboczej konkretnego klienta przed wysłaniem.",
  title: "Plan bezpieczeństwa",
  sessionBlock: noSessionBlock,
  sections: [
    {
      id: "urgent",
      heading: "Jeśli istnieje bezpośrednie zagrożenie",
      body:
        "Jeśli jesteś w bezpośrednim niebezpieczeństwie albo czujesz, że nie możesz zadbać o swoje bezpieczeństwo:\n1. Od razu zadzwoń do lokalnych służb ratunkowych: [[UZUPEŁNIJ: numer alarmowy w miejscu pobytu klienta]]\n2. Poproś osobę, przy której czujesz się bezpiecznie, aby została z Tobą do czasu nadejścia pomocy.\n3. Nie czekaj na odpowiedź terapeuty: specjalista może być niedostępny i nie zastępuje pomocy ratunkowej.",
    },
    {
      id: "about",
      heading: "O tym planie",
      body:
        "{{client.first_name}}, ten plan tworzymy wspólnie. Zawiera Twoje własne kroki na wypadek, gdy pojawiają się myśli samobójcze albo robi się zbyt trudno.\n\nPlan nie jest umową, obietnicą ani warunkiem naszej pracy. Niczego od Ciebie nie wymaga, nie przewiduje żadnych konsekwencji, jeśli coś potoczy się inaczej, i niczego nie gwarantuje. Można go zmienić w każdej chwili.",
    },
    {
      id: "warning-signs",
      heading: "1. Moje sygnały ostrzegawcze",
      body:
        "Myśli, obrazy, nastrój, sytuacje lub zachowania, które podpowiadają, że kryzys się zbliża:\n• [[UZUPEŁNIJ: sygnał 1]]\n• [[UZUPEŁNIJ: sygnał 2]]\n• [[UZUPEŁNIJ: sygnał 3]]",
    },
    {
      id: "coping",
      heading: "2. Co mogę zrobić samodzielnie",
      body:
        "To, co pomaga mi przetrwać najtrudniejsze chwile bez pomocy innych:\n• [[UZUPEŁNIJ: krok 1]]\n• [[UZUPEŁNIJ: krok 2]]\n• [[UZUPEŁNIJ: krok 3]]",
    },
    {
      id: "distraction",
      heading: "3. Ludzie i miejsca, które pomagają oderwać myśli",
      body:
        "Nie trzeba tu rozmawiać o tym, co się dzieje — wystarczy pobyć wśród ludzi albo zmienić otoczenie.\n• Osoba: [[UZUPEŁNIJ: imię i telefon]]\n• Osoba: [[UZUPEŁNIJ: imię i telefon]]\n• Miejsce: [[UZUPEŁNIJ: miejsce, w którym jest mi spokojniej]]",
    },
    {
      id: "trusted-contacts",
      heading: "4. Kogo mogę poprosić o pomoc",
      body:
        "Osoby, którym ufam i którym mogę powiedzieć, że jest mi trudno:\n• Zaufana osoba: [[UZUPEŁNIJ: imię i telefon]]\n• Kontakt zapasowy: [[UZUPEŁNIJ: imię i telefon]]\n\nCo mogę powiedzieć, na przykład: „Jest mi teraz bardzo ciężko i nie chcę być sam/sama. Możesz ze mną pobyć albo porozmawiać?”",
    },
    {
      id: "professionals",
      heading: "5. Specjaliści i służby",
      body:
        "• Mój specjalista: {{therapist.full_name}}, [[UZUPEŁNIJ: telefon i godziny, w których można się kontaktować]]\n• Poza godzinami pracy: [[UZUPEŁNIJ: do kogo się zwrócić poza godzinami pracy specjalisty]]\n• Lokalny telefon wsparcia w kryzysie: [[UZUPEŁNIJ: nazwa i numer]]\n• Najbliższa placówka pomocy doraźnej: [[UZUPEŁNIJ: nazwa i adres]]\n• Służby ratunkowe: [[UZUPEŁNIJ: numer]]",
    },
    {
      id: "environment",
      heading: "6. Jak uczynić moje otoczenie bezpieczniejszym",
      body:
        "Co usunę albo uczynię trudniej dostępnym na ten czas: [[UZUPEŁNIJ: co i w jaki sposób]]\nKto z zaufanych osób mi w tym pomoże: [[UZUPEŁNIJ: imię]]",
    },
    {
      id: "copy-sharing",
      heading: "7. Gdzie jest plan i kto o nim wie",
      body:
        "Gdzie znajduje się moja kopia planu: [[UZUPEŁNIJ: miejsce, w którym łatwo go znaleźć]]\nKomu zgadzam się udostępnić plan: [[UZUPEŁNIJ: imiona albo „nikomu”]]",
    },
    {
      id: "review",
      heading: "8. Kiedy wrócimy do planu",
      body: "Następny przegląd: [[UZUPEŁNIJ: data lub wydarzenie]]\nWracamy do planu także zawsze wtedy, gdy coś się zmienia.",
    },
    {
      id: "signature",
      heading: "Potwierdzenie",
      body:
        "Ja, {{client.first_name}} {{client.last_name}}, brałam/brałem udział w tworzeniu tego planu i wiem, gdzie go znaleźć. To nie jest obietnica ani zobowiązanie.\n\nSpecjalista: {{therapist.full_name}}\nData: {{document.signed_at}}",
    },
  ],
  controls: [
    {
      id: "participation",
      type: "required_checkbox",
      label: "Brałam/brałem udział w tworzeniu tego planu i wiem, gdzie znaleźć jego kopię.",
      required: true,
    },
  ],
};
