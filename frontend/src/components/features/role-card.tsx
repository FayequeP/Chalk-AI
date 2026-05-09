"use client";

import { cn } from "@/lib/utils";
import type { UserRole } from "@/types";

type RoleCardProps = {
  userRole: UserRole;
  selected: boolean;
  onSelect: (role: UserRole) => void;
};

const ROLE_META: Record<
  UserRole,
  {
    icon: string;
    label: string;
    description: string;
    accent: string;
    ring: string;
  }
> = {
  teacher: {
    icon: "\u{1F393}",
    label: "Teacher",
    description: "Create, grade, and manage your classroom",
    accent: "border-primary bg-primary/5 text-primary",
    ring: "ring-primary",
  },
  student: {
    icon: "\u{1F4DA}",
    label: "Student",
    description: "Learn, ask questions, and get feedback",
    accent: "border-student-primary bg-student-primary/5 text-student-primary",
    ring: "ring-student-primary",
  },
};

export function RoleCard({ userRole, selected, onSelect }: RoleCardProps) {
  const meta = ROLE_META[userRole];

  return (
    <button
      aria-pressed={selected}
      className={cn(
        "flex flex-col items-center gap-3 rounded-2xl border-2 p-6 text-center transition-all focus:outline-none focus:ring-2 focus:ring-offset-2",
        selected
          ? `${meta.accent} ${meta.ring} ring-2`
          : "border-input bg-card text-foreground hover:bg-muted",
      )}
      onClick={() => onSelect(userRole)}
      type="button"
    >
      <span aria-hidden="true" className="text-3xl">
        {meta.icon}
      </span>
      <div>
        <p className="font-semibold">{meta.label}</p>
        <p className="text-sm text-muted-foreground">{meta.description}</p>
      </div>
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full border-2",
          selected
            ? userRole === "teacher"
              ? "border-primary bg-primary text-white"
              : "border-student-primary bg-student-primary text-white"
            : "border-muted-foreground",
        )}
      >
        {selected && (
          <svg
            aria-hidden="true"
            className="size-3"
            fill="none"
            focusable="false"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M5 13l4 4L19 7"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={3}
            />
          </svg>
        )}
      </span>
    </button>
  );
}
