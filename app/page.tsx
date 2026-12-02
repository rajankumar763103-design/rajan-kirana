import { redirect } from "next/navigation";
import { requireMember } from "./_catalogue/access";

export default async function Home() {
  await requireMember();
  redirect("/diary.html");
}
