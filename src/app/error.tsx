"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Common");
  // The id Next.js writes next to the error in the server log.
  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">{t("somethingWentWrong")}</h1>
      <Button onClick={() => retry()}>{t("tryAgain")}</Button>
      {digest && <p className="text-muted-foreground text-xs">{t("errorReference", { digest })}</p>}
    </main>
  );
}
