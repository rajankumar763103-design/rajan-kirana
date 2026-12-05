import Link from "next/link";
import { notFound } from "next/navigation";
import { NotebookCsvForm } from "../../_csv/form";
import { getPlaces } from "../../_lib/data";
import { placeKey } from "../../_lib/model";
import { notebookMember } from "../../_lib/preview";

export default async function ImportExport() {
  if (!(await notebookMember()).admin) notFound();
  const { places } = await getPlaces();
  return (
    <>
      <Link className="md-back" href="/mydiary/settings">
        ← Settings
      </Link>
      <h1>Import / Export</h1>
      <p>
        Keep CSV exports private. Use a full database backup for purchase
        history and archived entries.
      </p>
      <div className="md-actions">
        <a className="md-outline" href="/api/mydiary/csv" download>
          Export myDiary CSV
        </a>
        <a className="md-outline" href="/api/mydiary/csv?template=1" download>
          Download v2 template
        </a>
      </div>
      <details className="md-detail-section md-disclosure">
        <summary>Category and folder keys</summary>
        <p>
          Use these keys in the locations column. Join several with a vertical
          bar <code>|</code>.
        </p>
        <ul className="md-history">
          {places.map((place) => (
            <li key={placeKey(place)}>
              <div>
                <strong>{place.label}</strong>
                <small>{placeKey(place)}</small>
              </div>
            </li>
          ))}
        </ul>
      </details>
      <NotebookCsvForm />
      <Link className="md-back" href="/manage/backup">
        Open legacy catalogue CSV tools
      </Link>
    </>
  );
}
