import type { CaptureOutcome as SdkCaptureOutcome, TempFileRef } from "@kiorly/document-capture";

export type CaptureOutcome = SdkCaptureOutcome;
/** The part of the SDK temp store Clinic needs. */
export interface TempFileStoreLike { read(ref: TempFileRef, offset: number, length: number): Promise<Uint8Array> }
