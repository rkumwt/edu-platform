"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  type FieldValues,
  type Path,
  type Resolver,
  useForm,
  type UseFormProps,
} from "react-hook-form";
import type { z } from "zod";
import { ApiRequestError } from "@/lib/api/errors";
import { useErrorMessage } from "@/lib/use-error-message";

/**
 * react-hook-form + the shared Zod schema (same rules as the API), plus
 * mapping of API errors: field errors land on their inputs, anything else
 * becomes a translated form-level message.
 */
export function useApiForm<S extends z.ZodType<FieldValues, FieldValues>>(
  schema: S,
  options: Omit<UseFormProps<z.input<S>, unknown, z.output<S>>, "resolver"> = {},
) {
  const form = useForm<z.input<S>, unknown, z.output<S>>({
    ...options,
    // zodResolver's generics can't follow a generic schema; the cast is safe
    // because the resolver is built from exactly this schema.
    resolver: zodResolver(schema as never) as unknown as Resolver<z.input<S>, unknown, z.output<S>>,
    mode: "onTouched",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const toMessage = useErrorMessage();
  const tv = useTranslations("Validation");

  /**
   * Translated message for a field with an error. Zod's own messages are
   * English and technical, so each field has one friendly message per
   * language (Validation.<field>); unknown fields fall back to Zod's text.
   */
  const fieldError = (name: string): string | undefined => {
    const err = (form.formState.errors as Record<string, { message?: string } | undefined>)[name];
    if (!err) return undefined;
    return tv.has(name as never) ? tv(name as never) : err.message;
  };

  const handleApiError = (err: unknown) => {
    if (err instanceof ApiRequestError && err.code === "VALIDATION_ERROR") {
      for (const [path, message] of Object.entries(err.fieldErrors())) {
        form.setError(path as Path<z.input<S>>, { message });
      }
    }
    setFormError(toMessage(err));
  };

  return { form, formError, setFormError, handleApiError, fieldError };
}
