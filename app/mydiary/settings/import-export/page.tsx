import Link from "next/link";
import { notFound } from "next/navigation";
import { notebookMember } from "../../_lib/preview";

export default async function ImportExport() {
  if (!(await notebookMember()).admin) notFound();
  return (
    <>
      <Link className="md-back" href="/mydiary/settings">
        ← Settings
      </Link>
      <h1>Import / Export</h1>
      <p>
        The existing CSV tools use the legacy catalogue. myDiary entries require
        the new CSV format.
      </p>
      <Link className="md-outline" href="/manage/backup">
        Open existing CSV tools
      </Link>
    </>
  );
}
