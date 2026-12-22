"use client";

import { ImageOff, Package, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ProductForm } from "@/components/admin/ProductForm";
import { useToast } from "@/components/ui/Toast";
import { CATEGORY_LABELS, COMPATIBILITY_LABELS, LOW_STOCK_THRESHOLD } from "@/lib/constants";
import { cx, formatBDT } from "@/lib/format";
import type { Product } from "@/lib/types";

interface ProductsManagerProps {
  initialProducts: Product[];
}

type BusyKey = string; // `${productId}:${action}`

/**
 * Admin products screen: "Add product" form on the left, searchable table on
 * the right with Edit, Delete, Out of Stock and Hide toggles.
 */
export function ProductsManager({ initialProducts }: ProductsManagerProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [editing, setEditing] = useState<Product | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<BusyKey | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        CATEGORY_LABELS[p.category].toLowerCase().includes(q) ||
        COMPATIBILITY_LABELS[p.compatibility].toLowerCase().includes(q),
    );
  }, [products, query]);

  async function refreshFromServer() {
    try {
      const response = await fetch("/api/admin/products", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { products?: Product[] };
      if (data.products) setProducts(data.products);
    } catch {
      // Keep the current list; router.refresh below will resync on next load.
    }
  }

  function startEdit(product: Product) {
    setEditing(product);
    setShowForm(true);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      document.getElementById("product-form-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function closeForm() {
    setEditing(null);
    setShowForm(false);
  }

  async function patchProduct(product: Product, patch: Partial<Pick<Product, "in_stock" | "is_active">>, label: string) {
    const key = `${product.id}:${label}`;
    setBusy(key);
    // Optimistic update
    setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, ...patch } : p)));

    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const result = (await response.json().catch(() => ({}))) as { product?: Product; error?: string };
      if (!response.ok || !result.product) {
        throw new Error(result.error || "Update failed.");
      }
      setProducts((prev) => prev.map((p) => (p.id === product.id ? result.product! : p)));
      if (editing?.id === product.id) setEditing(result.product);
      router.refresh();
    } catch (err) {
      // Roll back
      setProducts((prev) => prev.map((p) => (p.id === product.id ? product : p)));
      toast(err instanceof Error ? err.message : "Update failed.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function deleteProduct(product: Product) {
    const confirmed = window.confirm(
      `Delete "${product.name}" permanently?\n\nThis also removes its image from storage. Past orders keep their own copy of the item details.`,
    );
    if (!confirmed) return;

    setBusy(`${product.id}:delete`);
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, { method: "DELETE" });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Delete failed.");
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      if (editing?.id === product.id) closeForm();
      toast("Product deleted.", "success");
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Delete failed.", "error");
    } finally {
      setBusy(null);
    }
  }

  const inStockCount = products.filter((p) => p.in_stock && p.stock > 0).length;
  const lowStockCount = products.filter((p) => p.in_stock && p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
      {/* Add / edit form ------------------------------------------------- */}
      <section id="product-form-panel" className="card p-5 lg:sticky lg:top-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{editing ? "Edit product" : "Add a product"}</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {editing ? "Update details or replace the image." : "Image uploads automatically to Supabase Storage."}
            </p>
          </div>
          {!showForm && (
            <button type="button" onClick={() => setShowForm(true)} className="btn-primary px-3 py-2 text-xs lg:hidden">
              <Plus className="size-4" aria-hidden /> Add product
            </button>
          )}
        </div>

        {(showForm || editing) && (
          <ProductForm
            key={editing ? `edit-${editing.id}` : "new"}
            product={editing}
            onDone={() => {
              // After a save, go back to the add-product view (keeps "Add product"
              // visible so the admin can add another item quickly).
              setEditing(null);
              setShowForm(true);
              void refreshFromServer();
            }}
            onCancel={closeForm}
          />
        )}

        {!showForm && !editing && (
          <div className="hidden rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-500 dark:border-zinc-700 lg:block">
            Click <span className="font-medium">Add product</span> to upload your first gadget.
          </div>
        )}
      </section>

      {/* Products table ---------------------------------------------------- */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Manage products</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {products.length} total · {inStockCount} in stock
              {lowStockCount > 0 && (
                <span className="text-amber-600 dark:text-amber-400"> · {lowStockCount} low stock</span>
              )}
            </p>
          </div>
          <div className="relative sm:w-60">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products…"
              aria-label="Search products"
              className="field py-2 pl-9"
            />
          </div>
        </div>

        {products.length === 0 ? (
          <EmptyState message="No products yet. Add your first product with the form." />
        ) : filtered.length === 0 ? (
          <EmptyState message={`No products match “${query}”.`} />
        ) : (
          <>
            {/* Desktop table ------------------------------------------------ */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold tracking-wide text-zinc-500 uppercase dark:bg-zinc-900/60">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Compatibility</th>
                    <th className="px-4 py-3 text-right">Price</th>
                    <th className="px-4 py-3 text-center">Stock</th>
                    <th className="px-4 py-3 text-center">In stock</th>
                    <th className="px-4 py-3 text-center">Visible</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {filtered.map((product) => (
                    <tr key={product.id} className={cx("align-middle", !product.is_active && "opacity-60")}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Thumb product={product} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{product.name}</p>
                            <p className="line-clamp-1 text-xs text-zinc-500">{product.description || "No description"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-zinc-600 dark:text-zinc-400">
                        {CATEGORY_LABELS[product.category]}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{COMPATIBILITY_LABELS[product.compatibility]}</td>
                      <td className="px-4 py-3 text-right font-semibold whitespace-nowrap">{formatBDT(product.price)}</td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={cx(
                            "inline-block min-w-8 rounded-md px-1.5 py-0.5 font-semibold tabular-nums",
                            product.stock === 0
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                              : product.stock <= LOW_STOCK_THRESHOLD
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
                                : "",
                          )}
                        >
                          {product.stock}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Toggle
                          checked={product.in_stock}
                          onChange={() =>
                            patchProduct(product, { in_stock: !product.in_stock }, "stock-toggle")
                          }
                          busy={busy === `${product.id}:stock-toggle`}
                          label={`Toggle out of stock for ${product.name}`}
                        />
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Toggle
                          checked={product.is_active}
                          onChange={() =>
                            patchProduct(product, { is_active: !product.is_active }, "visible-toggle")
                          }
                          busy={busy === `${product.id}:visible-toggle`}
                          label={`Toggle storefront visibility for ${product.name}`}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(product)}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                          >
                            <Pencil className="size-3.5" aria-hidden /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteProduct(product)}
                            disabled={busy === `${product.id}:delete`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"
                          >
                            <Trash2 className="size-3.5" aria-hidden /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards ------------------------------------------------- */}
            <ul className="divide-y divide-zinc-100 md:hidden dark:divide-zinc-800">
              {filtered.map((product) => (
                <li key={product.id} className={cx("space-y-3 p-4", !product.is_active && "opacity-60")}>
                  <div className="flex gap-3">
                    <Thumb product={product} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{product.name}</p>
                      <p className="text-xs text-zinc-500">
                        {CATEGORY_LABELS[product.category]} · {COMPATIBILITY_LABELS[product.compatibility]}
                      </p>
                      <p className="mt-1 text-sm font-semibold">{formatBDT(product.price)}</p>
                    </div>
                    <span
                      className={cx(
                        "h-fit rounded-md px-2 py-0.5 text-xs font-semibold",
                        product.stock === 0
                          ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                          : "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
                      )}
                    >
                      Stock: {product.stock}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5">
                        <Toggle
                          checked={product.in_stock}
                          onChange={() => patchProduct(product, { in_stock: !product.in_stock }, "stock-toggle")}
                          busy={busy === `${product.id}:stock-toggle`}
                          label={`Toggle out of stock for ${product.name}`}
                        />
                        In stock
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <Toggle
                          checked={product.is_active}
                          onChange={() => patchProduct(product, { is_active: !product.is_active }, "visible-toggle")}
                          busy={busy === `${product.id}:visible-toggle`}
                          label={`Toggle storefront visibility for ${product.name}`}
                        />
                        Visible
                      </label>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(product)}
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium dark:border-zinc-700"
                      >
                        <Pencil className="size-3.5" aria-hidden /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProduct(product)}
                        disabled={busy === `${product.id}:delete`}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 disabled:opacity-50 dark:border-rose-500/30 dark:text-rose-300"
                      >
                        <Trash2 className="size-3.5" aria-hidden /> Delete
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function Thumb({ product }: { product: Product }) {
  if (!product.image_url) {
    return (
      <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
        <ImageOff className="size-5" aria-hidden />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny admin thumbnail, avoids next/image host config issues
    <img
      src={product.image_url}
      alt=""
      className="size-12 shrink-0 rounded-lg border border-zinc-200 bg-white object-contain p-1 dark:border-zinc-700 dark:bg-zinc-950"
    />
  );
}

interface ToggleProps {
  checked: boolean;
  onChange: () => void;
  busy?: boolean;
  label: string;
}

/** Accessible switch used for In stock / Visible toggles. */
function Toggle({ checked, onChange, busy, label }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy}
      disabled={busy}
      onClick={onChange}
      className={cx(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition disabled:opacity-50",
        checked ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700",
      )}
    >
      <span
        className={cx(
          "inline-block size-4 rounded-full bg-white shadow transition",
          checked ? "translate-x-[18px]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-zinc-100 text-zinc-400 dark:bg-zinc-800">
        {message.includes("match") ? <X className="size-5" aria-hidden /> : <Package className="size-5" aria-hidden />}
      </span>
      <p className="max-w-sm text-sm text-zinc-500">{message}</p>
    </div>
  );
}
