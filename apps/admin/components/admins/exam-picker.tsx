"use client";

import { Checkbox } from "@repo/ui/components/checkbox";
import { Label } from "@repo/ui/components/label";
import { useExams } from "@/hooks/use-lookups";

/** Empty selection = access to all exams. */
export function ExamPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { data: exams = [] } = useExams();
  return (
    <div className="grid gap-2">
      {exams.map((e) => (
        <Label key={e.id} className="flex items-center gap-2 font-normal">
          <Checkbox
            checked={value.includes(e.id)}
            onCheckedChange={(on) =>
              onChange(on ? [...value, e.id] : value.filter((id) => id !== e.id))
            }
          />
          {e.name}
        </Label>
      ))}
      <p className="text-xs text-muted-foreground">Leave all unchecked for access to every exam.</p>
    </div>
  );
}
