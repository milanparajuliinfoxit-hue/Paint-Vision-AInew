import { createHash } from "node:crypto";
import sharp from "sharp";
import { AppError } from "../../utils/AppError.js";
import type { Env } from "../../config/env.js";
import type { StorageService } from "../../storage/storageService.js";
import type { AssetsRepository } from "../../repositories/assetsRepository.js";
import type { RevisionsRepository } from "../../repositories/revisionsRepository.js";
import type { ProjectsService } from "../projects/projectsService.js";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export class ImagesService {
  constructor(
    private readonly env: Env,
    private readonly storage: StorageService,
    private readonly assets: AssetsRepository,
    private readonly revisions: RevisionsRepository,
    private readonly projects: ProjectsService
  ) {}

  /**
   * Validates, stores, and registers an uploaded house photograph as the
   * project's asset, then creates revision 01 ("original upload") so the
   * revision history (Section 18) always starts from a real anchor.
   */
  async uploadAsset(projectId: number, file: { buffer: Buffer; mimetype: string; size: number }) {
    await this.projects.getOrThrow(projectId);

    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw AppError.validation(
        `Unsupported image type "${file.mimetype}". Allowed: JPEG, PNG, WEBP.`
      );
    }
    if (file.size > this.env.MAX_UPLOAD_BYTES) {
      throw AppError.validation(
        `Image exceeds the maximum allowed size of ${Math.round(this.env.MAX_UPLOAD_BYTES / (1024 * 1024))}MB.`
      );
    }

    const metadata = await sharp(file.buffer).metadata();
    if (!metadata.width || !metadata.height) {
      throw AppError.validation("Could not read image dimensions - the file may be corrupt.");
    }
    if (
      metadata.width > this.env.MAX_IMAGE_DIMENSION ||
      metadata.height > this.env.MAX_IMAGE_DIMENSION
    ) {
      throw AppError.validation(
        `Image dimensions exceed the maximum of ${this.env.MAX_IMAGE_DIMENSION}px on a side.`
      );
    }

    const extension = metadata.format === "jpeg" ? "jpg" : metadata.format ?? "png";
    const relativePath = await this.storage.save(`projects/${projectId}/originals`, file.buffer, extension);
    const checksum = createHash("sha256").update(file.buffer).digest("hex");

    const asset = await this.assets.create({
      project_id: projectId,
      original_path: relativePath,
      width: metadata.width,
      height: metadata.height,
      mime_type: file.mimetype,
      byte_size: file.size,
      checksum_sha256: checksum,
    });

    const initialRevision = await this.revisions.create({
      project_id: projectId,
      asset_id: asset.id,
      parent_revision_id: null,
      task_type: "upload",
      source_path: null,
      result_path: asset.original_path,
      user_instruction: null,
      prompt_metadata: null,
      status: "succeeded",
      label: "Original upload",
    });

    return { asset, initialRevision };
  }

  listAssets(projectId: number) {
    return this.assets.listByProject(projectId);
  }
}
