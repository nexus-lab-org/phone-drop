import path from "node:path";

export const CODE_RE = /^[a-z0-9]+(-[a-z0-9]+){0,4}$/;

export function isValidCode(code: string): boolean {
  return code.length >= 3 && code.length <= 40 && CODE_RE.test(code);
}

/** Reduce an untrusted upload filename to a safe single path segment. */
export function sanitizeName(raw: string): string {
  const base = path.basename(raw.replace(/\\/g, "/"));
  let name = base
    .normalize("NFKC")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim();
  if (name.length > 120) {
    const ext = path.extname(name).slice(0, 12);
    name = name.slice(0, 120 - ext.length) + ext;
  }
  return name || "file";
}

export function timestampPrefix(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
