import * as React from "react";
import { format, parseISO } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { formatDDMMYYYY } from "@/lib/format";

interface DatePickerDDMMYYYYProps {
  value?: string; // YYYY-MM-DD
  onChange: (value: string) => void;
  disablePast?: boolean;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export function DatePickerDDMMYYYY({
  value,
  onChange,
  disablePast = false,
  placeholder = "dd/mm/yyyy",
  className,
  disabled = false,
}: DatePickerDDMMYYYYProps) {
  const [open, setOpen] = React.useState(false);

  // Parse YYYY-MM-DD string into Date object for Calendar
  const selectedDate = React.useMemo(() => {
    if (!value) return undefined;
    try {
      const parts = value.split("T")[0].split("-");
      if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        return new Date(year, month, day);
      }
      const d = parseISO(value);
      return isNaN(d.getTime()) ? undefined : d;
    } catch {
      return undefined;
    }
  }, [value]);

  const handleSelect = (date: Date | undefined) => {
    if (!date) {
      onChange("");
      setOpen(false);
      return;
    }
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const yyyymmdd = `${year}-${month}-${day}`;
    onChange(yyyymmdd);
    setOpen(false);
  };

  const todayStart = React.useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }, []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full justify-between text-left font-normal rounded-xl border bg-background px-3.5 py-2 text-sm shadow-xs hover:bg-muted/20 focus:outline-none focus:ring-2 focus:ring-primary/20",
            !value && "text-muted-foreground",
            className,
          )}
        >
          <span>{value ? formatDDMMYYYY(value) : placeholder}</span>
          <CalendarIcon className="size-4 opacity-50 ml-2 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 rounded-2xl shadow-xl border bg-popover" align="start">
        <Calendar
          mode="single"
          selected={selectedDate}
          onSelect={handleSelect}
          disabled={disablePast ? { before: todayStart } : undefined}
          captionLayout="dropdown"
          startMonth={new Date(1920, 0)}
          endMonth={new Date(new Date().getFullYear() + 5, 11)}
          initialFocus
        />
      </PopoverContent>
    </Popover>
  );
}
