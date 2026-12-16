export function parseDiff(diffText) {
  const files = new Map();
  const binary = [];
  let file = null;
  let newLine = 0;
  let inHunk = false;

  function ensure(name) {
    if (!files.has(name)) files.set(name, []);
    return files.get(name);
  }

  for (const line of diffText.split("\n")) {
    if (line.startsWith("diff --git ")) {
      const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
      file = match ? match[2] : null;
      inHunk = false;
      if (file) ensure(file);
      continue;
    }
    if (line.startsWith("Binary files ") && file) {
      binary.push(file);
      inHunk = false;
      continue;
    }
    if (!inHunk && line.startsWith("+++ ")) {
      const name = line.slice(4);
      file = name === "/dev/null" ? null : name.replace(/^b\//, "");
      if (file) ensure(file);
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunk) {
      newLine = Number(hunk[1]);
      inHunk = true;
      continue;
    }
    if (!inHunk || !file) continue;
    if (line.startsWith("+")) {
      ensure(file).push({ line: newLine, text: line.slice(1) });
      newLine += 1;
      continue;
    }
    if (line.startsWith("-") || line.startsWith("\\")) continue;
    newLine += 1;
  }

  return { files, binary };
}

export function lineIsAdded(files, file, start, end) {
  const rows = files.get(file);
  if (!rows) return null;
  const hit = rows.find((row) => row.line >= start && row.line <= end);
  return hit ? hit.line : null;
}
