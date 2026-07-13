import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";

/** Stat cards row skeleton (top of dashboards) */
export function StatCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="p-5 rounded-2xl">
          <div className="flex items-start justify-between">
            <div className="space-y-2 flex-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-28 mt-2" />
            </div>
            <Skeleton className="size-10 rounded-xl" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Table rows skeleton */
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 py-3">
          {Array.from({ length: cols }).map((_, c) => (
            <Skeleton
              key={c}
              className={`h-4 ${c === 0 ? "w-32" : c === cols - 1 ? "w-20 ml-auto" : "w-24"}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Card list skeleton (for pengumuman, keluhan, tagihan, etc.) */
export function CardListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <Card key={i} className="p-5 rounded-2xl">
          <div className="flex items-start gap-3">
            <Skeleton className="size-10 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-5/6" />
            </div>
            <Skeleton className="h-6 w-16 rounded-md" />
          </div>
        </Card>
      ))}
    </div>
  );
}

/** Chart area skeleton */
export function ChartSkeleton({ height = "h-64" }: { height?: string }) {
  return (
    <Card className="p-6 rounded-2xl">
      <Skeleton className="h-4 w-40 mb-4" />
      <div className={height}>
        <Skeleton className="h-full w-full rounded-xl" />
      </div>
    </Card>
  );
}

/** Full page loading skeleton for dashboard-style pages */
export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <StatCardsSkeleton />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <ChartSkeleton height="h-64" />
        <Card className="p-6 rounded-2xl">
          <Skeleton className="h-4 w-32 mb-4" />
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <Skeleton className="size-8 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-3/4" />
                  <Skeleton className="h-2.5 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
