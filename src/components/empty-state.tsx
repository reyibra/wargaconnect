import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 rounded-2xl border border-dashed bg-muted/30">
      <div className="size-14 rounded-2xl bg-accent text-primary flex items-center justify-center mb-4">
        <Icon className="size-6" />
      </div>
      <h3 className="font-semibold tracking-tight">{title}</h3>
      {description && <p className="text-sm text-muted-foreground mt-1 max-w-sm">{description}</p>}
      {action && (
        <Button className="mt-5 rounded-full" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
