import Link from "next/link";
import { notFound } from "next/navigation";
import {
  PreviewNotice,
  ProductList,
  SearchForm,
} from "../../_catalogue/components";
import { catalogue } from "../../_catalogue/data";

type Props = { params: Promise<{ category: string }> };

export async function generateStaticParams() {
  return (await catalogue.listCategories()).map(({ slug }) => ({
    category: slug,
  }));
}

export async function generateMetadata({ params }: Props) {
  const category = await catalogue.getCategory((await params).category);
  return { title: category?.name ?? "Category unavailable" };
}

export default async function CategoryPage({ params }: Props) {
  const slug = (await params).category;
  const [category, products] = await Promise.all([
    catalogue.getCategory(slug),
    catalogue.listProducts({ category: slug }),
  ]);
  if (!category) notFound();

  return (
    <main id="main" className="site-width interior">
      <nav className="trail" aria-label="Breadcrumb">
        <Link href="/#categories">Categories</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{category.name}</span>
      </nav>
      <div className="content-heading">
        <span className="category-icon" aria-hidden="true">
          {category.icon}
        </span>
        <div>
          <h1>{category.name}</h1>
          <p className="hindi-name" lang="hi">
            {category.hindiName}
          </p>
        </div>
      </div>
      <SearchForm category={category} />
      <section className="section" aria-labelledby="category-products">
        <h2 id="category-products">Products</h2>
        <PreviewNotice />
        {products.length ? (
          <ProductList products={products} categories={[category]} />
        ) : (
          <p className="empty">No products listed in this category.</p>
        )}
      </section>
    </main>
  );
}
