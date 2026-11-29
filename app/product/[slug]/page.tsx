import Link from "next/link";
import { notFound } from "next/navigation";
import { PackDetails } from "../../_catalogue/components";
import { catalogue } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const [language, { slug }] = await Promise.all([getLanguage(), params]);
  const product = await catalogue.getProduct(slug);
  return { title: product?.name[language] ?? messages[language].unavailable };
}

export default async function ProductPage({ params }: Props) {
  const [language, { slug }] = await Promise.all([getLanguage(), params]);
  const product = await catalogue.getProduct(slug);
  if (!product) notFound();
  const category = await catalogue.getCategory(product.category);
  if (!category) notFound();
  const text = messages[language];

  return (
    <main id="main" className="site-width">
      <Link className="back-link" href={`/catalogue/${category.slug}`}>
        <span aria-hidden="true">←</span>
        {category.name[language]}
      </Link>
      <h1>{product.name[language]}</h1>
      <div className="product-meta">
        <span>{product.brand[language]}</span>
        {product.unverified && (
          <span className="status">{text.unverified}</span>
        )}
      </div>
      <section className="section" aria-labelledby="packs-title">
        <div className="section-heading">
          <h2 id="packs-title">{text.packs}</h2>
          <span className="demo-label">{text.demo}</span>
        </div>
        {product.variants.length > 0 ? (
          <div className="pack-list">
            {product.variants.map((variant) => (
              <PackDetails
                key={variant.id}
                variant={variant}
                language={language}
              />
            ))}
          </div>
        ) : (
          <p className="empty">{text.noPacks}</p>
        )}
      </section>
    </main>
  );
}
