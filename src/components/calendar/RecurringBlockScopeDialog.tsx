import { useEffect, useState } from "react";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useLanguage } from "@/i18n/LanguageContext";
import type { SeriesScope } from "@/lib/blockedTimeSeries";

type Copy = {
  editTitle: string; deleteTitle: string; editDesc: string; deleteDesc: string;
  only: string; following: string; all: string; save: string; remove: string; cancel: string;
};

const COPY: Record<string, Copy> = {
  en: {
    editTitle: "Change recurring unavailable time", deleteTitle: "Delete recurring unavailable time",
    editDesc: "This block repeats. Choose which events to change.", deleteDesc: "This block repeats. Choose which events to delete. Client meetings are not affected.",
    only: "This event only", following: "This and all following events", all: "All events in the series",
    save: "Save", remove: "Delete", cancel: "Cancel",
  },
  uk: {
    editTitle: "Змінити повторюваний недоступний час", deleteTitle: "Видалити повторюваний недоступний час",
    editDesc: "Цей блок повторюється. Оберіть, які події змінити.", deleteDesc: "Цей блок повторюється. Оберіть, які події видалити. Зустрічі з клієнтами не змінюються.",
    only: "Лише цю подію", following: "Цю та всі наступні події", all: "Усі події серії",
    save: "Зберегти", remove: "Видалити", cancel: "Скасувати",
  },
  ru: {
    editTitle: "Изменить повторяющееся недоступное время", deleteTitle: "Удалить повторяющееся недоступное время",
    editDesc: "Этот блок повторяется. Выберите, какие события изменить.", deleteDesc: "Этот блок повторяется. Выберите, какие события удалить. Встречи с клиентами не меняются.",
    only: "Только это событие", following: "Это и все последующие события", all: "Все события серии",
    save: "Сохранить", remove: "Удалить", cancel: "Отмена",
  },
  pl: {
    editTitle: "Zmień cykliczny czas niedostępny", deleteTitle: "Usuń cykliczny czas niedostępny",
    editDesc: "Ta blokada się powtarza. Wybierz, które wydarzenia zmienić.", deleteDesc: "Ta blokada się powtarza. Wybierz, które wydarzenia usunąć. Spotkania z klientami pozostają bez zmian.",
    only: "Tylko to wydarzenie", following: "To i wszystkie następne wydarzenia", all: "Wszystkie wydarzenia w serii",
    save: "Zapisz", remove: "Usuń", cancel: "Anuluj",
  },
  fr: {
    editTitle: "Modifier la période bloquée récurrente", deleteTitle: "Supprimer la période bloquée récurrente",
    editDesc: "Ce blocage se répète. Choisissez les événements à modifier.", deleteDesc: "Ce blocage se répète. Choisissez les événements à supprimer. Les rendez-vous clients ne sont pas modifiés.",
    only: "Cet événement uniquement", following: "Cet événement et tous les suivants", all: "Tous les événements de la série",
    save: "Enregistrer", remove: "Supprimer", cancel: "Annuler",
  },
  de: {
    editTitle: "Wiederkehrende blockierte Zeit ändern", deleteTitle: "Wiederkehrende blockierte Zeit löschen",
    editDesc: "Diese Blockierung wiederholt sich. Wählen Sie, welche Termine geändert werden.", deleteDesc: "Diese Blockierung wiederholt sich. Wählen Sie, welche Termine gelöscht werden. Kliententermine bleiben unverändert.",
    only: "Nur dieser Termin", following: "Dieser und alle folgenden Termine", all: "Alle Termine der Serie",
    save: "Speichern", remove: "Löschen", cancel: "Abbrechen",
  },
};

interface Props {
  mode: "edit" | "delete" | null;
  busy?: boolean;
  onConfirm: (scope: SeriesScope) => void;
  onCancel: () => void;
}

export function RecurringBlockScopeDialog({ mode, busy, onConfirm, onCancel }: Props) {
  const { lang } = useLanguage();
  const C = COPY[lang as string] || COPY.en;
  const [scope, setScope] = useState<SeriesScope>("this");
  const [shown, setShown] = useState<"edit" | "delete">("edit");
  useEffect(() => { if (mode) { setScope("this"); setShown(mode); } }, [mode]);
  const isDelete = shown === "delete";

  return (
    <AlertDialog open={mode !== null} onOpenChange={(o) => { if (!o && !busy) onCancel(); }}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{isDelete ? C.deleteTitle : C.editTitle}</AlertDialogTitle>
          <AlertDialogDescription>{isDelete ? C.deleteDesc : C.editDesc}</AlertDialogDescription>
        </AlertDialogHeader>
        <RadioGroup value={scope} onValueChange={(v) => setScope(v as SeriesScope)} className="gap-2">
          {([["this", C.only], ["following", C.following], ["all", C.all]] as const).map(([value, label]) => (
            <Label
              key={value}
              htmlFor={`block-scope-${value}`}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 text-sm font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
            >
              <RadioGroupItem id={`block-scope-${value}`} value={value} />
              {label}
            </Label>
          ))}
        </RadioGroup>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{C.cancel}</AlertDialogCancel>
          <Button variant={isDelete ? "destructive" : "default"} disabled={busy} onClick={() => onConfirm(scope)}>
            {isDelete ? C.remove : C.save}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
