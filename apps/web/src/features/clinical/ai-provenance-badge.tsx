import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";

/** W239: marks a chart field that contains AI scribe text the clinician applied (stays after edits). */
export function AiProvenanceBadge({ audioIncomplete = false }: { audioIncomplete?: boolean }) {
  const { t } = useTranslation();
  const label = audioIncomplete
    ? t("encounters.scribe.aiDraftedIncomplete", "AI-drafted from incomplete audio, reviewed by you")
    : t("encounters.scribe.aiDrafted", "AI-drafted, reviewed by you");
  return (
    <Badge variant="secondary" className="gap-1 text-xs font-normal" data-testid="ai-provenance-badge">
      <Sparkles className="size-3" aria-hidden />
      {label}
    </Badge>
  );
}
