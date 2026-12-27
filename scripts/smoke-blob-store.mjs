import { createServer } from "node:http";
import { once } from "node:events";

// Exercise the real Next.js routes and Netlify SDK against a private, in-memory
// Blob endpoint. This never uses a Netlify site or credentials.
export async function startSmokeBlobStore() {
  const values = new Map();
  const server = createServer(async (req, res) => {
    const key = req.url?.match(/^\/smoke-site\/site:shared-recipes\/([\da-f-]+)$/)?.[1];
    if (!key || req.headers.authorization !== "Bearer smoke-token") {
      res.writeHead(404).end();
      return;
    }
    if (req.method === "PUT") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      values.set(key, Buffer.concat(chunks));
      res.writeHead(200).end();
    } else if (req.method === "GET" && values.has(key)) {
      res.writeHead(200, { "Content-Type": "application/json" }).end(values.get(key));
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    context: Buffer.from(JSON.stringify({
      siteID: "smoke-site", token: "smoke-token", edgeURL: url, uncachedEdgeURL: url,
    })).toString("base64"),
    close: () => server.close(),
  };
}
