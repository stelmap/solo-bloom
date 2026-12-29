import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/i18n/LanguageContext";
import { childGuardianText, relationText } from "@/i18n/childGuardianText";
import type { GuardianLink } from "@/lib/childGuardians";
import { participantCount, selectableLinks, toggleParticipant, type MeetingParticipants } from "@/lib/familyParticipants";

/**
 * CHILD-03: tick-list of the people a meeting on a child's card is for (the group-style pattern).
 * Shown only for a child with guardian contacts. It never changes the price or creates clients.
 */
export function FamilyParticipantsField({ client, links, value, onChange }: {
  client: { id: string; name: string; is_child?: boolean } | undefined;
  links: GuardianLink[];
  value: MeetingParticipants;
  onChange: (p: MeetingParticipants) => void;
}) {
  const { lang } = useLanguage();
  const T = childGuardianText(lang);
  if (!client) return null;
  const rows = selectableLinks(client.id, links, value);
  if (rows.length === 0 || (!client.is_child && value.guardian_link_ids.length === 0)) return null;
  const last = participantCount(value) === 1;
  const row = (id: string, checked: boolean, title: string, sub: string) => (
    <label key={id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1 text-sm hover:bg-muted/60">
      <Checkbox
        checked={checked}
        disabled={checked && last}
        onCheckedChange={() => onChange(toggleParticipant(value, id))}
        aria-label={`${title} — ${sub}`}
      />
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{sub}</span>
    </label>
  );
  return (
    <div className="space-y-1.5" data-testid="family-participants">
      <Label>{T.participantsTitle}</Label>
      <div className="rounded-xl border border-border p-1">
        {row("child", value.includes_child, client.name, T.partChild)}
        {rows.map((l) => row(l.id, value.guardian_link_ids.includes(l.id), l.guardian!.full_name,
          relationText(T, l) + (l.archived_at ? ` · ${T.partArchived}` : "")))}
      </div>
      <p className="text-xs text-muted-foreground">{T.participantsHint}</p>
    </div>
  );
}
