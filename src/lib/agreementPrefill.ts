// Fills practice and client details saved in the system into a client's agreement draft, once, when the
// draft is created. The reusable template keeps the tokens; a detail the system does not have becomes an
// editable [[…]] field in catalogue documents, so the link guard still asks for it.
import { starterIdentity, type DocumentLanguage } from "@/lib/agreementStarters";

export type PrefillFacts = {
  therapistEmail?: string | null;
  therapistPhone?: string | null;
  therapistAddress?: string | null;
  /** Business name and registration number, as saved in the practice profile. */
  therapistRegistration?: string | null;
  clientPhone?: string | null;
};

export const PREFILL_TOKENS = ["therapist.email", "therapist.phone", "therapist.address", "therapist.registration", "client.phone"] as const;
type Token = (typeof PREFILL_TOKENS)[number];

const MISSING: Record<DocumentLanguage, Record<Token, string>> = {
  uk: {
    "therapist.email": "[[ВКАЖІТЬ: email спеціаліста]]", "therapist.phone": "[[ВКАЖІТЬ: телефон спеціаліста]]",
    "therapist.address": "[[ВКАЖІТЬ: поштова адреса]]", "therapist.registration": "[[ВКАЖІТЬ: форма діяльності та реєстраційні дані практики]]",
    "client.phone": "[[ВКАЖІТЬ: телефон клієнта]]",
  },
  pl: {
    "therapist.email": "[[UZUPEŁNIJ: e-mail specjalisty]]", "therapist.phone": "[[UZUPEŁNIJ: telefon specjalisty]]",
    "therapist.address": "[[UZUPEŁNIJ: adres korespondencyjny]]", "therapist.registration": "[[UZUPEŁNIJ: forma działalności i dane rejestrowe praktyki]]",
    "client.phone": "[[UZUPEŁNIJ: telefon klienta]]",
  },
};
const BLANK = "_________";

export function prefillText(text: string, facts: PrefillFacts, documentLanguage: DocumentLanguage | null): string {
  const values: Record<Token, string | null | undefined> = {
    "therapist.email": facts.therapistEmail, "therapist.phone": facts.therapistPhone, "therapist.address": facts.therapistAddress,
    "therapist.registration": facts.therapistRegistration, "client.phone": facts.clientPhone,
  };
  return String(text ?? "").replace(/\{\{\s*([a-z_.]+)\s*\}\}/gi, (whole, key) => {
    const k = String(key).toLowerCase() as Token;
    if (!PREFILL_TOKENS.includes(k)) return whole; // name, email and date tokens are filled when the client opens the document
    const v = String(values[k] ?? "").trim();
    return v || (documentLanguage ? MISSING[documentLanguage][k] : BLANK);
  });
}

/** Content and controls for a new client draft, with system details filled in; identity and everything else are kept. */
export function prefillAgreement<C extends Record<string, any>>(content: C, controls: any[], facts: PrefillFacts): { content: C; controls: any[] } {
  const lang = starterIdentity(content)?.documentLanguage ?? null;
  const c = JSON.parse(JSON.stringify(content ?? {}));
  if (Array.isArray(c.sections)) {
    c.sections = c.sections.map((s: any) => ({ ...s, heading: prefillText(s?.heading ?? "", facts, lang), body: prefillText(s?.body ?? "", facts, lang) }));
  }
  const k = (Array.isArray(controls) ? JSON.parse(JSON.stringify(controls)) : []).map((x: any) => ({ ...x, label: prefillText(x?.label ?? "", facts, lang) }));
  return { content: c, controls: k };
}

export function registrationLine(businessName?: string | null, businessId?: string | null): string {
  return [businessName, businessId].map((v) => String(v ?? "").trim()).filter(Boolean).join(", ");
}
