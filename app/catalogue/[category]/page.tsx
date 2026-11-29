import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductSection, SearchForm } from "../../_catalogue/components";
import { catalogue } from "../../_catalogue/data";
import { getLanguage, messages } from "../../_catalogue/language";

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props) {
  const [language, { category: slug }] = await Promise.all([
    getLanguage(),
    params,
  ]);
  const category = await catalogue.getCategory(slug);
  return { title: category?.name[language] ?? messages[language].unavailable };
}

export default async function CategoryPage({ params }: Props) {
  const { category: slug } = await params;
  const [language, category, products] = await Promise.all([
    getLanguage(),
    catalogue.getCategory(slug),
    catalogue.listProducts({ category: slug }),
  ]);
  if (!category) notFound();
  const text = messages[language];

  return (
    <main id="main" className="site-width">
      <Link className="back-link" href="/#categories">
        <span aria-hidden="true">←</span>
        {text.categories}
      </Link>
      <h1>{category.name[language]}</h1>
      <SearchForm category={category} language={language} />
      <ProductSection
        products={products}
        language={language}
        heading={text.products}
        empty={text.noProducts}
      />
    </main>
  );
}
