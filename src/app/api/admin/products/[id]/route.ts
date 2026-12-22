import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteProductImage, uploadProductImage } from "@/lib/storage";
import { validateProductInput } from "@/lib/validation";
import type { Product } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * PATCH /api/admin/products/[id] — update any subset of fields.
 * Accepts JSON (toggles, text edits) or multipart/form-data when a new image
 * is attached. The old image is removed from Storage after a successful
 * replacement so the bucket doesn't accumulate orphans.
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid product id." }, { status: 400 });
  }

  const admin = createAdminClient();
  let newUpload: { path: string; url: string } | null = null;

  try {
    const existing = await admin.from("products").select("*").eq("id", id).maybeSingle();
    if (existing.error) {
      return Response.json({ error: existing.error.message }, { status: 500 });
    }
    if (!existing.data) {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }
    const previous = existing.data as Product;

    const contentType = request.headers.get("content-type") ?? "";
    let raw: Record<string, unknown>;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      raw = {
        name: formData.get("name") ?? undefined,
        description: formData.get("description") ?? undefined,
        price: formData.get("price") !== null ? Number(formData.get("price")) : undefined,
        category: formData.get("category") ?? undefined,
        compatibility: formData.get("compatibility") ?? undefined,
        stock: formData.get("stock") !== null ? Number(formData.get("stock")) : undefined,
        in_stock: formData.get("in_stock") !== null ? formData.get("in_stock") === "true" : undefined,
        is_active: formData.get("is_active") !== null ? formData.get("is_active") === "true" : undefined,
      };

      const image = formData.get("image");
      if (image instanceof File && image.size > 0) {
        const upload = await uploadProductImage(image);
        if (!upload.ok) {
          return Response.json({ error: upload.error }, { status: 400 });
        }
        newUpload = { path: upload.path, url: upload.url };
      }
    } else {
      const body = (await request.json()) as unknown;
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        return Response.json({ error: "Invalid request body." }, { status: 400 });
      }
      raw = body as Record<string, unknown>;
    }

    // Strip keys that are undefined so partial validation doesn't reject them.
    const cleaned = Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== undefined));
    const validated = validateProductInput(cleaned, true);
    if (!validated.ok) {
      if (newUpload) await deleteProductImage(newUpload.path);
      return Response.json({ error: validated.error }, { status: 400 });
    }

    const patch: Record<string, unknown> = { ...validated.value };
    if (newUpload) {
      patch.image_url = newUpload.url;
      patch.image_path = newUpload.path;
    }

    if (Object.keys(patch).length === 0) {
      return Response.json({ product: previous });
    }

    const { data, error } = await admin
      .from("products")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      if (newUpload) await deleteProductImage(newUpload.path);
      return Response.json({ error: `Could not update the product: ${error.message}` }, { status: 500 });
    }

    // Remove the replaced image only after the row points at the new one.
    if (newUpload && previous.image_path && previous.image_path !== newUpload.path) {
      await deleteProductImage(previous.image_path);
    }

    return Response.json({ product: data as Product });
  } catch (error) {
    if (newUpload) await deleteProductImage(newUpload.path);
    console.error("[api/admin/products/:id] PATCH failed:", error);
    return Response.json({ error: "Could not update the product." }, { status: 500 });
  }
}

/** DELETE /api/admin/products/[id] — removes the product and its image. */
export async function DELETE(_request: NextRequest, context: RouteContext) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return Response.json({ error: "Invalid product id." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: product, error: fetchError } = await admin
      .from("products")
      .select("id, image_path")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return Response.json({ error: fetchError.message }, { status: 500 });
    }
    if (!product) {
      return Response.json({ error: "Product not found." }, { status: 404 });
    }

    const { error } = await admin.from("products").delete().eq("id", id);
    if (error) {
      return Response.json({ error: `Could not delete the product: ${error.message}` }, { status: 500 });
    }

    await deleteProductImage((product as { image_path: string | null }).image_path);

    return Response.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/products/:id] DELETE failed:", error);
    return Response.json({ error: "Could not delete the product." }, { status: 500 });
  }
}
