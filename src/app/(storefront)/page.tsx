import { CatalogSection } from "@/components/storefront/CatalogSection";
import { CategoryTiles } from "@/components/storefront/CategoryTiles";
import { Hero } from "@/components/storefront/Hero";
import { WhyUs } from "@/components/storefront/HowItWorks";
import { getHeroProductGroups, getStorefrontProducts } from "@/lib/catalog";

// The catalog reflects admin changes immediately (no ISR caching surprises).
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await getStorefrontProducts();
  const heroProductGroups = await getHeroProductGroups(products);

  return (
    <>
      <Hero productGroups={heroProductGroups} />
      <CategoryTiles />
      <CatalogSection products={products} />
      <WhyUs />
    </>
  );
}
