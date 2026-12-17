import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ParseIntPipe,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { EncounterDocumentKind } from "@prisma/client";
import { memoryStorage } from "multer";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { requireTenantId } from "../auth/require-tenant";
import { AddDiagnosisDto } from "./dto/add-diagnosis.dto";
import { AddEncounterMedicationDto } from "./dto/add-encounter-medication.dto";
import { CreateEncounterDto } from "./dto/create-encounter.dto";
import { DiagnosisDto, EncounterDetailDto, EncounterDocumentDto, EncounterMedicationDto } from "./dto/encounter-response.dto";
import { UpdateEncounterDto } from "./dto/update-encounter.dto";
import { NavTabAccessService } from "../user-nav-tabs/nav-tab-access.service";
import { ENCOUNTERS_MUTATE_ROLES, ENCOUNTERS_VIEW_ROLES } from "../user-nav-tabs/nav-tab-module-roles";
import { EncountersService } from "./encounters.service";
import { NoteHistoryService } from "./note-history.service";
import { RequiresScope, ScopeGuard } from "../scope-of-practice/scope-of-practice-public";
import { EncountersAmendBodyDto } from "./encounters.controller.dto";

const UPLOAD_LIMIT = 25 * 1024 * 1024;

@ApiTags("encounters")
@ApiBearerAuth("bearer")
@Controller("encounters")
@UseGuards(JwtAuthGuard, ScopeGuard)
export class EncountersController {
  constructor(
    private readonly encounters: EncountersService,
    private readonly navTabAccess: NavTabAccessService,
    private readonly noteHistory: NoteHistoryService,
  ) {}

  private async assertView(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertViewTab(
      user,
      "encounters",
      ENCOUNTERS_VIEW_ROLES,
      "You do not have permission to view encounters",
    );
  }

  private async assertMutate(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertMutateTab(
      user,
      "encounters",
      ENCOUNTERS_MUTATE_ROLES,
      "You do not have permission to change encounters",
    );
  }

  private async assertDelete(user: JwtUser): Promise<void> {
    await this.navTabAccess.assertDeleteTab(
      user,
      "encounters",
      ENCOUNTERS_MUTATE_ROLES,
      "Your access level for encounters does not include delete",
    );
  }

  @Get()
  @ApiOperation({ summary: "List encounters (optional patientId, paginated)" })
  @ApiOkResponse({ description: "{ items, total, page, pageSize, totalPages }" })
  async list(
    @CurrentUser() user: JwtUser,
    @Query("patientId") patientId?: string,
    @Query("patientSearch") patientSearch?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("pageSize") pageSize?: string,
    @Query("sortBy") sortBy?: string,
    @Query("sortOrder") sortOrder?: string
  ) {
    await this.assertView(user);
    return this.encounters.listForTenant(
      requireTenantId(user),
      patientId,
      patientSearch,
      from,
      to,
      page,
      pageSize,
      sortBy,
      sortOrder,
      user
    );
  }

  @Post()
  @ApiOperation({ summary: "Create draft encounter for a patient" })
  @ApiCreatedResponse({ type: EncounterDetailDto })
  async create(@CurrentUser() user: JwtUser, @Body() body: CreateEncounterDto) {
    await this.assertMutate(user);
    return this.encounters.create(requireTenantId(user), user, body);
  }

  /** Contracts 1.13.0 `CARE_PLAN_SUGGESTED`: the clinician suggests follow-up care at home after sign-off. Needs the patient's active visit-summary share consent; ids and a time only. */
  @Post(":id/suggest-care-plan")
  @ApiOperation({ summary: "Suggest follow-up care at home to the patient (CARE_PLAN_SUGGESTED, consent-gated, idempotent)" })
  async suggestCarePlan(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    await this.assertMutate(user);
    return this.encounters.suggestCarePlan(requireTenantId(user), id, user);
  }

