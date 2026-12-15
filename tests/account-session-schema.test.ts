import { describe, expect, it } from "vitest";
import {
  SESSION_END_REASONS,
  SESSION_STATES,
  sessionsResponseSchema,
} from "@/lib/accounts/detail-types";

const session = {
  id: "s1",
  room: "ss_s1",
  course: { id: "c1", code: "PHY101", name: { ar: "فيزياء", en: "Physics" } },
  chapterNumber: 2,
  kind: "student",
  issuedAt: "2026-12-01T10:00:00.000Z",
  endedAt: "2026-12-01T10:20:00.000Z",
  endReason: "no_heartbeat",
  countedSeconds: 1140,
  liveAnswersUsed: 3,
  state: "closed",
};
const page = (override: object) => ({ sessions: [{ ...session, ...override }], total: 1, limit: 10, offset: 0 });

describe("sessionsResponseSchema", () => {
  it("reads counted seconds and Live answers used", () => {
    const parsed = sessionsResponseSchema.parse(page({}));
    expect(parsed.sessions[0]).toMatchObject({ countedSeconds: 1140, liveAnswersUsed: 3, room: "ss_s1" });
    expect(parsed.sessions[0]).not.toHaveProperty("connectedSeconds");
    expect(parsed.sessions[0]).not.toHaveProperty("firstJoinedAt");
    expect(parsed.sessions[0]).not.toHaveProperty("grantedSeconds");
  });

  it("accepts every state and end reason the backend sends", () => {
    for (const state of SESSION_STATES) {
      expect(sessionsResponseSchema.safeParse(page({ state })).success, state).toBe(true);
    }
    for (const endReason of [...SESSION_END_REASONS, null]) {
      expect(sessionsResponseSchema.safeParse(page({ endReason })).success, String(endReason)).toBe(true);
    }
  });

  it("rejects the retired state and end reason", () => {
    expect(sessionsResponseSchema.safeParse(page({ state: "held" })).success).toBe(false);
    expect(sessionsResponseSchema.safeParse(page({ endReason: "no_leave_event" })).success).toBe(false);
  });

  it("rejects a Session without counted seconds", () => {
    const rest: Partial<typeof session> = { ...session };
    delete rest.countedSeconds;
    expect(sessionsResponseSchema.safeParse({ sessions: [rest], total: 1, limit: 10, offset: 0 }).success).toBe(false);
  });
});
