export function validNotebook(snapshot: unknown): boolean;
export function olderSnapshot(candidate: string, stored: string): boolean;

type Searchable = {
  display_name: string | null;
  unit_label: string | null;
  aliases: string[];
};

type Index<T> = Array<{ entry: T; name: string; terms: string }>;

export function indexNotebook<T extends Searchable>(entries: T[]): Index<T>;

export function findNotebook<T>(
  index: Index<T>,
  query: string,
  offset?: number,
  limit?: number,
): T[];

export function browseNotebook<T extends Searchable & { id: string }>(
  snapshot: {
    entries: T[];
    locations: Array<{
      entry_id: string;
      root_key: string;
      folder_id: string | null;
    }>;
  },
  index: Index<T>,
  query: string,
  place: { root: string; folder: string | null } | null,
  page: number,
  pageSize: number,
): { entries: T[]; more: boolean };
