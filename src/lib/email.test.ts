import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { teamInviteEmail } = await import("./email");

const url = "https://thetripos.com/accept-invite/abc123";

describe("teamInviteEmail", () => {
  it("names the inviter, agency, role and link", () => {
    const m = teamInviteEmail({ agencyName: "Hilltop Trails", inviterName: "Kabir Rao", role: "STAFF", url });
    expect(m.subject).toBe("Kabir Rao invited you to join Hilltop Trails on tripOS");
    expect(m.text).toContain("Kabir Rao has invited you to join Hilltop Trails on tripOS as Staff.");
    expect(m.text).toContain(url);
    expect(m.html).toContain(`href="${url}"`);
    expect(m.html).toContain("Accept invite");
  });

  it("reads well without an inviter name", () => {
    const m = teamInviteEmail({ agencyName: "Hilltop Trails", inviterName: "  ", role: "VIEWER", url });
    expect(m.subject).toBe("You're invited to join Hilltop Trails on tripOS");
    expect(m.text).toContain("You've been invited to join Hilltop Trails on tripOS as a Viewer (read-only).");
  });

  it("escapes agency and inviter names in the HTML", () => {
    const m = teamInviteEmail({ agencyName: '<img src=x onerror="alert(1)">', inviterName: "<b>Eve</b>", role: "OWNER", url });
    expect(m.html).not.toContain("<img src=x");
    expect(m.html).not.toContain("<b>Eve</b>");
    expect(m.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
  });
});
