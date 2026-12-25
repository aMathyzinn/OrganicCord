import { describe, expect, it } from "vitest";
import type { DiscordMessage } from "@/types";
import { componentText, IS_COMPONENTS_V2, messageSummary, messageText, resolveComponentMedia, stickerUrl } from "./richMessages";
import { stickerUnavailableReason } from "./stickers";
import { getChannelPermissions, PERMISSIONS } from "./permissions";

const message = (patch: Partial<DiscordMessage>): DiscordMessage => ({ id: "123", content: "", channel_id: "456", author: { id: "789", username: "test", discriminator: "0", avatar: null }, timestamp: "2026-10-21T12:00:00Z", edited_timestamp: null, attachments: [], embeds: [], ...patch });

describe("rich message content", () => {
  it("extracts ordered text from nested V2 layouts instead of legacy content", () => {
    const item = message({ flags: IS_COMPONENTS_V2, content: "stale", components: [{ type: 17, components: [{ type: 10, content: "# Header" }, { type: 9, components: [{ type: 10, content: "**body** <:wave:123>" }], accessory: { type: 11, media: { url: "https://example.com/image.png" } } }] }] });
    expect(messageText(item)).toBe("# Header\n**body** <:wave:123>");
    expect(messageSummary(item)).not.toContain("sem texto");
    expect(messageText(message({ content: "legacy", components: [{ type: 1 }] }))).toBe("legacy");
  });
  it("provides meaningful previews for stickers, files and unknown components", () => {
    expect(messageSummary(message({ sticker_items: [{ id: "123", name: "Wave", format_type: 1 }] }))).toBe("[Sticker: Wave]");
    expect(messageSummary(message({ components: [{ type: 99 }] }))).toBe("[Mensagem com componentes]");
    expect(messageSummary(message({ embeds: [{ title: "News" }] }))).toBe("News");
  });
  it("bounds recursive content extraction", () => {
    const tree = { type: 17, components: [] as { type: number; components?: unknown[] }[] };
    tree.components.push(tree);
    expect(componentText([tree as never])).toBe("");
  });
  it("does not reveal container spoilers in notification previews", () => {
    const item = message({ flags: IS_COMPONENTS_V2, components: [{ type: 17, spoiler: true, components: [{ type: 10, content: "private text" }] }] });
    expect(messageSummary(item)).toBe("[Spoiler]");
    expect(messageText(item)).toBe("private text");
  });
  it("resolves attachment references and preserves signed media URLs", () => {
    const attachment = { id: "123", filename: "photo.png", size: 20, url: "https://cdn.discordapp.com/photo?ex=1&hm=sig", proxy_url: "https://media.discordapp.net/photo?ex=1&hm=sig" };
    expect(resolveComponentMedia({ url: "attachment://photo.png" }, [attachment])).toMatchObject({ url: attachment.url, proxy_url: attachment.proxy_url });
    expect(resolveComponentMedia({ url: "javascript:alert(1)" })).toBeUndefined();
    expect(resolveComponentMedia({ url: "attachment://missing.png" })).toBeUndefined();
    expect(resolveComponentMedia({ url: "https://example.com/file", attachment_id: "123" }, [attachment])?.url).toBe(attachment.url);
  });
  it("uses the correct URLs for every sticker format", () => {
    const sticker = { id: "123", name: "wave" };
    expect(stickerUrl({ ...sticker, format_type: 1 })).toBe("https://cdn.discordapp.com/stickers/123.png");
    expect(stickerUrl({ ...sticker, format_type: 2 })).toBe("https://cdn.discordapp.com/stickers/123.png");
    expect(stickerUrl({ ...sticker, format_type: 3 })).toBe("https://cdn.discordapp.com/stickers/123.json");
    expect(stickerUrl({ ...sticker, format_type: 4 })).toBe("https://media.discordapp.net/stickers/123.gif");
    expect(stickerUrl({ ...sticker, format_type: 99 })).toBeUndefined();
    expect(stickerUrl({ ...sticker, id: "../secret", format_type: 1 })).toBeUndefined();
  });
});

describe("sticker availability", () => {
  const sticker = { id: "123", name: "wave", format_type: 1, type: 2, guild_id: "guild" };
  it("allows guild stickers locally without Nitro and external ones with Nitro Basic", () => {
    expect(stickerUnavailableReason(sticker, "guild", 0, false)).toBeUndefined();
    expect(stickerUnavailableReason(sticker, "other", 0, true)).toContain("Nitro");
    expect(stickerUnavailableReason(sticker, "other", 3, true)).toBeUndefined();
    expect(stickerUnavailableReason(sticker, null, 2, true)).toBeUndefined();
    expect(stickerUnavailableReason(sticker, "other", 2, false)).toContain("canal");
    expect(stickerUnavailableReason({ ...sticker, available: false }, "guild", 2, true)).toContain("indisponível");
    expect(stickerUnavailableReason({ ...sticker, type: 1 }, "other", 0, false)).toBeUndefined();
  });
  it("honors external sticker channel overwrites", () => {
    const guild = { id: "guild", name: "Test", icon: null, owner: false, permissions: (PERMISSIONS.VIEW_CHANNEL | PERMISSIONS.SEND_MESSAGES | PERMISSIONS.USE_EXTERNAL_STICKERS).toString() };
    expect(getChannelPermissions("guild", [guild]).canUseExternalStickers).toBe(true);
    expect(getChannelPermissions("guild", [guild], false, { channel: { permission_overwrites: [{ id: "guild", overwrite_type: 0, allow: "0", deny: PERMISSIONS.USE_EXTERNAL_STICKERS.toString() }] } as never }).canUseExternalStickers).toBe(false);
  });
});