  @Get(":id/documents/:docId/file")
  @ApiOperation({ summary: "Stream encounter document (inline display)" })
  @ApiOkResponse({ description: "Binary file stream" })
  async getDocumentFile(
    @CurrentUser() user: JwtUser,
    @Param("id") encounterId: string,
    @Param("docId") docId: string
  ): Promise<StreamableFile> {
    await this.assertView(user);
    const meta = await this.encounters.getDocumentFileMeta(requireTenantId(user), encounterId, docId, user);
    const stream = await this.encounters.openDocumentReadStream(meta.storageKey);
    return new StreamableFile(stream, {
      type: meta.mimeType,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(meta.originalFileName)}`,
    });
  }

  @Get(":id/note-versions")
  @ApiOperation({ summary: "CM05: signed versions of the visit note (hash, integrity, changes from the previous version)" })
  async noteVersions(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    await this.assertView(user);
    const tenantId = requireTenantId(user);
    await this.encounters.getById(tenantId, id, user); // same visibility as the encounter itself
    return this.noteHistory.list(tenantId, id);
  }

  @Get(":id/note-versions/:version")
  @ApiOperation({ summary: "CM05: one signed version of the visit note as frozen" })
  async noteVersion(@CurrentUser() user: JwtUser, @Param("id") id: string, @Param("version", ParseIntPipe) version: number) {
    await this.assertView(user);
    const tenantId = requireTenantId(user);
    await this.encounters.getById(tenantId, id, user);
    return this.noteHistory.get(tenantId, id, version);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get encounter with diagnoses, medications, documents" })
  @ApiOkResponse({ type: EncounterDetailDto })
  async get(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    await this.assertView(user);
    return this.encounters.getById(requireTenantId(user), id, user);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Update SOAP / vitals / no-medications (draft only)" })
  @ApiOkResponse({ type: EncounterDetailDto })
  async patch(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: UpdateEncounterDto) {
    await this.assertMutate(user);
    return this.encounters.update(requireTenantId(user), id, body, user);
  }

  @Post(":id/documents")
  @ApiOperation({
    summary:
      "Upload lab, radiology, or prescription document (multipart: file, kind=LAB|RADIOLOGY|PRESCRIPTION; optional replaceDocumentId for single-file replace)",
  })
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file", "kind"],
      properties: {
        file: { type: "string", format: "binary" },
        kind: { type: "string", enum: ["LAB", "RADIOLOGY", "PRESCRIPTION"] },
        replaceDocumentId: {
          type: "string",
          description: "When set, replace only this existing document of the same kind (others are kept)",
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor("file", {
      storage: memoryStorage(),
      limits: { fileSize: UPLOAD_LIMIT },
    })
  )
  @ApiCreatedResponse({ type: EncounterDocumentDto })
  async uploadDocument(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body("kind") kindRaw?: string,
    @Body("replaceDocumentId") replaceDocumentId?: string,
  ): Promise<EncounterDocumentDto> {
    if (!file) throw new BadRequestException("file is required");
    const kind =
      kindRaw === "RADIOLOGY"
        ? EncounterDocumentKind.RADIOLOGY
        : kindRaw === "LAB"
          ? EncounterDocumentKind.LAB
          : kindRaw === "PRESCRIPTION"
            ? EncounterDocumentKind.PRESCRIPTION
            : null;
    if (!kind) throw new BadRequestException("kind must be LAB, RADIOLOGY, or PRESCRIPTION");
    await this.assertMutate(user);
    return this.encounters.uploadDocument(requireTenantId(user), id, kind, file, user, {
      replaceDocumentId,
    });
  }

  @Delete(":id/documents/:docId")
  @ApiOperation({ summary: "Remove document (draft only)" })
  @ApiOkResponse({ description: "{ ok: true }" })
  async removeDocument(
    @CurrentUser() user: JwtUser,
    @Param("id") encounterId: string,
    @Param("docId") docId: string
  ) {
    await this.assertMutate(user);
    await this.encounters.removeDocument(requireTenantId(user), encounterId, docId, user);
    return { ok: true };
  }

  @RequiresScope("rx.prescribe")
  @Post(":id/medications")
  @ApiOperation({ summary: "Add prescribed medication" })
  @ApiCreatedResponse({ type: EncounterMedicationDto })
  async addMedication(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Body() body: AddEncounterMedicationDto
  ) {
    await this.assertMutate(user);
    return this.encounters.addMedication(requireTenantId(user), id, body, user);
  }

  @RequiresScope("rx.prescribe")
  @Delete(":id/medications/:medicationId")
  @ApiOperation({ summary: "Remove medication (draft only)" })
  @ApiOkResponse({ description: "{ ok: true }" })
  async removeMedication(
    @CurrentUser() user: JwtUser,
    @Param("id") encounterId: string,
    @Param("medicationId") medicationId: string
  ) {
    await this.assertMutate(user);
    await this.encounters.removeMedication(requireTenantId(user), encounterId, medicationId, user);
    return { ok: true };
  }

  @Post(":id/diagnoses")
  @ApiOperation({ summary: "Add ICD-10 diagnosis to encounter" })
  @ApiCreatedResponse({ type: DiagnosisDto })
  async addDiagnosis(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: AddDiagnosisDto) {
    await this.assertMutate(user);
    return this.encounters.addDiagnosis(requireTenantId(user), id, body, user);
  }

  @Delete(":id/diagnoses/:diagnosisId")
  @ApiOperation({ summary: "Remove diagnosis (draft only)" })
  @ApiOkResponse({ description: "No content" })
  async removeDiagnosis(
    @CurrentUser() user: JwtUser,
    @Param("id") id: string,
    @Param("diagnosisId") diagnosisId: string
  ) {
    await this.assertMutate(user);
    await this.encounters.removeDiagnosis(requireTenantId(user), id, diagnosisId, user);
    return { ok: true };
  }

  @RequiresScope("encounter.sign")
  @Post(":id/amend")
  @ApiOperation({ summary: "Reopen a finalized locked encounter for correction (AMENDED status + reason)" })
  @ApiOkResponse({ type: EncounterDetailDto })
  async amend(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: EncountersAmendBodyDto) {
    await this.assertMutate(user);
    return this.encounters.amend(requireTenantId(user), user, id, body.reason ?? "");
  }

  @RequiresScope("encounter.sign")
  @Post(":id/finalize")
  @ApiOperation({ summary: "Finalize encounter (clinician only; diagnoses + medications policy)" })
  @ApiOkResponse({ type: EncounterDetailDto })
  async finalize(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    await this.assertMutate(user);
    return this.encounters.finalize(requireTenantId(user), user, id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete encounter (group admin, supervisor, call center)" })
  @ApiOkResponse({ description: "{ ok: true, id }" })
  async remove(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    await this.assertDelete(user);
    return this.encounters.delete(requireTenantId(user), id, user);
  }
}
