import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/tauri", () => ({ getGuildStickers: vi.fn(), getStickerPacks: vi.fn() }));
import * as api from "@/lib/tauri";
import { useStickerStore } from "./stickerStore";

const sticker = { id: "123", name: "Wave", type: 2, format_type: 1 };
beforeEach(() => { vi.clearAllMocks(); useStickerStore.setState({ guilds: {}, packs: {}, versions: {} }); });
describe("sticker catalogs", () => {
  it("deduplicates concurrent requests and isolates accounts", async () => {
    vi.mocked(api.getGuildStickers).mockResolvedValue([sticker]);
    await Promise.all([useStickerStore.getState().fetchGuild("a", "g"), useStickerStore.getState().fetchGuild("a", "g")]);
    expect(api.getGuildStickers).toHaveBeenCalledTimes(1);
    expect(useStickerStore.getState().guilds["a:g"]).toEqual([{ ...sticker, guild_id: "g" }]);
    expect(useStickerStore.getState().guilds["b:g"]).toBeUndefined();
  });
  it("does not overwrite newer gateway updates with an older request", async () => {
    let complete!: (items: typeof sticker[]) => void;
    vi.mocked(api.getGuildStickers).mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    const pending = useStickerStore.getState().fetchGuild("a", "g");
    useStickerStore.getState().hydrate("a", "g", []);
    complete([sticker]); await pending;
    expect(useStickerStore.getState().guilds["a:g"]).toEqual([]);
  });
  it("allows retry after a failed fetch", async () => {
    vi.mocked(api.getStickerPacks).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ sticker_packs: [] });
    await expect(useStickerStore.getState().fetchPacks("a")).rejects.toThrow("offline");
    await useStickerStore.getState().fetchPacks("a");
    expect(api.getStickerPacks).toHaveBeenCalledTimes(2);
  });
});
