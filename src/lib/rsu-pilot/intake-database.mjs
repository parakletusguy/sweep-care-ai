/** @returns {import('pg').ClientConfig | null} */
export function intakeDatabaseConfig(
  /** @type {string | undefined} */ connectionString,
  /** @type {string | undefined} */ rootCertificate,
) {
  if (!connectionString) return null;
  try {
    const url = new URL(connectionString);
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname || url.hash) return null;
    const host = url.hostname.replace(/^\[(.*)\]$/, '$1').toLowerCase();
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    const database = decodeURIComponent(url.pathname.slice(1));
    const port = url.port ? Number(url.port) : 5432;
    if (host.includes('%') || !user || !password || !database || port < 1 || port > 65535) return null;

    const local = ['localhost', '127.0.0.1', '::1'].includes(host);
    const sslMode = url.searchParams.get('sslmode');
    const ca = rootCertificate?.trim();
    const ssl = local && !ca && (!sslMode || sslMode === 'disable')
      ? false
      : { rejectUnauthorized: true, ...(ca && { ca }) };

    // Passing explicit fields keeps URL query options from overriding the host or TLS.
    return { host, port, user, password, database, ssl };
  } catch {
    return null;
  }
}
