import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
import { invoke } from "@tauri-apps/api/core";
import { sendMessage, sendMessageWithAttachment, sendInteraction } from "./tauri";
beforeEach(() => vi.clearAllMocks());
describe("rich message IPC contract", () => {
  it("forwards sticker-only and reply messages", async () => {
    await sendMessage("account", "channel", "", "reply", ["123"]);
    expect(invoke).toHaveBeenCalledWith("send_message", { accountId: "account", channelId: "channel", content: "", replyTo: "reply", stickerIds: ["123"] });
  });
  it("includes stickers in binary attachment metadata", async () => {
    const bytes = new Uint8Array([1, 2]);
    await sendMessageWithAttachment("account", "channel", "caption", undefined, "file.png", undefined, bytes, ["123"]);
    const [command, sent, options] = vi.mocked(invoke).mock.calls[0];
    expect(command).toBe("send_attachment_bytes");
    expect(sent).toBe(bytes);
    const headers = options?.headers as Record<string, string>;
    expect(JSON.parse(decodeURIComponent(headers["x-organic-metadata"]))).toMatchObject({ stickerIds: ["123"], content: "caption", replyTo: null });
  });
  it("retains native attachment handles and V2 interaction flags", async () => {
    await sendMessageWithAttachment("account", "channel", "", undefined, "file.png", "handle", undefined, ["123"]);
    expect(invoke).toHaveBeenCalledWith("send_message_with_attachment", expect.objectContaining({ stickerIds: ["123"], fileHandle: "handle" }));
    await sendInteraction("account", "app", "channel", undefined, "message", "session", "button", 2, undefined, 32768);
    expect(invoke).toHaveBeenLastCalledWith("send_interaction", expect.objectContaining({ messageFlags: 32768, componentType: 2 }));
  });
});
