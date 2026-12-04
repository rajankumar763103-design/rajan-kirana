import { randomUUID } from "node:crypto";
import { ProductForm } from "../_components/controls";
import { saveProduct } from "../_lib/actions";
import { getPlaces, getUnits } from "../_lib/data";
import { placeKey, safeReturn, shopToday } from "../_lib/model";

export default async function AddProduct({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; place?: string }>;
}) {
  const [query, { places }, units] = await Promise.all([
    searchParams,
    getPlaces(),
    getUnits(),
  ]);
  const from = safeReturn(query.from);
  const selected = places.find((place) => placeKey(place) === query.place);
  return (
    <>
      <h1>Add Product</h1>
      <ProductForm
        action={saveProduct.bind(null, {
          id: randomUUID(),
          revision: null,
          from,
        })}
        places={places}
        selected={selected ? placeKey(selected) : ""}
        other={[]}
        units={units}
        today={shopToday()}
        from={from}
      />
    </>
  );
}
