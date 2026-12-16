import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { MEETING_SHARE_BESIDE_BUSY, type BusySegment } from "@/lib/googleCalendarBlocks";

/** Read-only neutral block for time that is busy in Google Calendar. Carries no event details. */
export function ExternalBusyBlock({ segment, rowHeight, cellHour, lastHourExclusive, label, tooltip, besideMeeting = false }: {
  segment: BusySegment; rowHeight: number; cellHour: number; lastHourExclusive: number; label: string; tooltip: string;
  /** A meeting overlaps this time: the block takes the right part of the column so both stay visible. */
  besideMeeting?: boolean;
}) {
  const areaLeft = besideMeeting ? MEETING_SHARE_BESIDE_BUSY : 0;
  const laneWidth = (100 - areaLeft) / segment.lanes;
  const left = areaLeft + laneWidth * segment.lane;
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
          className="absolute z-[4] overflow-hidden whitespace-nowrap rounded-md border border-dashed border-muted-foreground/40 bg-muted px-1.5 py-0.5 text-[11px] leading-tight text-muted-foreground cursor-default"
          style={{ top: `${top}px`, height: `${height}px`, left: `calc(${left}% + 2px)`, width: `calc(${laneWidth}% - 4px)`, backgroundImage: "repeating-linear-gradient(135deg, transparent 0 6px, hsl(var(--muted-foreground) / 0.08) 6px 12px)" }}
        >
          {label}
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-w-64 text-xs">{tooltip}</TooltipContent>
    </Tooltip>
  );
}
