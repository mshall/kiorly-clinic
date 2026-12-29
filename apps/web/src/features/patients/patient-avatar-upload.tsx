import { useRef } from "react";
import { Camera } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type PatientAvatarUploadProps = {
  name: string;
  avatarDataUrl: string | null;
  onAvatarChange: (file: File | null) => void | Promise<void>;
};

/**
 * Patient photo + upload control (Q-662 / Q-578 F1).
 * The visible control is a real, focusable <button> with the localized accessible name; the file input is visually
 * hidden (sr-only, not display:none) and driven by the button, so keyboard and screen-reader users can upload a photo.
 * The corner is positioned with logical `-end-1` so the layout mirrors in RTL (the photo itself is never flipped).
 */
export function PatientAvatarUpload({ name, avatarDataUrl, onAvatarChange }: PatientAvatarUploadProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const label = t("patients.uploadPhoto", "Upload photo");
  return (
    <div className="relative">
      {avatarDataUrl ? (
        <img src={avatarDataUrl} alt={name} className="h-16 w-16 rounded-full border object-cover md:h-20 md:w-20" />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-full border border-primary/20 bg-accent text-xl font-semibold text-accent-foreground md:h-20 md:w-20">
          {name.slice(0, 1).toUpperCase()}
        </div>
      )}
      <Button
        type="button"
        size="icon"
        variant="outline"
        aria-label={label}
        title={label}
        className="absolute -bottom-1 -end-1 h-8 w-8 rounded-full bg-background p-1 shadow-xs"
        onClick={() => inputRef.current?.click()}
      >
        <Camera className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onAvatarChange(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}
