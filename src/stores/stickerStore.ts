import { create } from "zustand";
import type { DiscordSticker, DiscordStickerPack } from "@/types";
import { getGuildStickers, getStickerPacks } from "@/lib/tauri";

interface StickerState {
  guilds: Record<string, DiscordSticker[]>;
  packs: Record<string, DiscordStickerPack[]>;
  versions: Record<string, number>;
  hydrate: (accountId: string, guildId: string, stickers: DiscordSticker[]) => void;
  fetchGuild: (accountId: string, guildId: string) => Promise<void>;
  fetchPacks: (accountId: string) => Promise<void>;
}
const pending = new Map<string, Promise<void>>();
export const stickerKey = (accountId: string, guildId: string) => `${accountId}:${guildId}`;
export const useStickerStore = create<StickerState>((set, get) => ({
  guilds: {}, packs: {}, versions: {},
  hydrate: (accountId, guildId, stickers) => {
    const key = stickerKey(accountId, guildId);
    set((state) => ({ guilds: { ...state.guilds, [key]: stickers.map((sticker) => ({ ...sticker, guild_id: sticker.guild_id ?? guildId })) }, versions: { ...state.versions, [key]: (state.versions[key] ?? 0) + 1 } }));
  },
  fetchGuild: async (accountId, guildId) => {
    const key = stickerKey(accountId, guildId);
    if (get().guilds[key]) return;
    if (pending.has(key)) return pending.get(key);
    const version = get().versions[key] ?? 0;
    const promise = getGuildStickers(accountId, guildId).then((stickers) => {
      if ((get().versions[key] ?? 0) === version) get().hydrate(accountId, guildId, stickers);
    }).finally(() => pending.delete(key));
    pending.set(key, promise); return promise;
  },
  fetchPacks: async (accountId) => {
    if (get().packs[accountId]) return;
    const key = `packs:${accountId}`;
    if (pending.has(key)) return pending.get(key);
    const promise = getStickerPacks(accountId).then((result) => set((state) => ({ packs: { ...state.packs, [accountId]: result.sticker_packs } }))).finally(() => pending.delete(key));
    pending.set(key, promise); return promise;
  },
}));
