import { Input } from "@repo/ui/components/input";

/** 6-digit code field tuned for authenticator apps and password managers. */
export function OtpInput({
  value,
  onChange,
  id = "code",
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
}) {
  return (
    <Input
      id={id}
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="\d{6}"
      maxLength={6}
      autoFocus
      className="text-center font-mono text-lg tracking-[0.5em]"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
    />
  );
}
