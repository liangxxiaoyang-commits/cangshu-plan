import type { ReactNode } from "react";

export function PlaceholderPage({
  eyebrow,
  title,
  description,
  nextStep,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  nextStep: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">{eyebrow}</p>
        <h1 className="text-3xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      </div>

      <div className="rounded-2xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
        {nextStep}
      </div>

      {children}
    </div>
  );
}
