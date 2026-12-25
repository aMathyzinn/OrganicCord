import type { DiscordSticker } from "@/types";

export function stickerUnavailableReason(sticker: DiscordSticker, guildId: string | null, premiumType: number | null | undefined, canUseExternal: boolean): string | undefined {
  if (sticker.available === false) return "Este sticker está indisponível no servidor de origem.";
  const external = sticker.type === 2 && sticker.guild_id !== guildId;
  if (external && (premiumType === 0 || premiumType === 1)) return "É necessário Discord Nitro ou Nitro Basic para usar este sticker fora do servidor de origem.";
  if (external && guildId && !canUseExternal) return "Este canal não permite stickers externos.";
  return undefined;
}
