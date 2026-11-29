import Link from "next/link";
import { notFound } from "next/navigation";
import { PreviewNotice, VariantCard } from "../../_catalogue/components";
import { catalogue } from "../../_catalogue/data";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await catalogue.listProducts()).map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const product = await catalogue.getProduct((await params).slug);
  return { title: product?.name ?? "Product unavailable" };
}

export default async function ProductPage({ params }: Props) {
  const product = await catalogue.getProduct((await params).slug);
  if (!product) notFound();
  const category = await catalogue.getCategory(product.category);
  if (!category) notFound();

  return (
    <main id="main" className="site-width interior">
      <nav className="trail" aria-label="Breadcrumb">
        <Link href="/#categories">Categories</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/catalogue/${category.slug}`}>{category.name}</Link>
      </nav>
      <div className="content-heading">
        <span className="category-icon" aria-hidden="true">
          {category.icon}
        </span>
        <div>
          <h1>{product.name}</h1>
          <p className="hindi-name" lang="hi">
            {product.hindiName}
          </p>
        </div>
      </div>
      <p className="detail-meta">
        {product.brand}
        {product.unverified && (
          <span className="status">Unverified product</span>
        )}
      </p>
      {product.aliases.length > 0 && (
        <p className="detail-meta">
          Also known as {product.aliases.join(", ")}
        </p>
      )}
      <section className="section" aria-labelledby="packs-title">
        <h2 id="packs-title">Pack variants</h2>
        <PreviewNotice />
        {product.variants.length > 0 ? (
          <div className="variant-grid">
            {product.variants.map((variant) => (
              <VariantCard key={variant.id} variant={variant} />
            ))}
          </div>
        ) : (
          <p className="empty">No pack details available.</p>
        )}
      </section>
    </main>
  );
}
