"use client";

import { AlertTriangleIcon, CheckCircleIcon, CircleIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type ConfidenceLevel = "high" | "medium" | "low";

const CONFIG = {
  high: {
    label: "High",
    icon: CheckCircleIcon,
    className:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  },
  medium: {
    label: "Medium",
    icon: CircleIcon,
    className:
      "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  },
  low: {
    label: "Low",
    icon: AlertTriangleIcon,
    className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  },
} as const;

export function ConfidenceBadge({
  level,
  percentage,
}: {
  level: ConfidenceLevel;
  percentage?: number | null;
}) {
  const config = CONFIG[level];
  const Icon = config.icon;
  const percentLabel =
    percentage == null ? "unknown" : `${Math.round(percentage)}%`;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            className={cn("border-transparent gap-1", config.className)}
            aria-label={`Confidence: ${config.label}, ${percentLabel}`}
          >
            <Icon className="size-3" />
            {config.label}
          </Badge>
        </TooltipTrigger>
        <TooltipContent>{percentLabel} confidence</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
