import { describe, expect, it } from "vitest";
import type { ActivityLog, Application } from "../../lib/types";
import { buildPipelineSankey, sankeyRibbonPath } from "./PipelineVisualization";

const application: Application = {
    id: "", title: "Engineer", status: "APPLIED", createdAt: "2026-10-01T00:00:00Z",
    companyName: null, source: null, sourceUrl: null, location: null, notes: null,
    salaryMin: null, salaryMax: null, description: null, dateApplied: null,
    resumeVersionId: null, resumeVersion: null,
};

const routes = [
    { name: "noResponse", status: "APPLIED" },
    { name: "interview", status: "INTERVIEWING" },
    { name: "offer", status: "OFFER" },
    { name: "directRejection", status: "REJECTED" },
    { name: "interviewRejection", status: "REJECTED", afterInterview: true },
    { name: "directWithdrawal", status: "WITHDRAWN" },
    { name: "interviewWithdrawal", status: "WITHDRAWN", afterInterview: true },
] as const;

type RouteCounts = Partial<Record<typeof routes[number]["name"], number>>;
const desktop = { width: 1200, height: 350 };
const mobile = { width: 320, height: 230 };

function buildGraph(counts: RouteCounts, size: typeof desktop) {
    const applications: Application[] = [];
    const history: Record<string, ActivityLog[]> = {};
    for (const route of routes) {
        for (let index = 0; index < (counts[route.name] ?? 0); index++) {
            const id = `${route.name}-${index}`;
            applications.push({ ...application, id, status: route.status });
            if ("afterInterview" in route) {
                history[id] = [{
                    id, applicationId: id, type: "STATUS_CHANGED", message: "",
                    metadata: { from: "INTERVIEWING", to: route.status },
                    createdAt: application.createdAt,
                }];
            }
        }
    }
    const { graph } = buildPipelineSankey(applications, history, size);
    if (!graph) throw new Error("Expected a populated Sankey graph");
    return graph;
}

function ribbonEdges(link: Parameters<typeof sankeyRibbonPath>[0]) {
    const path = sankeyRibbonPath(link) ?? "";
    expect(path.match(/[MCLZ]/g)).toEqual(["M", "C", "L", "C", "Z"]);
    const numbers = (path.match(/-?[\d.]+(?:e[+-]?\d+)?/gi) ?? []).map(Number);
    expect(numbers).toHaveLength(16);
    const points = Array.from({ length: 8 }, (_, i) => ({
        x: numbers[2 * i], y: numbers[2 * i + 1],
    }));
    const top = points.slice(0, 4);
    const bottom = points.slice(4).reverse();
    const xs = top.map(point => point.x);
    expect(bottom.map(point => point.x)).toEqual(xs);
    for (let i = 0; i < top.length; i++) {
        expect(bottom[i].y).toBeGreaterThan(top[i].y);
    }
    return { top, bottom, xs };
}

function expectDisjointRibbons(graph: ReturnType<typeof buildGraph>) {
    const columns = new Map<number, ReturnType<typeof ribbonEdges>[]>();
    expect(graph.links.length).toBeGreaterThan(0);
    for (const link of graph.links) {
        if (typeof link.source !== "object") throw new Error("Expected a positioned source");
        const column = columns.get(link.source.column) ?? [];
        column.push(ribbonEdges(link));
        columns.set(link.source.column, column);
    }
    for (const ribbons of columns.values()) {
        ribbons.sort((a, b) => a.top[0].y - b.top[0].y);
        for (let i = 1; i < ribbons.length; i++) {
            const upper = ribbons[i - 1];
            const lower = ribbons[i];
            expect(lower.xs).toEqual(upper.xs);
            // Béziers with shared x controls stay ordered everywhere when all
            // four corresponding control points on their boundaries are ordered.
            for (let point = 0; point < 4; point++) {
                expect(upper.bottom[point].y).toBeLessThanOrEqual(lower.top[point].y + 1e-8);
            }
        }
    }
}

describe("Application Flow Sankey", () => {
    it("keeps a post-interview withdrawal clear of the direct rejection ribbon", () => {
        const graph = buildGraph({
            noResponse: 124, interview: 3, directRejection: 24, interviewWithdrawal: 1,
        }, desktop);
        const counts = Object.fromEntries(graph.nodes.map(node => [node.id, node.value]));
        expect(counts).toMatchObject({
            APPLIED: 152, INTERVIEWING: 4, WITHDRAWN: 1, REJECTED: 24, NO_RESPONSE: 124,
        });
        expectDisjointRibbons(graph);
    });

    it.each([desktop, mobile])(
        "keeps every combination of application paths disjoint at $width×$height",
        size => {
            for (let mask = 1; mask < 2 ** routes.length; mask++) {
                const counts: RouteCounts = {};
                routes.forEach((route, i) => {
                    if (mask & (1 << i)) counts[route.name] = i === 0 ? 124 : i;
                });
                expectDisjointRibbons(buildGraph(counts, size));
            }
        },
    );
});
