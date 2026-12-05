import Link from "next/link";
import { getPlaces } from "../_lib/data";
import { listHref } from "../_lib/model";

const illustrations: Record<string, string> = {
  rashan: "🍚",
  general: "🛍️",
  pooja: "🪔",
  snacks: "🍪",
  tobacco: "🚬",
  mrp: "🏷️",
};

export default async function Home() {
  const { categories } = await getPlaces();
  return (
    <>
      <h1 className="md-visually-hidden">Home</h1>
      <Link href="/mydiary/new" className="md-primary md-home-add">
        Add Product
      </Link>
      <ul className="md-tiles" aria-label="Main categories">
        {categories.map((category) => (
          <li key={category.root_key}>
            <Link
              className={"md-tile md-tile-" + category.root_key}
              href={listHref({ place: category.root_key })}
            >
              <span aria-hidden="true">{illustrations[category.root_key]}</span>
              <strong>{category.name}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
