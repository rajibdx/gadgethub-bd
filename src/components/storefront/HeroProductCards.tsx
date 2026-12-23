/*
 * From Uiverse.io by Smit-Prajapati - https://uiverse.io/Smit-Prajapati/smart-liger-5
 * MIT License, Copyright (c) Smit-Prajapati (Smit Prajapati)
 */
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Banknote, ShieldCheck, Truck } from "lucide-react";
import { CATEGORY_ICONS, CATEGORY_LABELS } from "@/lib/constants";
import { formatBDT } from "@/lib/format";
import { HERO_CATEGORIES, type HeroCategory, type Product } from "@/lib/types";
import styles from "./HeroProductCards.module.css";

type HeroProductGroups = Record<HeroCategory, Product[]>;

export function HeroProductCards({ productGroups }: { productGroups: HeroProductGroups }) {
  return (
    <section className={styles.featuredProducts} aria-label="Top products by category">
      {HERO_CATEGORIES.map((category) => {
        const products = productGroups[category];
        const CategoryIcon = CATEGORY_ICONS[category];

        return (
          <section className={styles.category} key={category} aria-labelledby={`hero-${category}`}>
            <div className={styles.categoryHeading}>
              <span className={styles.categoryIcon}>
                <CategoryIcon className="size-4" aria-hidden />
              </span>
              <h2 id={`hero-${category}`} className={styles.categoryTitle}>
                {CATEGORY_LABELS[category]}
              </h2>
              <span className={styles.categorySubtitle}>Top picks</span>
            </div>

            {products.length > 0 ? (
              <div className={styles.productGrid}>
                {products.map((product) => (
                  <article className={styles.cardShell} key={product.id}>
                    <div className={styles.card}>
                      <div className={styles.logo} aria-hidden="true">
                        <span className={`${styles.circle} ${styles.circle1}`} />
                        <span className={`${styles.circle} ${styles.circle2}`} />
                        <span className={`${styles.circle} ${styles.circle3}`} />
                        <span className={`${styles.circle} ${styles.circle4}`} />
                        <span className={`${styles.circle} ${styles.circle5}`} />
                        {product.image_url ? (
                          <Image
                            src={product.image_url}
                            alt=""
                            width={136}
                            height={136}
                            className={styles.productImage}
                          />
                        ) : (
                          <CategoryIcon className={styles.productFallbackIcon} aria-hidden />
                        )}
                      </div>
                      <div className={styles.glass} aria-hidden="true" />
                      <div className={styles.content}>
                        <span className={styles.productCategory}>{CATEGORY_LABELS[category]}</span>
                        <h3 className={styles.productTitle}>{product.name}</h3>
                        <p className={styles.productDescription}>
                          {product.description || "Quality checked and ready to ship."}
                        </p>
                        <p className={styles.productPrice}>{formatBDT(product.price)}</p>
                      </div>
                      <div className={styles.bottom}>
                        <div className={styles.trustIcons} aria-label="Store benefits">
                          <span className={styles.trustIcon} title="Nationwide delivery">
                            <Truck className="size-3.5" aria-hidden />
                          </span>
                          <span className={styles.trustIcon} title="Cash on delivery">
                            <Banknote className="size-3.5" aria-hidden />
                          </span>
                          <span className={styles.trustIcon} title="Quality checked">
                            <ShieldCheck className="size-3.5" aria-hidden />
                          </span>
                        </div>
                        <Link className={styles.viewMore} href="#products">
                          <span>Shop now</span>
                          <ArrowUpRight className={styles.viewMoreIcon} aria-hidden />
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className={styles.emptyState}>New {CATEGORY_LABELS[category].toLowerCase()} are coming soon.</p>
            )}
          </section>
        );
      })}
    </section>
  );
}
