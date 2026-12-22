import { CartDrawer } from "@/components/cart/CartDrawer";
import { StoreFooter } from "@/components/storefront/StoreFooter";
import { StoreHeader } from "@/components/storefront/StoreHeader";

/** Shared shell for every storefront page: header, slide-over cart, footer. */
export default function StorefrontLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <StoreHeader />
      <main className="min-w-0 flex-1">{children}</main>
      <StoreFooter />
      <CartDrawer />
    </div>
  );
}
