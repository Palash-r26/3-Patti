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

  it("sets up a 4-player offline center table, requires boot modal, and uses aligned arena classes", () => {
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

    // Starts in BOOTING with Mandatory Base Boot modal and aligned arena classes
    expect(container.querySelector(".arena-table-art")).toBeTruthy();
    expect(container.querySelector(".pot-bet")).toBeTruthy();
    expect(container.querySelector(".arena-status-row")).toBeTruthy();
    expect(container.querySelectorAll(".seat-circle")).toHaveLength(4);
    const bootDialog = document.body.querySelector('[role="dialog"]');
    expect(bootDialog).toBeTruthy();
    expect(bootDialog?.className).not.toContain("[&>button]:hidden");
    expect(document.body.textContent).toContain("MANDATORY BASE BOOT");
    expect(document.body.textContent).toContain("Place it · ₹10");

    const placeAllBtn = Array.from(document.body.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("PLACE ALL BOOTS"),
    );
    expect(placeAllBtn).toBeTruthy();
    act(() => {
      placeAllBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });

    expect(container.textContent).toContain("₹40");
    expect(container.textContent).toContain("BLIND ₹10 · SEEN ₹20");

    const saved = localStorage.getItem("arena-offline-table-v1");
    expect(saved).toBeTruthy();
    const parsed = JSON.parse(saved!);
    expect(parsed.code).toBe("OFFLINE");
    expect(parsed.status).toBe("ACTIVE");

    const unblindBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("UNBLIND"),
    );
    expect(unblindBtn).toBeTruthy();
    act(() => {
      unblindBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.textContent).toContain("SEEN");
    expect(container.textContent).not.toContain("Undo");

    const sideshowBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("SIDESHOW"),
    );
    expect(sideshowBtn).toBeTruthy();
    expect((sideshowBtn as HTMLButtonElement).disabled).toBe(false);
    act(() => {
      sideshowBtn?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(document.body.textContent).toContain("REQUEST SIDESHOW");
    expect(document.body.querySelector('select[aria-label="Sideshow target player"]')).toBeTruthy();

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
