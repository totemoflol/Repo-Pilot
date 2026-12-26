import { createServer } from "node:http";
import { fakeUpstream } from "../fixtures/fake-upstream";

/** Stands in for GitHub and the registries: /<host>/<path> answers like that host would for the fixtures. */
const port = Number(process.env.STUB_PORT ?? 4010);

createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    if (request.url === "/ready") return void response.end("ok");
    const answer = fakeUpstream(`https:/${request.url}`, Buffer.concat(chunks).toString(), undefined, new Date());
    response.writeHead(answer.status, answer.headers).end(answer.body);
  });
}).listen(port, "127.0.0.1");
