import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import type { Application } from "../lib/types";
import { ApplicationMap } from "./dashboard/ApplicationMap";
import { AccountView } from "./AccountView";
import PrivacyPage from "../privacy/page";
import TermsPage from "../terms/page";

const mapInit = vi.hoisted(() => vi.fn(() => ({
    setView: vi.fn(), remove: vi.fn(), invalidateSize: vi.fn(), fitBounds: vi.fn(),
})));
vi.mock("leaflet", () => ({
    map: mapInit,
    tileLayer: () => ({ addTo: vi.fn() }),
    layerGroup: () => ({ addTo: () => ({ clearLayers: vi.fn() }) }),
}));

afterEach(() => {
    vi.unstubAllGlobals();
    sessionStorage.clear();
});

it.each([["Privacy Policy", PrivacyPage], ["Terms of Use", TermsPage]] as const)(
    "%s provides a public contact without login", (title, Page) => {
        render(<Page />);
        expect(screen.getByRole("heading", { name: title, level: 1 })).toBeTruthy();
        expect(screen.getAllByRole("link", { name: "support@mayuns.com" })[0].getAttribute("href")).toBe("mailto:support@mayuns.com");
    },
);

it("map waits for an explicit selection and never adds newly loaded places silently", async () => {
    const fetcher = vi.fn<(url: URL, options: RequestInit) => Promise<Response>>().mockResolvedValue(new Response("[]"));
    vi.stubGlobal("fetch", fetcher);
    const rows = ["Oakland, CA", "Pittsburg, CA", "100 Example Street", "me@example.com", "Remote"].map(
        (location, i) => ({ location, id: String(i), createdAt: "2026-01-01" } as Application),
    );
    const view = render(<ApplicationMap applications={rows} onViewApplication={vi.fn()} />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Load selected places" }));
    expect(mapInit).not.toHaveBeenCalled();
    expect(fetcher).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText("Oakland, CA"));
    await userEvent.click(screen.getByRole("button", { name: "Load selected places" }));
    await waitFor(() => expect(mapInit).toHaveBeenCalled());
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0].searchParams.get("q")).toBe("Oakland, CA");
    expect(fetcher.mock.calls[0][1].credentials).toBe("omit");
    view.rerender(<ApplicationMap applications={[...rows, { location: "Los Angeles" } as Application]} onViewApplication={vi.fn()} />);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: /Close map/ }));
    expect(screen.getByLabelText("Los Angeles")).toBeTruthy();
});

it("clearing draft content requires confirmation and can be canceled", async () => {
    const clear = vi.fn().mockResolvedValue({ ok: true, message: "Cleared" });
    render(<AccountView activePipeline={0} applicationCount={0} email="test@example.com" memberSince="" name="Test"
        onClearDrafts={clear} onDeleteAccount={vi.fn()} onExport={vi.fn()} onPasswordChange={vi.fn()}
        onProfileSave={vi.fn()} onReturnToDashboard={vi.fn()} onSignOut={vi.fn()} />);
    await userEvent.click(screen.getByText("Clear import drafts"));
    await userEvent.click(screen.getByText("Cancel"));
    expect(clear).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText("Clear import drafts"));
    await userEvent.click(screen.getByText("Confirm clear drafts"));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toBe("Cleared");
});
