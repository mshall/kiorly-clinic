import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Mic, Square } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { AiFeatureLabel } from "@/components/ai-feature-label";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiGet, apiPost } from "@/lib/http";
import { planScribeApply, SOAP_KEYS, type SoapKey, type SoapText } from "./scribe-apply";
import { ScribeChunkUploader, type UploaderSnapshot } from "./scribe-chunk-uploader";

type DraftNote = SoapText & {
  localeNote?: string;
  audioIncomplete?: boolean;
  missingChunks?: number[];
};

type ScribeSession = {
  id: string;
  status: string;
  transcript?: string | null;
  sttProvider?: string | null;
  draftNote?: DraftNote | null;
  draftLatencyMs?: number | null;
  audioChunkCount?: number;
  hasPersistedAudio?: boolean;
  pilotBenchmarkOk?: boolean;
};

type Props = {
  encounterId: string;
  disabled?: boolean;
  /** What the clinician currently has in the SOAP fields (used to merge instead of overwrite). */
  current?: SoapText;
  onApplySoap: (partial: SoapText, meta?: { aiFields: SoapKey[] }) => void;
};

/** MediaRecorder timeslice: one chunk per 4 s, so a missing chunk is about 4 s of audio. */
const TIMESLICE_MS = 4_000;
const SOAP_LABEL_KEY: Record<SoapKey, string> = {
  subjective: "encounters.subjective",
  objective: "encounters.objective",
  assessment: "encounters.assessment",
  plan: "encounters.planField",
};

type AudioWarning = { failed: number; total: number; noAudio: boolean };

function errMsg(e: unknown): string {
  if (e instanceof ApiError && e.body && typeof e.body === "object" && "message" in e.body) {
    return String((e.body as { message?: string }).message);
  }
  return e instanceof Error ? e.message : String(e);
}

function fmtElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function EncounterScribePanel({ encounterId, disabled, current, onApplySoap }: Props) {
  const { t } = useTranslation();
  const [consent, setConsent] = useState(false);
  const [retainAudio, setRetainAudio] = useState(false);
  const [session, setSession] = useState<ScribeSession | null>(null);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [upload, setUpload] = useState<UploaderSnapshot>({ total: 0, sent: 0, failedSeqs: [], pending: 0 });
  const [warning, setWarning] = useState<AudioWarning | null>(null);
  const [edits, setEdits] = useState<SoapText>({});
  const [reviewed, setReviewed] = useState<Partial<Record<SoapKey, boolean>>>({});
  const [confirmConflicts, setConfirmConflicts] = useState<SoapKey[] | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const uploaderRef = useRef<ScribeChunkUploader | null>(null);
  const startedAtRef = useRef(0);

  const releaseMic = useCallback(() => {
    const rec = mediaRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
    rec?.stream.getTracks().forEach((tr) => tr.stop());
  }, []);

  // Never leave the microphone open when the panel unmounts.
  useEffect(() => releaseMic, [releaseMic]);

  // The clock shows the clinician that recording is alive.
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setElapsedMs(Date.now() - startedAtRef.current), 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  // Leaving the page while recording or with audio still uploading would silently lose audio.
  const atRisk = recording || upload.pending > 0;
  useEffect(() => {
    if (!atRisk) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [atRisk]);

  const startMut = useMutation({
    mutationFn: async () => {
      const s = await apiPost<ScribeSession>(`/api/v1/clinic-ai/encounters/${encounterId}/scribe/start`, {
        patientConsent: consent,
        retainAudioAfterSignOff: retainAudio,
      });
      setSession(s);
      setWarning(null);
      setEdits({});
      setReviewed({});
      const uploader = new ScribeChunkUploader({
        send: ({ seq, mimeType, payloadB64 }) =>
          apiPost(`/api/v1/clinic-ai/scribe/${s.id}/audio`, { seq, mimeType, payloadB64 }),
      });
      uploader.subscribe(setUpload);
      uploaderRef.current = uploader;
      setUpload(uploader.snapshot());
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : undefined,
      });
      mediaRef.current = rec;
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      // Queue synchronously: the sequence number follows recording order and failures are tracked, not swallowed.
      rec.ondataavailable = (ev) => {
        if (ev.data.size) uploader.enqueue(ev.data);
      };
      rec.start(TIMESLICE_MS);
      setRecording(true);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const draftMut = useMutation({
    mutationFn: async (acknowledgeIncomplete: boolean) => {
      const uploader = uploaderRef.current;
      if (!session || !uploader) return null;
      const snap = await uploader.flush();
      if (snap.failedSeqs.length > 0 && !acknowledgeIncomplete) {
        setWarning({ failed: snap.failedSeqs.length, total: snap.total, noAudio: false });
        return null;
      }
      const audioSeconds = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      try {
        const stopped = await apiPost<ScribeSession>(`/api/v1/clinic-ai/scribe/${session.id}/stop`, {
          audioSeconds,
          expectedChunks: snap.total,
          acknowledgeIncomplete,
        });
        setWarning(null);
        setSession(stopped);
        setEdits({});
        setReviewed({});
        return stopped;
      } catch (e) {
        if (e instanceof ApiError && e.status === 409 && (e.body as { code?: string } | undefined)?.code === "SCRIBE_AUDIO_INCOMPLETE") {
          const b = e.body as { reason?: string; missingChunks?: number[] };
          setWarning({
            failed: Math.max(snap.failedSeqs.length, b.missingChunks?.length ?? 0),
            total: snap.total,
            noAudio: b.reason === "NO_AUDIO",
          });
          return null;
        }
        throw e;
      }
    },
    onSuccess: (s) => {
      if (!s) return;
      toast.success(
        t("encounters.scribe.draftReady", "Draft ready in {{ms}} ms — review each field", { ms: s.draftLatencyMs ?? "?" }),
      );
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const stopMut = useMutation({
    mutationFn: async () => {
      const rec = mediaRef.current;
      if (rec && rec.state !== "inactive") {
        // The last chunk is emitted AFTER stop(): wait for the recorder's own stop event before counting chunks.
        await new Promise<void>((resolve) => {
          rec.addEventListener("stop", () => resolve(), { once: true });
          rec.stop();
        });
      }
      rec?.stream.getTracks().forEach((tr) => tr.stop());
      setRecording(false);
      await draftMut.mutateAsync(false);
    },
  });

  const retryMut = useMutation({
    mutationFn: async () => {
      await uploaderRef.current?.retryFailed();
      await draftMut.mutateAsync(false);
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const draft = session?.draftNote ?? null;
  const drafted = Boolean(draft) && (session?.status === "READY" || session?.status === "APPROVED");
  const fieldText = (k: SoapKey) => edits[k] ?? draft?.[k] ?? "";

  const applyMut = useMutation({
    mutationFn: async (selected: SoapKey[]) => {
      if (!session) return null;
      const draftText: SoapText = {};
      for (const k of selected) draftText[k] = fieldText(k);
      const { merged } = planScribeApply(current ?? {}, draftText, selected);
      const keys = Object.keys(merged) as SoapKey[];
      if (keys.length === 0) return null;
      onApplySoap(merged, { aiFields: keys });
      const res = await apiPost<{ audioPurged: boolean }>(`/api/v1/clinic-ai/scribe/${session.id}/approve`, merged);
      setSession(await apiGet<ScribeSession>(`/api/v1/clinic-ai/scribe/${session.id}`));
      return res;
    },
    onSuccess: (res) => {
      setConfirmConflicts(null);
      if (!res) return;
      toast.success(
        res.audioPurged
          ? t("encounters.scribe.approvedPurged", "Applied to chart; audio deleted")
          : t("encounters.scribe.approvedKept", "Applied to chart; audio retained per clinic setting"),
      );
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const selected = SOAP_KEYS.filter((k) => reviewed[k] && fieldText(k).trim());
  const requestApply = () => {
    const { conflicts } = planScribeApply(
      current ?? {},
      Object.fromEntries(selected.map((k) => [k, fieldText(k)])) as SoapText,
      selected,
    );
    if (conflicts.length > 0) setConfirmConflicts(conflicts);
    else applyMut.mutate(selected);
  };

  if (disabled) return null;

  const busy = stopMut.isPending || draftMut.isPending || retryMut.isPending;
  const incomplete = draft?.audioIncomplete === true;

  return (
    <Card className="border-kx-ocean-600/20 bg-linear-to-br from-kx-ocean-600/5 via-background to-emerald-500/5">
      <CardHeader className="pb-2">
        <AiFeatureLabel featureId="chart_scribe" showDisclosure />
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-2">
          <input id="scribe-consent" type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <Label htmlFor="scribe-consent" className="text-sm font-normal leading-snug">
            {t("encounters.scribe.consent", "Patient consents to ambient AI recording for this visit (Egyptian Arabic / English).")}
          </Label>
        </div>
        <div className="flex items-start gap-2">
          <input id="scribe-retain" type="checkbox" className="mt-1 h-4 w-4" checked={retainAudio} onChange={(e) => setRetainAudio(e.target.checked)} />
          <Label htmlFor="scribe-retain" className="text-sm font-normal leading-snug">
            {t("encounters.scribe.retainAudio", "Keep audio after sign-off (clinic opt-in; default deletes).")}
          </Label>
        </div>
        <div className="flex flex-wrap gap-2">
          {!recording ? (
            <Button type="button" size="sm" disabled={!consent || startMut.isPending || busy} onClick={() => startMut.mutate()} data-testid="scribe-record">
              <Mic className="me-1 h-4 w-4" aria-hidden />
              {t("encounters.scribe.record", "Record")}
            </Button>
          ) : (
            <Button type="button" size="sm" variant="destructive" disabled={busy} onClick={() => stopMut.mutate()}>
              <Square className="me-1 h-4 w-4" aria-hidden />
              {t("encounters.scribe.stop", "Stop & draft")}
            </Button>
          )}
        </div>

        {recording || upload.total > 0 ? (
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground" data-testid="scribe-status">
            {recording ? `${t("encounters.scribe.recording", "Recording")} ${fmtElapsed(elapsedMs)} · ` : ""}
            {t("encounters.scribe.uploadProgress", "{{sent}} of {{total}} audio segments uploaded", { sent: upload.sent, total: upload.total })}
            {recording ? ` · ${t("encounters.scribe.transcriptWaiting", "The transcript appears after you stop.")}` : ""}
          </p>
        ) : null}

        {recording && upload.failedSeqs.length > 0 ? (
          <p role="alert" className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {t("encounters.scribe.uploadFailedLive", "Some audio segments could not be uploaded. Keep this page open; you can retry after you stop.")}
          </p>
        ) : null}

        {warning ? (
          <div role="alert" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="scribe-incomplete">
            <p className="flex items-start gap-2 font-medium text-destructive">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {t("encounters.scribe.incompleteTitle", "Part of the recording is missing")}
            </p>
            <p>
              {warning.noAudio
                ? t("encounters.scribe.noAudioBody", "No audio reached the server, so no draft was made.")
                : t(
                    "encounters.scribe.incompleteBody",
                    "{{count}} of {{total}} audio segments (about {{seconds}} s) did not upload. A draft made now would be missing part of the conversation.",
                    { count: warning.failed, total: warning.total, seconds: warning.failed * (TIMESLICE_MS / 1000) },
                  )}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => retryMut.mutate()}>
                {t("encounters.scribe.retryUpload", "Retry upload")}
              </Button>
              {!warning.noAudio ? (
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => draftMut.mutate(true)}>
                  {t("encounters.scribe.draftAnyway", "Draft from incomplete audio")}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {drafted && session?.transcript ? (
          <div className="space-y-1">
            {session.sttProvider?.startsWith("dev_stub") ? (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                {t("encounters.scribe.transcriptSimulated", "Simulated transcript: not produced from your recording.")}
              </p>
            ) : null}
            <Textarea readOnly rows={4} value={session.transcript} className="text-sm" aria-label={t("encounters.scribe.transcript", "Transcript")} />
          </div>
        ) : null}

        {drafted && incomplete ? (
          <p role="alert" className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-2 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            {t("encounters.scribe.draftIncompleteBanner", "This draft was built from incomplete audio. Check it against the visit before applying anything.")}
          </p>
        ) : null}

        {drafted ? (
          <div className="space-y-2">
            <div className="grid gap-2 text-sm sm:grid-cols-2">
              {SOAP_KEYS.map((k) => (
                <div key={k} className="space-y-1 rounded-md border bg-background/80 p-2">
                  <Label htmlFor={`scribe-draft-${k}`} className="text-xs font-medium uppercase text-muted-foreground">
                    {t(SOAP_LABEL_KEY[k])} · {t("aiFeatures.badge", "AI")}
                  </Label>
                  <Textarea
                    id={`scribe-draft-${k}`}
                    rows={3}
                    className="text-sm"
                    value={fieldText(k)}
                    onChange={(e) => {
                      setEdits((p) => ({ ...p, [k]: e.target.value }));
                      setReviewed((p) => ({ ...p, [k]: false }));
                    }}
                  />
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      checked={Boolean(reviewed[k])}
                      disabled={!fieldText(k).trim()}
                      onChange={(e) => setReviewed((p) => ({ ...p, [k]: e.target.checked }))}
                    />
                    {t("encounters.scribe.reviewField", "I reviewed this field; apply it")}
                  </label>
                </div>
              ))}
            </div>
            {confirmConflicts ? (
              <div role="alertdialog" aria-label={t("encounters.scribe.conflictTitle", "Some fields already contain text")} className="space-y-2 rounded-md border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
                <p className="font-medium">{t("encounters.scribe.conflictTitle", "Some fields already contain text")}</p>
                <p>
                  {t("encounters.scribe.conflictBody", "The AI text will be added below what you wrote; nothing is overwritten.")}{" "}
                  ({confirmConflicts.map((k) => t(SOAP_LABEL_KEY[k])).join(", ")})
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" disabled={applyMut.isPending} onClick={() => applyMut.mutate(selected)}>
                    {t("encounters.scribe.conflictConfirm", "Add below my text")}
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setConfirmConflicts(null)}>
                    {t("encounters.scribe.cancel", "Cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button type="button" size="sm" variant="secondary" disabled={applyMut.isPending || selected.length === 0} onClick={requestApply}>
                {t("encounters.scribe.apply", "Review & apply to chart")}
              </Button>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
