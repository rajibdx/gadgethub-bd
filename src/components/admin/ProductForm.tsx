"use client";

import { ImagePlus, Loader2, PackagePlus, RefreshCw, Save, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import {
  ALLOWED_IMAGE_TYPES,
  CATEGORY_LABELS,
  COMPATIBILITY_LABELS,
  MAX_PRODUCT_IMAGE_MB,
} from "@/lib/constants";
import { cx } from "@/lib/format";
import {
  CATEGORIES,
  COMPATIBILITIES,
  type Category,
  type Compatibility,
  type Product,
} from "@/lib/types";

interface ProductFormProps {
  /** When set, the form edits this product instead of creating a new one. */
  product?: Product | null;
  onDone?: () => void;
  onCancel?: () => void;
}

interface FormState {
  name: string;
  description: string;
  price: string;
  category: Category;
  compatibility: Compatibility;
  stock: string;
  in_stock: boolean;
}

const EMPTY_FORM: FormState = {
  name: "",
  description: "",
  price: "",
  category: "earbuds",
  compatibility: "universal",
  stock: "0",
  in_stock: true,
};

function formFromProduct(product: Product): FormState {
  return {
    name: product.name,
    description: product.description,
    price: String(product.price),
    category: product.category,
    compatibility: product.compatibility,
    stock: String(product.stock),
    in_stock: product.in_stock,
  };
}

function validateImage(file: File): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return "Unsupported image type. Use JPEG, PNG, WebP or AVIF.";
  }
  if (file.size > MAX_PRODUCT_IMAGE_MB * 1024 * 1024) {
    return `Image is too large. Maximum size is ${MAX_PRODUCT_IMAGE_MB} MB.`;
  }
  return null;
}

/**
 * Add / edit product form with drag-and-drop (or click to browse) image
 * upload. The image is sent together with the fields to /api/admin/products,
 * which uploads it to Supabase Storage and saves the row.
 */
