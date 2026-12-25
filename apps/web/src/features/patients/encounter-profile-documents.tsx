import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileUp, FlaskConical, Pill, ScanLine } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { UploadProgressBar } from "@/components/upload-progress-bar";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/api-error-message";
import type { EncounterDocumentDto } from "@/lib/api-types";
import { captureErrorText, captureLocaleFromLanguage } from "@/lib/document-capture/capture-locale";
import { importModeForDocumentCategory } from "@/lib/document-capture/import-files";
import { pickDocumentFiles } from "@/lib/document-capture/import-picker";
import { apiPostFormData } from "@/lib/http";
import { uploadFilesWithConcurrency } from "@/lib/upload-files-sequentially";

type DocKind = "LAB" | "RADIOLOGY" | "PRESCRIPTION";

/** Patient document category of each encounter slot; the SDK import mode comes from it (lab and prescription are paper, radiology is kept exactly as picked). */
const CATEGORY_BY_KIND: Record<DocKind, string> = { LAB: "LAB_RESULTS", RADIOLOGY: "RADIOLOGY", PRESCRIPTION: "PRESCRIPTION" };

type Props = {
  encounterId: string;
  status: string;
  canUpload: boolean;
};

export function EncounterProfileDocuments({ encounterId, status, canUpload }: Props) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const isFinalized = status === "FINALIZED";
  const isDraftLike = status === "DRAFT" || status === "AMENDED";

  const uploadMut = useMutation({
    mutationFn: async ({ files, kind }: { files: File[]; kind: DocKind }) => {
      setUploadPercent(0);
      await uploadFilesWithConcurrency(
        files,
        async (file) => {
          const fd = new FormData();
          fd.set("file", file);
          fd.set("kind", kind);
          return apiPostFormData<EncounterDocumentDto>(`/api/v1/encounters/${encounterId}/documents`, fd);
        },
        4,
        (done, total) => setUploadPercent(total > 0 ? Math.round((done / total) * 100) : 100),
      );
    },
    onSuccess: async (_d, vars) => {
      setUploadPercent(null);
      await qc.invalidateQueries({ queryKey: ["encounter", encounterId] });
      await qc.invalidateQueries({ queryKey: ["encounters"] });
      toast.success(
        t("patients.encounterDocsUploaded", "{{count}} document(s) uploaded.", { count: vars.files.length }),
      );
    },
    onError: (e: unknown) => {
      setUploadPercent(null);
      toast.error(apiErrorMessage(e));
    },
  });

  if (!canUpload || (!isDraftLike && !isFinalized)) return null;

  /** SDK import path (DC-10 slice 2). Called from the click handler so the chooser opens inside the user gesture. */
  const pickFiles = async (kind: DocKind) => {
    const locale = captureLocaleFromLanguage(i18n.language);
    const result = await pickDocumentFiles({ mode: importModeForDocumentCategory(CATEGORY_BY_KIND[kind]), multiple: true, locale, legacyAccept: "image/*,application/pdf" });
    if (result.ok) uploadMut.mutate({ files: result.files, kind });
    else if (!result.cancelled) toast.error(captureErrorText(locale, result.code));
  };

  return (
    <section className="space-y-2 rounded-lg border border-dashed border-primary/25 bg-primary/5 p-3">
      <p className="text-xs font-medium text-primary">
        {isFinalized
          ? t("patients.postEncounterDocsTitle", "Upload post-visit results")
          : t("patients.encounterDocsTitle", "Add encounter documents")}
      </p>
      <p className="text-xs text-muted-foreground">
        {isFinalized
          ? t("patients.postEncounterDocsHint", "Lab and imaging after the visit is finalized.")
          : t("patients.encounterDocsHint", "Lab, radiology, or prescription files for this encounter.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" disabled={uploadMut.isPending} onClick={() => void pickFiles("LAB")}>
          <FlaskConical className="me-1.5 h-3.5 w-3.5 text-kx-ocean-700" aria-hidden />
          {t("encounters.uploadLab", "Lab")}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={uploadMut.isPending} onClick={() => void pickFiles("RADIOLOGY")}>
          <ScanLine className="me-1.5 h-3.5 w-3.5 text-kx-indigo-700" aria-hidden />
          {t("encounters.uploadRadiology", "Radiology")}
        </Button>
        {isDraftLike ? (
          <Button type="button" size="sm" variant="secondary" disabled={uploadMut.isPending} onClick={() => void pickFiles("PRESCRIPTION")}>
            <Pill className="me-1.5 h-3.5 w-3.5 text-[hsl(var(--success))]" aria-hidden />
            {t("encounters.uploadPrescription", "Prescription")}
          </Button>
        ) : null}
        {uploadMut.isPending ? (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <FileUp className="h-3.5 w-3.5" aria-hidden />
            {t("common.saving", "Saving…")}
          </span>
        ) : null}
      </div>
      {uploadMut.isPending && uploadPercent != null ? (
        <UploadProgressBar percent={uploadPercent} label={t("encounters.uploadProgress", "Uploading documents…")} compact />
      ) : null}
    </section>
  );
}
