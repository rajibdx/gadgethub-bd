import type { Metadata } from "next";
import { ProductsManager } from "@/components/admin/ProductsManager";
import { getAdminProducts } from "@/lib/catalog";
import type { Product } from "@/lib/types";

export const metadata: Metadata = { title: "Products" };
export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  let products: Product[] = [];
  let loadError: string | null = null;

  try {
    products = await getAdminProducts();
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load products.";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Products</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Add gadgets, upload images, and manage stock. Changes appear in the storefront immediately.
        </p>
      </div>

      {loadError ? (
        <div className="card border-rose-200 p-5 text-sm text-rose-800 dark:border-rose-500/30 dark:text-rose-200">
          <p className="font-semibold">Could not load products</p>
          <p className="mt-1">{loadError}</p>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Did you run <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">supabase/schema.sql</code> in your
            Supabase project yet?
          </p>
        </div>
      ) : (
        <ProductsManager initialProducts={products} />
      )}
    </div>
  );
}