export function ProductForm({ product, onDone, onCancel }: ProductFormProps) {
  const router = useRouter();
  const { toast } = useToast();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEdit = Boolean(product);
  const [form, setForm] = useState<FormState>(() => (product ? formFromProduct(product) : EMPTY_FORM));
  const [file, setFileState] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The parent resets the form by changing its `key` (see ProductsManager),
  // so this component never needs to sync props into state with an effect.
  // Preview: the freshly picked file first, then the stored product image.
  const preview = previewUrl ?? product?.image_url ?? "";

  // Replace the local file preview eagerly in event handlers (not effects),
  // and revoke the previous object URL so nothing leaks.
  function swapFile(next: File | null) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (next) {
      setPreviewUrl(URL.createObjectURL(next));
    } else {
      setPreviewUrl(null);
    }
    setFileState(next);
  }

  // Revoke the last object URL when the form unmounts.
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function acceptFile(next: File | null | undefined) {
    if (!next) return;
    const problem = validateImage(next);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    swapFile(next);
  }

  function clearImage() {
    swapFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function validate(): string | null {
    if (form.name.trim().length < 2) return "Product name must be at least 2 characters.";
    const price = Number(form.price);
    if (!Number.isFinite(price) || price <= 0) return "Enter a price greater than 0.";
    const stock = Number(form.stock);
    if (!Number.isInteger(stock) || stock < 0) return "Stock must be a whole number (0 or more).";
    if (!isEdit && !file) return "Add a product image by dragging it here or clicking to browse.";
    return null;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const body = new FormData();
      body.set("name", form.name.trim());
      body.set("description", form.description.trim());
      body.set("price", String(Number(form.price)));
      body.set("category", form.category);
      body.set("compatibility", form.compatibility);
      body.set("stock", String(Number(form.stock)));
      body.set("in_stock", String(form.in_stock));
      if (file) body.set("image", file);

      const response = await fetch(isEdit ? `/api/admin/products/${product!.id}` : "/api/admin/products", {
        method: isEdit ? "PATCH" : "POST",
        body,
      });

      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Something went wrong. Please try again.");
      }

      toast(isEdit ? "Product updated." : "Product added to your store.", "success");
      if (!isEdit) {
        setForm(EMPTY_FORM);
        swapFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      router.refresh();
      onDone?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
      setError(message);
      toast(message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {isEdit && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
          <span>
            Editing <strong className="font-semibold">{product!.name}</strong>
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-amber-100 dark:hover:bg-amber-500/15"
          >
            <X className="size-4" aria-hidden /> Cancel edit
          </button>
        </div>
      )}

      {/* Image upload ---------------------------------------------------- */}
      <div>
        <span className="field-label">Product image</span>
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            acceptFile(e.dataTransfer.files?.[0]);
          }}
          className={cx(
            "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center transition sm:p-6",
            dragging
              ? "border-brand-500 bg-brand-50 dark:bg-brand-950/40"
              : "border-zinc-300 bg-zinc-50 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900/60 dark:hover:border-zinc-600",
          )}
        >
          {preview ? (
            <div className="flex w-full flex-col items-center gap-3 sm:flex-row sm:items-end">
              {/* eslint-disable-next-line @next/next/no-img-element -- blob: preview cannot use next/image */}
              <img
                src={preview}
                alt="Product image preview"
                className="h-36 w-36 rounded-xl border border-zinc-200 bg-white object-contain p-2 dark:border-zinc-700 dark:bg-zinc-950"
              />
              <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary px-3 py-2 text-xs"
                >
                  <RefreshCw className="size-3.5" aria-hidden /> Replace image
                </button>
                {file && (
                  <button type="button" onClick={clearImage} className="btn-secondary px-3 py-2 text-xs">
                    <X className="size-3.5" aria-hidden /> Remove
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <span className="mb-3 grid size-12 place-items-center rounded-full bg-white text-zinc-500 shadow-xs dark:bg-zinc-800 dark:text-zinc-300">
                <ImagePlus className="size-6" aria-hidden />
              </span>
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Drag &amp; drop an image here, or{" "}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-brand-700 underline underline-offset-2 hover:text-brand-600 dark:text-brand-400"
                >
                  browse your device
                </button>
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                JPEG, PNG, WebP or AVIF · up to {MAX_PRODUCT_IMAGE_MB} MB
              </p>
            </>
          )}

          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept={ALLOWED_IMAGE_TYPES.join(",")}
            className="sr-only"
            onChange={(e) => acceptFile(e.target.files?.[0])}
          />
        </div>
        {file && <p className="mt-1.5 text-xs text-zinc-500">Selected: {file.name} ({Math.round(file.size / 1024)} KB)</p>}
      </div>

      {/* Fields ------------------------------------------------------------ */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="product-name" className="field-label">
            Product name
          </label>
          <input
            id="product-name"
            type="text"
            required
            maxLength={120}
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="e.g. SoundCore P20i Wireless Earbuds"
            className="field"
          />
        </div>

        <div>
          <label htmlFor="product-price" className="field-label">
            Price (৳ BDT)
          </label>
          <input
            id="product-price"
            type="number"
            inputMode="decimal"
            required
            min={1}
            step="0.01"
            value={form.price}
            onChange={(e) => update("price", e.target.value)}
            placeholder="1290"
            className="field"
          />
        </div>

        <div>
          <label htmlFor="product-stock" className="field-label">
            Stock count
          </label>
          <input
            id="product-stock"
            type="number"
            inputMode="numeric"
            required
            min={0}
            step={1}
            value={form.stock}
            onChange={(e) => update("stock", e.target.value)}
            placeholder="25"
            className="field"
          />
        </div>

        <div>
          <label htmlFor="product-category" className="field-label">
            Category
          </label>
          <select
            id="product-category"
            value={form.category}
            onChange={(e) => update("category", e.target.value as Category)}
            className="field"
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="product-compatibility" className="field-label">
            Device compatibility
          </label>
          <select
            id="product-compatibility"
            value={form.compatibility}
            onChange={(e) => update("compatibility", e.target.value as Compatibility)}
            className="field"
          >
            {COMPATIBILITIES.map((compatibility) => (
              <option key={compatibility} value={compatibility}>
                {COMPATIBILITY_LABELS[compatibility]} {compatibility === "universal" ? "(Both)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="product-description" className="field-label">
            Short description
          </label>
          <textarea
            id="product-description"
            rows={3}
            maxLength={2000}
            value={form.description}
            onChange={(e) => update("description", e.target.value)}
            placeholder="What makes it great? One or two sentences."
            className="field resize-y"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3 sm:col-span-2">
          <input
            type="checkbox"
            checked={form.in_stock}
            onChange={(e) => update("in_stock", e.target.checked)}
            className="size-4 rounded border-zinc-300 accent-zinc-900 dark:accent-brand-400"
          />
          <span className="text-sm text-zinc-700 dark:text-zinc-300">
            In stock — customers can add this to their cart
          </span>
        </label>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {isEdit && onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary" disabled={submitting}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={submitting}>
          {submitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : isEdit ? (
            <Save className="size-4" aria-hidden />
          ) : (
            <PackagePlus className="size-4" aria-hidden />
          )}
          {submitting ? (isEdit ? "Saving…" : "Uploading & saving…") : isEdit ? "Save changes" : "Add product"}
        </button>
      </div>
    </form>
  );
}
