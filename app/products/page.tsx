import { SearchForm } from "../_catalogue/components";
import { pageNumber } from "../_catalogue/data";
import { getLanguage, messages } from "../_catalogue/language";
import { Listing } from "../_catalogue/listing";
import { requireMember } from "../_catalogue/access";

export default async function Products({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [language, query] = await Promise.all([
    getLanguage(),
    searchParams,
    requireMember(),
  ]);
  return (
    <main id="main" className="site-width">
      <h1>{messages[language].products}</h1>
      <SearchForm language={language} />
      <Listing
        language={language}
        page={pageNumber(query.page)}
        path="/products"
      />
    </main>
  );
}
