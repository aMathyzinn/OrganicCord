import { useEffect, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Sticker } from "lucide-react";
import { useDiscordStore } from "@/stores/discordStore";
import { useStickerStore, stickerKey } from "@/stores/stickerStore";
import { StickerImage } from "./StickerRenderer";
import { stickerUnavailableReason } from "@/lib/stickers";
import type { DiscordSticker } from "@/types";

export function StickerPicker({ accountId, guildId, premiumType, canUseExternal, onSelect, disabled }: {
  accountId: string; guildId: string | null; premiumType?: number | null; canUseExternal: boolean; onSelect: (sticker: DiscordSticker) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState(guildId ?? "packs");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const guilds = useDiscordStore((state) => state.cache.guilds[accountId]);
  const guildStickers = useStickerStore((state) => state.guilds[stickerKey(accountId, source)]);
  useEffect(() => { setSource(guildId ?? "packs"); setOpen(false); setQuery(""); }, [accountId, guildId]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true); setError("");
    const store = useStickerStore.getState();
    const request = source === "packs" ? store.fetchPacks(accountId) : store.fetchGuild(accountId, source);
    request.catch(() => { if (!cancelled) setError("Não foi possível carregar os stickers."); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [accountId, source, open, retry]);
  const packs = useStickerStore((state) => state.packs[accountId]);
  const stickers = source === "packs" ? packs?.flatMap((pack) => pack.stickers) ?? [] : guildStickers ?? [];
  const filtered = stickers.filter((sticker) => `${sticker.name} ${sticker.tags ?? ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  return <Popover.Root open={open} onOpenChange={setOpen}>
    <Popover.Trigger asChild><button type="button" title="Stickers" aria-label="Stickers" disabled={disabled} style={{ background: "transparent", border: 0, color: "var(--text-muted)", padding: 6, cursor: "pointer" }}><Sticker size={20} /></button></Popover.Trigger>
    <Popover.Portal><Popover.Content side="top" align="end" sideOffset={10} style={{ zIndex: 100 }}>
      <div className="sticker-picker">
        <strong>Stickers</strong>
        <input autoFocus aria-label="Pesquisar stickers" placeholder="Pesquisar stickers" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select aria-label="Origem dos stickers" value={source} onChange={(event) => setSource(event.target.value)}>
          <option value="packs">Pacotes do Discord</option>
          {guilds?.map((guild) => <option key={guild.id} value={guild.id}>{guild.name}</option>)}
        </select>
        {loading ? <p role="status">Carregando stickers…</p> : error ? <div role="alert">{error} <button onClick={() => setRetry((value) => value + 1)}>Tentar novamente</button></div> : <>
          <div className="sticker-picker-grid">{filtered.map((sticker) => {
            const reason = stickerUnavailableReason(sticker, guildId, premiumType, canUseExternal);
            return <button key={sticker.id} title={reason ?? sticker.name} aria-label={reason ? `${sticker.name}: ${reason}` : sticker.name} disabled={Boolean(reason)} onClick={() => { onSelect(sticker); setOpen(false); }}><StickerImage sticker={sticker} preview /><small>{sticker.name}</small></button>;
          })}</div>
          {!filtered.length && <p>Nenhum sticker encontrado nesta origem.</p>}
        </>}
      </div>
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
