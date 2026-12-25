import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { captureErrorText, captureLocaleFromLanguage } from "@/lib/document-capture/capture-locale";
import { pickDocumentFiles } from "@/lib/document-capture/import-picker";
import { runSlotPick, type ClinicDocumentSlot } from "@/lib/document-capture/slot-pick";

export type PickDocumentsOptions = {
  multiple?: boolean;
  /** Per-file size limit in bytes. When exceeded `onTooLarge` runs (default: a translated toast) and nothing is returned. */
  maxBytes?: number;
  onTooLarge?: (message: string) => void;
};

/**
 * Screen hook over the SDK import path. `pickDocuments(slot)` must be called straight from a click handler (the chooser opens inside the gesture).
 * Returns the picked files, or null on cancel, failure (toast with the SDK error text) or an over-size file.
 */
export function useDocumentPicker() {
  const { t, i18n } = useTranslation();
  return useCallback(
    async (slot: ClinicDocumentSlot, opts: PickDocumentsOptions = {}): Promise<File[] | null> => {
      const locale = captureLocaleFromLanguage(i18n.language);
      const out = await runSlotPick({ slot, multiple: opts.multiple ?? false, locale, maxBytes: opts.maxBytes, pick: pickDocumentFiles, errorText: captureErrorText });
      if (out.status === "files") return out.files;
      if (out.status === "error") toast.error(out.message);
      if (out.status === "tooLarge") {
        const message = t("documentPicker.tooLarge", "File is too large (max {{mb}} MB).", { mb: Math.round((opts.maxBytes ?? 0) / (1024 * 1024)) });
        if (opts.onTooLarge) opts.onTooLarge(message);
        else toast.error(message);
      }
      return null;
    },
    [i18n.language, t],
  );
}
