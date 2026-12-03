const page = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RSU survey hosting rehearsal</title>
</head>
<body>
  <main>
    <h1>RSU survey hosting rehearsal</h1>
    <p>This page is for testing how the survey host handles a visit. The staff survey is closed.</p>
  </main>
</body>
</html>`;

export default {
  fetch(request) {
    const headers = new Headers({
      "Cache-Control": "private, no-store, max-age=0",
      "Content-Security-Policy": "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    });

    if (new URL(request.url).pathname !== "/api/rehearsal") {
      return new Response(null, { status: 404, headers });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      headers.set("Allow", "GET, HEAD");
      return new Response(null, { status: 405, headers });
    }

    headers.set("Content-Type", "text/html; charset=utf-8");
    return new Response(request.method === "HEAD" ? null : page, { headers });
  },
};
