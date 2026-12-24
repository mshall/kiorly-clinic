import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { memoryStorage } from "multer";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { reject } from "./capture-inspect";
import { DEFAULT_CAPTURE_LIMITS, modeCatalogue } from "./capture-modes";
import { CaptureChunkFieldsDto, CaptureCompleteBodyDto, CaptureSingleUploadFieldsDto } from "./document-capture.dto";
import { DocumentCaptureService } from "./document-capture.service";

const FILE_BODY = { schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } };
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

/**
 * DC-07: backend contract for Document Capture SDK uploads (SDK contract `UploadTarget`: status, putChunk, complete). Additive: no existing upload route changes.
 * Tenant comes from the token only; nothing here accepts an organisation id. Bytes are stored through the existing upload storage (scan, tenant-first keys).
 */
@ApiTags("document-capture")
@ApiBearerAuth("bearer")
@Controller("document-capture")
@UseGuards(JwtAuthGuard)
export class DocumentCaptureController {
  constructor(private readonly svc: DocumentCaptureService) {}

  @Get("modes")
  @ApiOperation({ summary: "DC-07: capture modes the API accepts, the routes of the original-fidelity modes, MIME allowlist and limits" })
  modes() { return modeCatalogue(); }

  @Post("uploads")
  @ApiOperation({ summary: "DC-07: one-request upload (one part, one chunk) for web and small files; idempotent by idempotencyKey" })
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_BODY)
  @UseInterceptors(FileInterceptor("file", { storage: memoryStorage(), limits: { fileSize: DEFAULT_CAPTURE_LIMITS.maxChunkBytes } }))
  upload(@CurrentUser() u: JwtUser, @Body() b: CaptureSingleUploadFieldsDto, @UploadedFile() file?: Express.Multer.File) {
    let metadata: unknown;
    if (b.metadata !== undefined) { try { metadata = JSON.parse(b.metadata); } catch { throw reject(422, "SIDECAR_INVALID", "The processing metadata is not valid JSON"); } }
    return this.svc.uploadWhole(requireTenantId(u), u, { mode: b.mode, idempotencyKey: b.idempotencyKey, sha256: b.sha256, patientId: b.patientId, metadata }, file);
  }

  @Get("uploads/by-key/:key/parts/:partIndex/status")
  @ApiOperation({ summary: "DC-07: chunk indexes already held for this idempotency key and part (resume)" })
  status(@CurrentUser() u: JwtUser, @Param("key") key: string, @Param("partIndex", ParseIntPipe) partIndex: number) {
    return this.svc.status(requireTenantId(u), u, key, partIndex);
  }

  @Put("uploads/by-key/:key/parts/:partIndex/chunks/:chunkIndex")
  @ApiOperation({ summary: "DC-07: put one chunk (idempotent; the same chunk twice is acknowledged, different bytes for the same index is 409)" })
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_BODY)
  @UseInterceptors(FileInterceptor("file", { storage: memoryStorage(), limits: { fileSize: DEFAULT_CAPTURE_LIMITS.maxChunkBytes } }))
  putChunk(@CurrentUser() u: JwtUser, @Param("key") key: string, @Param("partIndex", ParseIntPipe) partIndex: number, @Param("chunkIndex", ParseIntPipe) chunkIndex: number, @Body() b: CaptureChunkFieldsDto, @UploadedFile() file?: Express.Multer.File) {
    return this.svc.putChunk(requireTenantId(u), u, key, partIndex, chunkIndex, b, file);
  }

  @Post("uploads/by-key/:key/complete")
  @HttpCode(200)
  @ApiOperation({ summary: "DC-07: assemble, verify checksums, inspect, scan and store every part; repeating it returns the stored result (replayed: true)" })
  complete(@CurrentUser() u: JwtUser, @Param("key") key: string, @Body() b: CaptureCompleteBodyDto) {
    return this.svc.complete(requireTenantId(u), u, key, { mode: b.mode, patientId: b.patientId, parts: b.parts as never, metadata: b.metadata });
  }

  @Get("uploads")
  @ApiOperation({ summary: "DC-07: finished captures you may see (own, or all for managers; patient-bound for care staff)" })
  list(@CurrentUser() u: JwtUser, @Query("patientId") patientId?: string, @Query("mode") mode?: string) {
    return this.svc.list(requireTenantId(u), u, { patientId, mode });
  }

  @Get("uploads/:id")
  @ApiOperation({ summary: "DC-07: upload metadata (no content)" })
  get(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.svc.get(requireTenantId(u), u, id); }

  @Get("uploads/:id/parts/:partIndex/content")
  @ApiOperation({ summary: "DC-07: stream one stored part (audited; refused after consent revocation)" })
  async content(@CurrentUser() u: JwtUser, @Param("id") id: string, @Param("partIndex", ParseIntPipe) partIndex: number, @Res({ passthrough: true }) res: Response) {
    const c = await this.svc.content(requireTenantId(u), u, id, partIndex);
    res.setHeader("Content-Type", c.contentType);
    res.setHeader("Content-Length", String(c.sizeBytes));
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Disposition", `attachment; filename="capture-${partIndex + 1}.${EXT[c.contentType] ?? "bin"}"`); // generated name, never the user's
    return new StreamableFile(c.stream);
  }

  @Post("uploads/:id/access/revoke")
  @HttpCode(200)
  @ApiOperation({ summary: "DC-07: revoke access to a patient-bound capture (one way; delete stays possible)" })
  revoke(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.svc.revokeAccess(requireTenantId(u), u, id); }

  @Delete("uploads/:id")
  @ApiOperation({ summary: "DC-07: secure delete (objects first, then a tombstone without hash, size or metadata)" })
  remove(@CurrentUser() u: JwtUser, @Param("id") id: string) { return this.svc.remove(requireTenantId(u), u, id); }
}
