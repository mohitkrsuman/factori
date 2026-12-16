import { useEffect } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { parseUnified } from "../diff";
import { lineAnchor, usePull } from "../review";

export default function DiffPage() {
  const { id } = useParams();
  const location = useLocation();
  const { data, error } = usePull(id);

  useEffect(() => {
    if (!location.hash || !data) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [location.hash, data]);

  if (error) return <p className="note bad">{error}</p>;
  if (!data) return <p className="note">Loading diff…</p>;

  const alerts = data.review?.alerts || [];
  const files = parseUnified(data.diff || "");

  return (
    <section>
      <p className="crumb">
        <Link to="/">Pull requests</Link>
        <span> / </span>
        <Link to={`/reviews/${id}`}>{data.pull.title}</Link>
      </p>
      <div className="page-head">
        <h1>Diff</h1>
        <p className="branch">{data.pull.branch} → {data.pull.base}</p>
      </div>
      {files.map((file) => (
        <article key={file.path} className="file">
          <h2>{file.path}</h2>
          {file.binary ? <p className="note">Binary file. The line view is in the source that references it.</p> : (
            <div className="diff">
              {file.rows.map((row, index) => {
                const matches = row.type === "add"
                  ? alerts.filter((alert) => alert.file === file.path && alert.line === row.newLine)
                  : [];
                const anchor = row.type === "add" ? lineAnchor(file.path, row.newLine) : undefined;
                return (
                  <div key={`${row.type}-${index}`} id={matches.length ? anchor : undefined} className={`diff-row diff-${row.type} ${matches.length ? "flagged" : ""}`}>
                    <span className="gutter">{row.type === "del" ? row.oldLine : row.type === "hunk" ? "" : row.newLine}</span>
                    <pre>{row.type === "add" ? "+" : row.type === "del" ? "-" : row.type === "hunk" ? "" : " "}{row.text}</pre>
                    {matches.length > 0 && (
                      <div className="pins">
                        {matches.map((alert) => (
                          <Link key={alert.id} to={`/reviews/${id}/alerts/${alert.id}`} className={`pin pin-${alert.kind}`}>
                            {alert.kind}: {alert.title}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </article>
      ))}
    </section>
  );
}
