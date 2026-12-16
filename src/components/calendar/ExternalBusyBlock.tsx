import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { BusySegment } from "@/lib/googleCalendarBlocks";

/** Read-only neutral block for time that is busy in Google Calendar. Carries no event details. */
export function ExternalBusyBlock({ segment, rowHeight, cellHour, lastHourExclusive, label, tooltip }: {
  segment: BusySegment; rowHeight: number; cellHour: number; lastHourExclusive: number; label: string; tooltip: string;
}) {
  const start = Math.max(segment.startMin, cellHour * 60);
  const end = Math.min(segment.endMin, lastHourExclusive * 60);
  const top = ((start - cellHour * 60) / 60) * rowHeight;
  const height = Math.max(((end - start) / 60) * rowHeight - 2, 14);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          data-testid="external-busy-block"
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-1 z-[4] overflow-hidden rounded-md border border-dashed border-muted-foreground/40 bg-muted/70 px-1.5 py-0.5 text-[11px] leading-tight text-muted-foreground cursor-default"
          style={{ top: `${top}px`, height: `${height}px`, backgroundImage: "repeating-linear-gradient(135deg, transparent 0 6px, hsl(var(--muted-foreground) / 0.08) 6px 12px)" }}
        >
          {label}
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-64 text-xs">{tooltip}</TooltipContent>
    </Tooltip>
  );
}
