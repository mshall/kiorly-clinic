import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { KIOSK_WARN_MS } from "./kiosk-logic";

/**
 * Kiosk idle warning (Q-664 / Q-578 F3). Shown in the last seconds before the session is wiped:
 *  - announced once as role="alert" (the visible countdown is aria-hidden, so screen readers are not told every second);
 *  - an explicit "I need more time" button extends the session (the visitor's activity also resets the idle clock);
 *  - large target for touch.
 */
export function KioskIdleWarning({ seconds, onExtend }: { seconds: number; onExtend: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role="alert"
      data-testid="kiosk-idle-warning"
      className="fixed inset-x-0 bottom-0 border-t-2 border-foreground bg-background p-4 text-center text-xl font-semibold"
    >
      <p>{t("ks.idle", { seconds: KIOSK_WARN_MS / 1000 })}</p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
        <span aria-hidden="true" data-testid="kiosk-idle-countdown" className="ltr-nums text-base font-medium text-muted-foreground">
          {t("ks.secondsLeft", { seconds })}
        </span>
        <Button
          type="button"
          className="h-auto min-h-[3.5rem] whitespace-normal border-2 border-foreground px-6 py-3 text-lg font-semibold"
          onClick={onExtend}
          data-testid="kiosk-more-time"
        >
          {t("ks.moreTime")}
        </Button>
      </div>
    </div>
  );
}
