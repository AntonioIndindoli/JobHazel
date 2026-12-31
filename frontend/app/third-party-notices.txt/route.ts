import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-static";

// Include the licenses from the installed packages with the static site. Review
// these entries when changing browser dependencies or upgrading the framework.
const notices = [
    "next/license.md", "react/LICENSE", "react-dom/LICENSE", "scheduler/LICENSE",
    "styled-jsx/license.md", "tailwindcss/LICENSE", "geist/LICENSE.txt",
    "leaflet/LICENSE", "d3-sankey/LICENSE", "d3-array/LICENSE", "internmap/LICENSE",
    "d3-shape/LICENSE", "d3-path/LICENSE", "@swc/helpers/LICENSE",
    "tslib/CopyrightNotice.txt", "tslib/LICENSE.txt",
    ...["react", "react-dom", "react-server-dom-webpack", "scheduler", "regenerator-runtime",
        "process", "buffer", "events", "web-vitals", "path-to-regexp"].map(
        name => `next/dist/compiled/${name}/LICENSE`,
    ),
];

export async function GET() {
    const texts = await Promise.all(notices.map(async file => {
        const license = await readFile(join(process.cwd(), "node_modules", file), "utf8");
        return `--- ${file} ---\n\n${license.trim()}`;
    }));
    return new Response(["JobHazel third-party software notices", ...texts].join("\n\n") + "\n", {
        headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
}
