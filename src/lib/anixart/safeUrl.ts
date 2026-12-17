const kodik_host_suffixes = [
  "kodik.info",
  "kodik.biz",
  "kodik.cc",
  "kodikplayer.com",
  "aniqit.com",
  "kodik-storage.com",
  "solodcdn.com",
  "anixartcdn.com",
  "aniqit.ru",
];

const blocked_hosts = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1", "metadata.google.internal"]);

export function hostMatches(host: string, suffixes: string[]): boolean {
  const value = host.toLowerCase().replace(/\.$/, "");
  return suffixes.some((suffix) => value === suffix || value.endsWith(`.${suffix}`));
}

function isBlockedHost(host: string): boolean {
  const value = host.toLowerCase();
  if (blocked_hosts.has(value)) return true;
  if (/^(10\.|192\.168\.|127\.|169\.254\.|0\.)/.test(value)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(value)) return true;
  if (value.includes(":")) return true;
  return false;
}

export function parsePublicHttpsUrl(raw: string): URL | null {
  try {
    const normalized = raw.startsWith("//") ? `https:${raw}` : raw;
    const url = new URL(normalized);
    if (url.protocol !== "https:") return null;
    if (url.username || url.password) return null;
    if (isBlockedHost(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

export function isAllowedKodikUrl(raw: string): boolean {
  return isAllowedStreamUrl(raw);
}

/** HTTPS CDN / Kodik — для прокси HLS и direct play */
export function isAllowedStreamUrl(raw: string): boolean {
  const url = parsePublicHttpsUrl(raw);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  if (hostMatches(host, kodik_host_suffixes)) return true;
  if (
    host.includes("kodik") ||
    host.includes("aniqit") ||
    host.includes("solodcdn") ||
    host.includes("anilibria") ||
    host.includes("libria")
  ) {
    return true;
  }
  return false;
}

export function isGatewayStreamUrl(raw: string): boolean {
  const url = parsePublicHttpsUrl(raw);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes("anixart.one") && !host.includes("anix.art")) return false;
  const path = url.pathname.toLowerCase();
  return path.includes("kodik-proxy") || path.includes("hls-proxy") || path.includes("kodik-download");
}

export function anixartRequestPath(path: string): string {
  const cleaned = path.replace(/^\/+/, "");
  if (!cleaned) throw new Error("empty path");
  if (cleaned.includes("://") || cleaned.startsWith("//") || cleaned.includes("\\") || cleaned.includes("..")) {
    throw new Error("bad path");
  }
  if (!/^[a-zA-Z0-9/_\-.]+$/.test(cleaned)) throw new Error("bad path");
  return cleaned;
}
