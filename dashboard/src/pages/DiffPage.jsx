import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import {
  BranchFlow, Breadcrumbs, EmptyState, ErrorState, KindBadge, PageSkeleton, SeverityBadge, useDocumentTitle,
} from "../components/ui";
import { parseUnified } from "../diff";
import { fileAnchor, lineAnchor, usePull } from "../review";

export default function DiffPage() {
  const { id } = useParams();
  const location = useLocation();
  const { data, error, reload } = usePull(id);
  const [collapsed, setCollapsed] = useState({});
  useDocumentTitle(data ? `Files changed · #${data.pull.number}` : "Files changed");

  const files = useMemo(() => {
    const alerts = data?.review?.alerts || [];
    return parseUnified(data?.diff || "").map((file) => ({
      ...file,
      additions: file.rows.filter((row) => row.type === "add").length,
      deletions: file.rows.filter((row) => row.type === "del").length,
      alerts: alerts.filter((alert) => alert.file === file.path),
    }));
  }, [data]);

  useEffect(() => {
    if (!location.hash || !data) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [location.hash, data]);

  if (error) return <ErrorState title="Could not load the diff" message={error} onRetry={reload} />;
  if (!data) return <PageSkeleton rows={2} />;

  const alerts = data.review?.alerts || [];
  const additions = files.reduce((sum, file) => sum + file.additions, 0);
  const deletions = files.reduce((sum, file) => sum + file.deletions, 0);
  const toggle = (path) => setCollapsed((state) => ({ ...state, [path]: !state[path] }));

  return (
    <section className="page">
      <Breadcrumbs items={[
        { label: "Pull requests", to: "/" },
        { label: `#${data.pull.number}`, to: `/reviews/${id}` },
        { label: "Files changed" },
      ]} />

      <header className="page-header">
        <div className="page-title-block">
          <h1>Files changed</h1>
          <div className="meta-row">
            <BranchFlow branch={data.pull.branch} base={data.pull.base} />
            <span className="muted small num">{files.length} {files.length === 1 ? "file" : "files"}</span>
            <span className="diffstat num"><span className="plus">+{additions}</span> <span className="minus">−{deletions}</span></span>
            {alerts.length > 0 && <span className="muted small num">{alerts.length} findings</span>}
          </div>
        </div>
        <div className="page-actions">
          <Link className="btn btn-secondary" to={`/reviews/${id}`}><Icon name="arrowLeft" size={14} />Back to review</Link>
        </div>
      </header>

      {files.length === 0 ? <EmptyState icon="file" title="No changes">This pull request has no file changes.</EmptyState> : (
        <div className="diff-layout">
          <nav className="card file-nav" aria-label="Changed files">
            <div className="file-nav-head">Files</div>
            <ul>
              {files.map((file) => (
                <li key={file.path}>
                  <a href={`#${fileAnchor(file.path)}`} title={file.path} onClick={(event) => {
                    event.preventDefault();
                    document.getElementById(fileAnchor(file.path))?.scrollIntoView({ block: "start", behavior: "smooth" });
                  }}>
                    <span className="file-nav-name">{file.path.split("/").pop()}</span>
                    <span className="file-nav-dir">{file.path.split("/").slice(0, -1).join("/")}</span>
                    {file.alerts.length > 0 && <span className="file-nav-flag num" title={`${file.alerts.length} findings`}>{file.alerts.length}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="diff-files">
            {files.map((file) => {
              const isCollapsed = collapsed[file.path];
              return (
                <article key={file.path} id={fileAnchor(file.path)} className="card diff-file">
                  <header className="diff-file-head">
                    <button type="button" className="icon-btn ghost" onClick={() => toggle(file.path)} aria-expanded={!isCollapsed} aria-label={isCollapsed ? "Expand file" : "Collapse file"}>
                      <Icon name={isCollapsed ? "chevronRight" : "chevronDown"} size={15} />
                    </button>
                    <code className="diff-file-path">{file.path}</code>
                    <span className="diffstat num"><span className="plus">+{file.additions}</span> <span className="minus">−{file.deletions}</span></span>
                    {file.alerts.length > 0 && <span className="badge status status-warning"><Icon name="triangle" size={12} />{file.alerts.length}</span>}
                  </header>
                  {!isCollapsed && (file.binary ? <p className="side-note">Binary file not shown.</p> : (
                    <div className="diff-body">
                      <table className="diff-table">
                        <colgroup>
                          <col className="ln-col" />
                          <col className="ln-col" />
                          <col />
                        </colgroup>
                        <tbody>
                          {file.rows.map((row, index) => <DiffRow key={`${row.type}-${index}`} row={row} file={file} reviewId={id} />)}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function DiffRow({ row, file, reviewId }) {
  if (row.type === "hunk") {
    return (
      <tr className="diff-hunk">
        <td colSpan={3}><code>{row.text}</code></td>
      </tr>
    );
  }
  const matches = row.type === "add" ? file.alerts.filter((alert) => alert.line === row.newLine) : [];
  const sign = row.type === "add" ? "+" : row.type === "del" ? "−" : " ";
  return (
    <>
      <tr id={matches.length ? lineAnchor(file.path, row.newLine) : undefined} className={`diff-line diff-${row.type} ${matches.length ? "flagged" : ""}`}>
        <td className="ln">{row.type === "add" ? "" : row.oldLine}</td>
        <td className="ln">{row.type === "del" ? "" : row.newLine}</td>
        <td className="code"><span className="sign" aria-hidden="true">{sign}</span>{row.text}</td>
      </tr>
      {matches.length > 0 && (
        <tr className="diff-annotation">
          <td colSpan={3}>
            <div className="annotations">
              {matches.map((alert) => (
                <Link key={alert.id} to={`/reviews/${reviewId}/alerts/${alert.id}`} className={`annotation sev-edge-${alert.severity}`}>
                  <span className="annotation-badges"><SeverityBadge severity={alert.severity} /><KindBadge kind={alert.kind} /></span>
                  <span className="annotation-text">
                    <strong>{alert.title}</strong>
                    <span>{alert.impact}</span>
                  </span>
                  <Icon name="chevronRight" size={15} className="muted-icon" />
                </Link>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
