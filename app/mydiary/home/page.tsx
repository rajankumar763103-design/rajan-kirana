import { HomeCategories } from "../_components/home-categories";
import { getRoots } from "../_lib/data";

export default async function Home() {
  return <HomeCategories categories={await getRoots()} />;
}
