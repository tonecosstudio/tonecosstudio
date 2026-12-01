import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import path from "node:path";
import { removeBackground } from "@imgly/background-removal-node";

const rootRequire = createRequire(import.meta.url);
const imglyEntry = rootRequire.resolve("@imgly/background-removal-node");
const imglyRequire = createRequire(
  path.join(path.dirname(imglyEntry), "..", "package.json"),
);
const sharp = imglyRequire("sharp");
const imglyDistPath = path.resolve(path.dirname(imglyEntry));

function startAssetServer() {
  const server = createServer((request, response) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405).end();
      return;
    }

    let relativePath;
    try {
      relativePath = decodeURIComponent(
        new URL(request.url ?? "/", "http://127.0.0.1").pathname.slice(1),
      );
    } catch {
      response.writeHead(400).end();
      return;
    }

    const segments = relativePath.split("/");
    if (
      !relativePath ||
      relativePath.includes("\\") ||
      segments.some(
        (segment) => !segment || segment === "." || segment === "..",
      )
    ) {
      response.writeHead(404).end();
      return;
    }

    const assetPath = path.resolve(imglyDistPath, relativePath);
    if (!assetPath.startsWith(`${imglyDistPath}${path.sep}`)) {
      response.writeHead(404).end();
      return;
    }

    const stream = createReadStream(assetPath);
    stream.once("open", () => {
      response.writeHead(200, {
        "cache-control": "no-store",
        "content-type": "application/octet-stream",
      });
      if (request.method === "HEAD") {
        response.end();
        stream.destroy();
        return;
      }
      stream.pipe(response);
    });
    stream.once("error", () => {
      if (!response.headersSent) {
        response.writeHead(404).end();
      } else {
        response.destroy();
      }
    });
  });

  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(
          new Error(
            "Could not determine the local IMG.LY asset server address.",
          ),
        );
        return;
      }
      resolve({
        server,
        publicPath: `http://127.0.0.1:${address.port}/`,
      });
    };

    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(0, "127.0.0.1");
  });
}

function argValue(name, fallback = null) {
  const equalsArg = process.argv.find((arg) => arg.startsWith(`--${name}=`));
  if (equalsArg) return equalsArg.slice(name.length + 3);

  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

const inputPath = argValue("input");
const outputPath = argValue("output");
const model = argValue("model", "small");

if (!inputPath || !outputPath) {
  throw new Error(
    "Usage: remove-background-worker.mjs --input <png> --output <png>",
  );
}

async function main() {
  const inputPng = await fs.readFile(inputPath);
  const { server, publicPath } = await startAssetServer();

  try {
    // IMG.LY 1.1.5 reads local model assets through file:// URIs using
    // URL.pathname, which creates invalid drive paths on Windows. Serve only
    // this package's dist files over a loopback-only ephemeral HTTP port.
    const blob = await removeBackground(
      new Blob([inputPng], { type: "image/png" }),
      {
        model,
        publicPath,
      },
    );

    const rawPng = Buffer.from(await blob.arrayBuffer());
    const normalized = await sharp(rawPng)
      .trim({ threshold: 2 })
      .resize({
        width: 1400,
        height: 1400,
        fit: "inside",
        withoutEnlargement: true,
      })
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();

    await fs.writeFile(outputPath, normalized);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
