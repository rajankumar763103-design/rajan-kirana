import { SettingsContent } from "../_components/settings";
import { notebookMember } from "../_lib/preview";

export default async function Settings() {
  const { admin } = await notebookMember();
  return <SettingsContent admin={admin} />;
}
