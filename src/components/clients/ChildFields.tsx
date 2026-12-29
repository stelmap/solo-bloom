import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLanguage } from "@/i18n/LanguageContext";
import { childGuardianText } from "@/i18n/childGuardianText";
import { GUARDIAN_RELATIONSHIPS, ageOn, validDateOfBirth, type GuardianRelationship } from "@/lib/childGuardians";

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface ChildValue { is_child: boolean; date_of_birth: string }
export interface FirstGuardianValue { full_name: string; relationship: GuardianRelationship; phone: string; email: string }
export const EMPTY_FIRST_GUARDIAN: FirstGuardianValue = { full_name: "", relationship: "mother", phone: "", email: "" };

/** Child mark and date of birth, shared by the create and edit client forms. */
export function ChildFields({ value, onChange, idPrefix, firstGuardian, onFirstGuardianChange, note }: {
  value: ChildValue; onChange: (v: ChildValue) => void; idPrefix: string;
  /** Create form only: one optional adult contact, saved with no permissions ticked. */
  firstGuardian?: FirstGuardianValue; onFirstGuardianChange?: (v: FirstGuardianValue) => void;
  note?: string;
}) {
  const { lang } = useLanguage();
  const T = childGuardianText(lang);
  const today = todayIso();
  const dobOk = validDateOfBirth(value.date_of_birth, today);
  const age = ageOn(value.date_of_birth, today);
  return (
    <div className="space-y-3" data-testid="child-fields">
      <div className="flex items-start gap-2.5">
        <Checkbox id={`${idPrefix}-is-child`} checked={value.is_child} className="mt-0.5"
          onCheckedChange={(v) => onChange({ ...value, is_child: v === true })} />
        <div className="min-w-0">
          <Label htmlFor={`${idPrefix}-is-child`} className="cursor-pointer">{T.childLabel}</Label>
          {value.is_child && <p className="text-xs text-muted-foreground mt-1">{T.childHint}</p>}
        </div>
      </div>
      {value.is_child && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-border p-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-dob`}>{T.dob}{age != null && <span className="ml-2 font-normal text-muted-foreground">{T.age(age)}</span>}</Label>
            <Input id={`${idPrefix}-dob`} type="date" min="1900-01-01" max={today} value={value.date_of_birth}
              aria-invalid={!dobOk} aria-describedby={!dobOk ? `${idPrefix}-dob-err` : undefined}
              onChange={(e) => onChange({ ...value, date_of_birth: e.target.value })} />
            {!dobOk && <p id={`${idPrefix}-dob-err`} className="text-xs text-destructive">{T.dobInvalid}</p>}
          </div>
          {note && <p className="text-xs text-muted-foreground sm:self-end">{note}</p>}
          {firstGuardian && onFirstGuardianChange && (
            <fieldset className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-border pt-3">
              <legend className="sr-only">{T.firstGuardian}</legend>
              <p className="sm:col-span-2 text-xs font-medium text-foreground" aria-hidden>{T.firstGuardian}</p>
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-g-name`}>{T.guardianName}</Label>
                <Input id={`${idPrefix}-g-name`} value={firstGuardian.full_name} maxLength={200}
                  onChange={(e) => onFirstGuardianChange({ ...firstGuardian, full_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-g-rel`}>{T.relationship}</Label>
                <Select value={firstGuardian.relationship} onValueChange={(v) => onFirstGuardianChange({ ...firstGuardian, relationship: v as GuardianRelationship })}>
                  <SelectTrigger id={`${idPrefix}-g-rel`}><SelectValue /></SelectTrigger>
                  <SelectContent>{GUARDIAN_RELATIONSHIPS.map((r) => <SelectItem key={r} value={r}>{T.rel[r]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-g-phone`}>{T.phone}</Label>
                <Input id={`${idPrefix}-g-phone`} value={firstGuardian.phone} maxLength={50}
                  onChange={(e) => onFirstGuardianChange({ ...firstGuardian, phone: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${idPrefix}-g-email`}>{T.email}</Label>
                <Input id={`${idPrefix}-g-email`} type="email" value={firstGuardian.email} maxLength={320}
                  onChange={(e) => onFirstGuardianChange({ ...firstGuardian, email: e.target.value })} />
              </div>
              <p className="sm:col-span-2 text-xs text-muted-foreground">{T.moreInCard}</p>
            </fieldset>
          )}
        </div>
      )}
    </div>
  );
}
