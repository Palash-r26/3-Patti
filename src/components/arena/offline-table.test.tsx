import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OfflineTable } from "./offline-table";

describe("OfflineTable center-table mode", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
  });

  it("sets up a 4-player offline center table, plays turns locally, and persists state", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root: Root = createRoot(container);

    act(() => {
      root.render(<OfflineTable />);
    });

    expect(container.textContent).toContain("OFFLINE CENTER TABLE");
    expect(container.textContent).toContain("PLAYERS (4/8)");
    expect(container.querySelector(".brand-title")?.textContent).toBe("PATTI HOUSE");

    const form = container.querySelector("form");
    expect(form).toBeTruthy();

    act(() => {
      form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(container.textContent).toContain("CENTER TABLE");
    expect(container.textContent).toContain("NOW PLAYING");
    expect(container.querySelectorAll(".seat-circle")).toHaveLength(4);
    expect(container.textContent).toContain("TOTAL POT");
    expect(container.textContent).toContain("₹40");

    const saved = localStorage.getItem("arena-offline-table-v1");
    expect(saved).toBeTruthy();
    expect(JSON.parse(saved!).code).toBe("OFFLINE");

    const unblindBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("UNBLIND"),
    );
    expect(unblindBtn).toBeTruthy();
    act(() => {
      unblindBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("SEEN");

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
