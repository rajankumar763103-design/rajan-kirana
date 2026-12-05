import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArchiveSelection,
  CategoryForm,
} from "../../_components/admin-controls";
import { notebookMember } from "../../_lib/preview";
import { readResult } from "../../../_catalogue/access";

type Category = {
  id: string;
  root_key: string;
  name: string;
  sort_order: number;
  revision: number;
};

export default async function ManageCategories({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string }>;
}) {
  const { admin, db } = await notebookMember();
  if (!admin) notFound();
  const [query, rootResult, folderResult] = await Promise.all([
    searchParams,
    db
      .from("diary_roots")
      .select("id,root_key,name,sort_order,revision")
      .order("sort_order")
      .order("id"),
    db
      .from("diary_folders")
      .select("id,root_key,name,sort_order,revision")
      .is("archived_at", null)
      .order("sort_order")
      .order("id"),
  ]);
  const roots = readResult(rootResult) as Category[];
  const folders = readResult(folderResult) as Category[];
  return (
    <>
      <Link className="md-back" href="/mydiary/settings">
        ← Settings
      </Link>
      <h1>Manage Categories</h1>
      {query.notice && (
        <p className="md-notice" role="status">
          {query.notice === "folders-removed"
            ? "Subcategories removed. Products kept."
            : "Category saved."}
        </p>
      )}
      {roots.map((root) => (
        <details className="md-detail-section md-disclosure" key={root.id}>
          <summary>{root.name}</summary>
          <CategoryForm
            root={root.root_key}
            id={null}
            revision={root.revision}
            name={root.name}
            order={root.sort_order}
            label="Main category name"
          />
          {folders
            .filter((folder) => folder.root_key === root.root_key)
            .map((folder) => (
              <CategoryForm
                key={folder.id}
                root={root.root_key}
                id={folder.id}
                revision={folder.revision}
                name={folder.name}
                order={folder.sort_order}
                label="Subcategory name"
              />
            ))}
          <CategoryForm
            root={root.root_key}
            id={null}
            revision={null}
            order={folders.length + 1}
            label="New subcategory"
          />
        </details>
      ))}
      {folders.length > 0 && (
        <details className="md-detail-section md-disclosure">
          <summary>Remove Subcategories</summary>
          <ArchiveSelection
            kind="folders"
            items={folders.map((folder) => ({
              id: folder.id,
              name: folder.name,
              unit: roots.find((root) => root.root_key === folder.root_key)
                ?.name,
            }))}
          />
        </details>
      )}
    </>
  );
}
