import { Alert, AlertDescription } from "@repo/ui/components/alert";
import { AlertCircle, CheckCircle2 } from "lucide-react";

export function FormAlert({
  message,
  tone = "error",
}: {
  message?: string | null;
  tone?: "error" | "success";
}) {
  if (!message) return null;
  return (
    <Alert
      variant={tone === "error" ? "destructive" : "default"}
      role={tone === "error" ? "alert" : "status"}
    >
      {tone === "error" ? <AlertCircle /> : <CheckCircle2 />}
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
