"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { EmptyStateAction } from "@/types";

type EmptyStateProps = {
  action?: EmptyStateAction;
  description: string;
  heading: string;
  icon?: React.ReactNode;
};

export function EmptyState({
  action,
  description,
  heading,
  icon,
}: EmptyStateProps) {
  return (
    <Card className="mx-auto max-w-2xl rounded-3xl border-dashed bg-card/90 py-0 shadow-sm">
      <CardHeader className="items-center gap-4 px-8 pt-8 text-center">
        <div
          className="flex size-20 items-center justify-center rounded-3xl bg-student-surface text-3xl text-student-primary"
          aria-hidden="true"
        >
          {icon ?? "✦"}
        </div>
        <div className="space-y-2">
          <CardTitle className="type-h3">{heading}</CardTitle>
          <CardDescription className="mx-auto max-w-xl text-base leading-7 text-muted-foreground">
            {description}
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex justify-center px-8 pb-8">
        {action ? (
          <Button asChild className="min-w-44">
            <Link href={action.href ?? "#"}>{action.label}</Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
