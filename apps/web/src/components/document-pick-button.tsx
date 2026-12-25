import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { ClinicDocumentSlot } from "@/lib/document-capture/slot-pick";
import { useDocumentPicker, type PickDocumentsOptions } from "./use-document-picker";

type Props = {
  slot: ClinicDocumentSlot;
  onFiles: (files: File[]) => void;
  /** Visible text; defaults to "Choose file(s)". */
  label?: string;
  /** Decorative icon before the label. */
  icon?: ReactNode;
  /** Name of what is being uploaded; the accessible name is "<visible label>: <doc>" so it always contains the visible text. */
  docName?: string;
  multiple?: boolean;
  disabled?: boolean;
  variant?: "outline" | "default" | "secondary" | "ghost" | "link";
  size?: "default" | "sm";
  className?: string;
  testId?: string;
} & Pick<PickDocumentsOptions, "maxBytes" | "onTooLarge">;

/** One labelled button that opens the SDK chooser for a slot (replaces a native file input; keyboard and screen-reader operable). */
export function DocumentPickButton({ slot, onFiles, label, icon, docName, multiple, disabled, variant = "outline", size = "sm", className, testId, maxBytes, onTooLarge }: Props) {
  const { t } = useTranslation();
  const pickDocuments = useDocumentPicker();
  const text = label ?? (multiple ? t("documentPicker.chooseFiles", "Choose files") : t("documentPicker.chooseFile", "Choose file"));
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      disabled={disabled}
      data-testid={testId}
      aria-label={docName ? t("documentPicker.chooseFor", "{{label}}: {{doc}}", { label: text, doc: docName }) : undefined}
      onClick={() => {
        void pickDocuments(slot, { multiple, maxBytes, onTooLarge }).then((files) => {
          if (files && files.length > 0) onFiles(files);
        });
      }}
    >
      {icon}
      {text}
    </Button>
  );
}
