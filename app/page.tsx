import Image from "next/image";
import {
  CategoryGrid,
  PreviewNotice,
  ProductList,
  SearchForm,
} from "./_catalogue/components";
import { catalogue } from "./_catalogue/data";

export default async function Home() {
  const [categories, products] = await Promise.all([
    catalogue.listCategories(),
    catalogue.listProducts(),
  ]);

  return (
    <main id="main" className="site-width home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-art">
          <Image
            src="/pantry.webp"
            alt=""
            fill
            sizes="(max-width: 680px) 100vw, 620px"
            unoptimized
            preload
          />
        </div>
        <div className="hero-copy">
          <p className="hero-kicker">Wholesale &amp; Retail</p>
          <h1 id="hero-title">
            Browse the <em>catalogue.</em>
          </h1>
          <p className="hero-location">Bhupatti Chowk, Madhubani, Bihar</p>
          <SearchForm />
        </div>
      </section>
      <section
        id="categories"
        className="section"
        aria-labelledby="categories-title"
      >
        <h2 id="categories-title">Browse by category</h2>
        <CategoryGrid categories={categories} />
      </section>
      <section
        id="products"
        className="section"
        aria-labelledby="products-title"
      >
        <h2 id="products-title">All products</h2>
        <PreviewNotice />
        <ProductList products={products} categories={categories} />
      </section>
    </main>
  );
}
