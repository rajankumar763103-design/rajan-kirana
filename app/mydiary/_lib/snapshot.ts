import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "../../_supabase/config";
import type { Entry, Root } from "./model";
import { snapshotScope } from "./scope";

export type NotebookSnapshot = {
  version: 2;
  scope: string;
  generatedAt: string;
  counts: { entries: number };
  entries: Array<
    Omit<Entry, "revision"> & { revision: string; aliases: string[] }
  >;
  roots: Root[];
  folders: Array<{ id: string; root_key: string; name: string }>;
  locations: Array<{
    entry_id: string;
    root_key: string;
    folder_id: string | null;
  }>;
};

export async function readNotebookSnapshot(db: SupabaseClient, userId: string) {
  const config = getSupabaseConfig();
  const { data, error } = await db.rpc("diary_snapshot_v2");
  return {
    error,
    snapshot:
      data && config
        ? ({
            ...data,
            scope: snapshotScope(config.url, userId),
          } as NotebookSnapshot)
        : null,
  };
}
