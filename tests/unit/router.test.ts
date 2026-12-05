import { describe, expect, it } from "vitest";
import { routeMessage, directRoute } from "@/agents/router";

describe("router (Auto mode)", () => {
  it("routes bug reports to Liana", () => expect(routeMessage("tolong fix error di login saya").agents[0]).toBe("liana"));
  it("routes design work to Misel", () => expect(routeMessage("desain UI dashboard yang minimalis").agents).toContain("misel"));
  it("routes API work to Bima", () => expect(routeMessage("buat REST API dengan database postgres").agents[0]).toBe("bima"));
  it("routes tests to Dimas and extracts URL", () => {
    const r = routeMessage("tolong test website https://example.com");
    expect(r.agents[0]).toBe("dimas");
    expect(r.url).toBe("https://example.com");
  });
  it("uses the full team for complete apps", () => expect(routeMessage("buatkan aplikasi lengkap toko online").intent).toBe("build_project"));
  it("direct route honours the picked agent", () => expect(directRoute("raka").agents).toEqual(["raka"]));
});
