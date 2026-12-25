import { describe, expect, it } from "vitest";
import { shouldShowIncomingDmCall } from "./callState";

describe("shouldShowIncomingDmCall", () => {
  const channelId = "dm-channel";

  it("shows an incoming prompt when the local account is ringing", () => {
    expect(shouldShowIncomingDmCall({
      currentUserId: "user-local",
      ringingUserIds: ["user-local"],
    })).toBe(true);
  });

  it("does not treat an outgoing call's recipient as the caller", () => {
    expect(shouldShowIncomingDmCall({
      currentUserId: "user-local",
      ringingUserIds: ["user-remote"],
    })).toBe(false);
  });

  it("still shows an incoming prompt when the same DM is already active", () => {
    const activeDmCall = {
      currentUserId: "user-local",
      ringingUserIds: ["user-local"],
      activeCallChannelId: channelId,
      channelId,
    };
    expect(shouldShowIncomingDmCall(activeDmCall)).toBe(true);
  });
});
