import { NextRequest } from "next/server";
import { requireAdminApi } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteProductImage, uploadProductImage } from "@/lib/storage";
import { validateProductInput } from "@/lib/validation";
import type { Product } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/products — every product, including hidden and out-of-stock. */
export async function GET() {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ products: (data ?? []) as Product[] });
  } catch (error) {
    console.error("[api/admin/products] GET failed:", error);
    return Response.json({ error: "Could not load products." }, { status: 500 });
  }
}

/**
 * POST /api/admin/products — create a product.
 * Accepts multipart/form-data so the image file is uploaded to Supabase
 * Storage in the same request as the product fields.
 *
 * Fields: name, description, price, category, compatibility, stock, in_stock, image (File)
 */
export async function POST(request: NextRequest) {
  const unauthorized = await requireAdminApi();
  if (unauthorized) return unauthorized;

  let uploaded: { path: string; url: string } | null = null;

  try {
    const formData = await request.formData();
    const image = formData.get("image");

    if (!(image instanceof File) || image.size === 0) {
      return Response.json({ error: "A product image is required." }, { status: 400 });
    }

    const raw = {
      name: formData.get("name"),
      description: formData.get("description") ?? "",
      price: Number(formData.get("price")),
      category: formData.get("category"),
      compatibility: formData.get("compatibility"),
      stock: Number(formData.get("stock")),
      in_stock: formData.get("in_stock") === "true",
    };

    const validated = validateProductInput(raw);
    if (!validated.ok) {
      return Response.json({ error: validated.error }, { status: 400 });
    }

    // 1) Upload the image to Storage (service role, after the admin check).
    const upload = await uploadProductImage(image);
    if (!upload.ok) {
      return Response.json({ error: upload.error }, { status: 400 });
    }
    uploaded = { path: upload.path, url: upload.url };

    // 2) Insert the product row.
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("products")
      .insert({
        ...validated.value,
        image_url: upload.url,
        image_path: upload.path,
      })
      .select("*")
      .single();

    if (error) {
      // Roll back the uploaded image so no orphan is left behind.
      await deleteProductImage(uploaded.path);
      return Response.json({ error: `Could not save the product: ${error.message}` }, { status: 500 });
    }

    return Response.json({ product: data as Product }, { status: 201 });
  } catch (error) {
    if (uploaded) await deleteProductImage(uploaded.path);
    console.error("[api/admin/products] POST failed:", error);
    return Response.json({ error: "Could not create the product." }, { status: 500 });
  }
}
