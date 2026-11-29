import {
  CategoryGrid,
  ProductSection,
  SearchForm,
} from "./_catalogue/components";
import { catalogue } from "./_catalogue/data";
import { getLanguage, messages } from "./_catalogue/language";

export default async function Home() {
  const [language, categories, products] = await Promise.all([
    getLanguage(),
    catalogue.listCategories(),
    catalogue.listProducts(),
  ]);
  const text = messages[language];

  return (
    <main id="main" className="site-width">
      <h1>{text.catalogue}</h1>
      <SearchForm language={language} />
      <section
        id="categories"
        className="section"
        aria-labelledby="categories-title"
      >
        <h2 id="categories-title">{text.categories}</h2>
        <CategoryGrid categories={categories} language={language} />
      </section>
      <ProductSection
        products={products}
        language={language}
        heading={text.products}
        empty={text.noProducts}
      />
    </main>
  );
}
