/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Button, Container, Head, Heading, Html, Preview, Section, Text } from 'npm:@react-email/components@0.0.22'
import type { TemplateEntry } from './registry.ts'

// To the group's organizer. Deliberately carries no applicant name, contact
// details or form answers: those stay behind sign-in.
type Lang = 'uk' | 'en' | 'pl' | 'de' | 'fr' | 'ru'
const L: Record<Lang, { subject: string; title: string; body: string; wait: string; group: string; cta: string; note: string }> = {
  uk: { subject: 'Нова заявка в групу', title: 'Нова заявка в групу', body: 'Надійшла нова заявка на участь у вашій групі. Перегляньте її та прийміть рішення.', wait: 'Група заповнена, тому заявку додано до списку очікування.', group: 'Група', cta: 'Відкрити заявки', note: 'Деталі заявки доступні лише після входу у ваш акаунт.' },
  en: { subject: 'New group application', title: 'New group application', body: 'A new application to join your group has arrived. Review it and make a decision.', wait: 'The group is full, so the application was added to the waiting list.', group: 'Group', cta: 'Open applications', note: 'Application details are available only after you sign in to your account.' },
  pl: { subject: 'Nowe zgłoszenie do grupy', title: 'Nowe zgłoszenie do grupy', body: 'Wpłynęło nowe zgłoszenie do Twojej grupy. Przejrzyj je i podejmij decyzję.', wait: 'Grupa jest pełna, dlatego zgłoszenie trafiło na listę oczekujących.', group: 'Grupa', cta: 'Otwórz zgłoszenia', note: 'Szczegóły zgłoszenia są dostępne dopiero po zalogowaniu się na konto.' },
  de: { subject: 'Neue Gruppenanmeldung', title: 'Neue Gruppenanmeldung', body: 'Für Ihre Gruppe ist eine neue Anmeldung eingegangen. Bitte prüfen Sie sie und entscheiden Sie.', wait: 'Die Gruppe ist voll, daher steht die Anmeldung auf der Warteliste.', group: 'Gruppe', cta: 'Anmeldungen öffnen', note: 'Details zur Anmeldung sehen Sie erst nach der Anmeldung in Ihrem Konto.' },
  fr: { subject: 'Nouvelle demande d’inscription au groupe', title: 'Nouvelle demande d’inscription au groupe', body: 'Une nouvelle demande de participation à votre groupe est arrivée. Consultez-la et prenez votre décision.', wait: 'Le groupe est complet : la demande a été placée sur la liste d’attente.', group: 'Groupe', cta: 'Ouvrir les demandes', note: 'Les détails de la demande ne sont accessibles qu’après connexion à votre compte.' },
  ru: { subject: 'Новая заявка в группу', title: 'Новая заявка в группу', body: 'Поступила новая заявка на участие в вашей группе. Просмотрите её и примите решение.', wait: 'Группа заполнена, поэтому заявка добавлена в список ожидания.', group: 'Группа', cta: 'Открыть заявки', note: 'Детали заявки доступны только после входа в ваш аккаунт.' },
}
const pick = (l?: string): Lang => (l && l in L ? (l as Lang) : 'en')

interface Props { language?: string; groupName?: string; waitlisted?: boolean; url?: string }

const Email = (p: Props) => {
  const t = L[pick(p.language)]
  return (
    <Html lang={pick(p.language)}>
      <Head />
      <Preview>{p.groupName ? `${t.title} — ${p.groupName}` : t.title}</Preview>
      <Body style={{ backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif', margin: 0, padding: '24px 0' }}>
        <Container style={{ maxWidth: 560, margin: '0 auto', padding: '20px 25px' }}>
          <Text style={{ fontSize: 18, fontWeight: 700, margin: '0 0 16px' }}>
            <span style={{ color: '#1e293b' }}>Solo</span><span style={{ color: '#f97316' }}> .Bizz</span>
          </Text>
          <Heading style={{ fontSize: 22, margin: '0 0 12px', color: '#1e293b' }}>{t.title}</Heading>
          {p.groupName && <Text style={{ margin: '0 0 8px', fontSize: 14, color: '#1f2937' }}><strong>{t.group}:</strong> {p.groupName}</Text>}
          <Text style={{ margin: '0 0 8px', fontSize: 14, color: '#1f2937' }}>{t.body}</Text>
          {p.waitlisted && <Text style={{ margin: '0 0 8px', fontSize: 14, color: '#1f2937' }}>{t.wait}</Text>}
          {p.url && (
            <Section style={{ margin: '20px 0' }}>
              <Button href={p.url} style={{ backgroundColor: '#f97316', color: '#ffffff', padding: '12px 20px', borderRadius: 8, fontWeight: 700, fontSize: 14, textDecoration: 'none' }}>{t.cta}</Button>
            </Section>
          )}
          <Text style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>{t.note}</Text>
        </Container>
      </Body>
    </Html>
  )
}

export const template = {
  component: Email,
  subject: (d: Record<string, any>) => d.groupName ? `${L[pick(d.language)].subject} — ${d.groupName}` : L[pick(d.language)].subject,
  displayName: 'New group application (to organizer)',
  previewData: { language: 'uk', groupName: 'Група підтримки', waitlisted: false, url: 'https://solo-bizz.com/auth?next=%2Fgroups' },
} satisfies TemplateEntry
