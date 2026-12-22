import "server-only";

import { randomUUID } from "crypto";
import { ALLOWED_IMAGE_TYPES, MAX_PRODUCT_IMAGE_MB, PRODUCT_IMAGE_BUCKET } from "./constants";
import { createAdminClient } from "./supabase/admin";

const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export type UploadResult =
  | { ok: true; path: string; url: string }
  | { ok: false; error: string };

/**
 * Validates and uploads a product image to the public "products" bucket.
 * Called only from admin API routes after requireAdminApi() passed.
 */
export async function uploadProductImage(file: File): Promise<UploadResult> {
  if (!file || typeof file === "string") {
    return { ok: false, error: "No image file was provided." };
  }

  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, error: "Unsupported image type. Use JPEG, PNG, WebP or AVIF." };
  }

  const maxBytes = MAX_PRODUCT_IMAGE_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    return { ok: false, error: `Image is too large. Maximum size is ${MAX_PRODUCT_IMAGE_MB} MB.` };
  }

  if (file.size === 0) {
    return { ok: false, error: "The uploaded image is empty." };
  }

  const extension = EXTENSION_BY_TYPE[file.type] ?? "bin";
  const month = new Date().toISOString().slice(0, 7); // YYYY-MM
  const path = `${month}/${randomUUID()}.${extension}`;

  const admin = createAdminClient();
  const arrayBuffer = await file.arrayBuffer();

  const { error } = await admin.storage
    .from(PRODUCT_IMAGE_BUCKET)
    .upload(path, new Uint8Array(arrayBuffer), {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false,
    });

  if (error) {
    return { ok: false, error: `Image upload failed: ${error.message}` };
  }

  const { data } = admin.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path);
  return { ok: true, path, url: data.publicUrl };
}

/** Best-effort delete of an object in the products bucket. */
export async function deleteProductImage(path: string | null | undefined): Promise<void> {
  if (!path) return;
  try {
    const admin = createAdminClient();
    await admin.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
  } catch {
    // Non-fatal: an orphaned object does not break the storefront.
  }
}
