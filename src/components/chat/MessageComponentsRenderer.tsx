import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { useNavigationStore } from "@/stores/navigationStore";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { toast } from "@/components/ui/Toast";

import type { DiscordMessage, DiscordMessageComponent } from "@/types";
import { MessageContent } from "./MessageContent";
import { ComponentMedia, ComponentSpoiler } from "./ComponentMedia";
import "./richMessages.css";
import { useDiscordStore } from "@/stores/discordStore";
import { useExternalLinkStore } from "@/stores/externalLinkStore";
import { sendInteraction } from "@/lib/tauri";

interface ComponentProps {
  components: DiscordMessageComponent[];
  message: DiscordMessage;
}

export function MessageComponentsRenderer({ components, message }: ComponentProps) {
  if (!components || components.length === 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
      {components.slice(0, 40).map((comp, index) => <ComponentNode key={`${comp.id ?? index}:${comp.type}`} comp={comp} message={message} depth={0} />)}
    </div>
  );
}

function ComponentNode({ comp, message, depth }: { comp: DiscordMessageComponent; message: DiscordMessage; depth: number }) {
  if (depth > 12) return <span className="message-component-fallback">Conteúdo muito aninhado</span>;
  const children = comp.components?.slice(0, 40).map((child, index) => (
    <ComponentNode key={`${child.id ?? index}:${child.type}`} comp={child} message={message} depth={depth + 1} />
  ));
  switch (comp.type) {
    case 1:
      return <div className="message-component-row">{children}</div>;
    case 2: case 3: case 5: case 6: case 7: case 8:
      return <MessageComponentItem comp={comp} message={message} />;
    case 9:
      return (
        <div className="message-component-section">
          <div className="message-component-text">{children}</div>
          {comp.accessory && <ComponentNode comp={comp.accessory} message={message} depth={depth + 1} />}
        </div>
      );
    case 10:
      return <div className="message-component-text"><MessageContent content={comp.content ?? ""} /></div>;
    case 11:
      return (
        <ComponentSpoiler hidden={comp.spoiler}>
          <ComponentMedia media={comp.media} message={message} description={comp.description} thumbnail />
        </ComponentSpoiler>
      );
    case 12:
      return (
        <div className="message-component-gallery">
          {comp.items?.slice(0, 10).map((item, index) => (
            <ComponentSpoiler key={index} hidden={item.spoiler}>
              <ComponentMedia media={item.media} message={message} description={item.description} />
            </ComponentSpoiler>
          ))}
        </div>
      );
    case 13:
      return (
        <ComponentSpoiler hidden={comp.spoiler}>
          <ComponentMedia media={comp.file} message={message} name={comp.name || comp.file?.url.split("/").pop()} file />
        </ComponentSpoiler>
      );
    case 14:
      return (
        <div className="message-component-separator" style={{ paddingBlock: comp.spacing === 2 ? 12 : 4 }}>
          {comp.divider !== false && <hr />}
        </div>
      );
    case 17: {
      const accent = comp.accent_color != null
        ? `#${Math.max(0, Math.min(0xffffff, comp.accent_color)).toString(16).padStart(6, "0")}`
        : undefined;
      return (
        <ComponentSpoiler hidden={comp.spoiler}>
          <div className="message-component-container" style={accent ? { borderLeft: `4px solid ${accent}` } : undefined}>
            {children}
          </div>
        </ComponentSpoiler>
      );
    }
    default:
      return <span className="message-component-fallback">Componente ainda não suportado (tipo {comp.type})</span>;
  }
}

function MessageComponentItem({ comp, message }: { comp: DiscordMessageComponent; message: DiscordMessage }) {
  const [hovered, setHovered] = useState(false);

  if (comp.type === 2) {
    // Button
    const isLink = comp.style === 5;
    const unavailable = comp.disabled || comp.style === 6;
    const isPrimary = comp.style === 1;
    const isSuccess = comp.style === 3;
    const isDanger = comp.style === 4;
    
    const baseBg = isPrimary ? "#5865f2" : isSuccess ? "#248046" : isDanger ? "#da373c" : "#4e5058";
    const hoverBg = isPrimary ? "#4752c4" : isSuccess ? "#1a6334" : isDanger ? "#a12828" : "#6d6f78";

    // Detect internal Discord links
    let isInternalLink = false;
    let internalChannelId = "";
    if (isLink && comp.url) {
      try {
        const url = new URL(comp.url);
        const match = url.pathname.match(/^\/channels\/(\d+|@me)\/(\d+)(?:\/|$)/);
        if (url.protocol === "https:" && ["discord.com", "www.discord.com", "canary.discord.com", "ptb.discord.com"].includes(url.hostname) && match) {
          isInternalLink = true;
          internalChannelId = match[2];
        }
      } catch { /* Invalid links are handled by the existing external-link dialog. */ }
    }

    const content = (
      <button
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          background: hovered && !unavailable ? hoverBg : baseBg,
          color: "white",
          border: "none",
          borderRadius: "var(--radius-sm)",
          padding: "6px 16px",
          fontSize: 14,
          fontWeight: 500,
          cursor: !unavailable ? "pointer" : "not-allowed",
          opacity: unavailable ? 0.5 : 1,
          textDecoration: "none",
          fontFamily: "inherit",
          minHeight: 32,
          transition: "background 0.1s ease-in-out",
        }}
        onClick={async (e) => {
          if (isLink && comp.url && !isInternalLink) {
            e.preventDefault();
            useExternalLinkStore.getState().openExternalLink(comp.url);
          } else if (isInternalLink) {
            e.preventDefault();
            useNavigationStore.getState().setActiveChannel(internalChannelId);
          } else if (!isLink) {
            e.preventDefault();
            const activeAccount = useNavigationStore.getState().activeAccountId;
            const activeChannel = message.channel_id ?? useNavigationStore.getState().activeChannelId;
            const activeGuild = message.guild_id ?? useNavigationStore.getState().activeGuildId;
            
            if (!activeAccount || !activeChannel) return;
            const sessionId = useDiscordStore.getState().cache.session_ids[activeAccount];
            if (!sessionId) {
              toast.error("Erro: Sessão não encontrada. Tente reconectar.");
              return;
            }
            try {
              await sendInteraction(
                activeAccount,
                message.application_id ?? message.author.id,
                activeChannel,
                activeGuild ?? undefined,
                message.id,
                sessionId,
                comp.custom_id ?? "",
                2, // component_type: button
                undefined,
                message.flags,
              );
              toast.success("Interação enviada com sucesso!");
            } catch (err: unknown) {
              toast.error(err instanceof Error ? err.message : String(err));
            }
          }
        }}
        disabled={Boolean(unavailable)}
      >
        {comp.emoji?.id ? (
          <img
            src={`https://cdn.discordapp.com/emojis/${comp.emoji.id}.${comp.emoji.animated ? "gif" : "webp"}?size=16`}
            alt={comp.emoji.name ?? "emoji"}
            style={{ width: 16, height: 16, objectFit: "contain" }}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        ) : comp.emoji?.name ? <span>{comp.emoji.name}</span> : null}
        {comp.label && <span>{comp.label}</span>}
        {comp.style === 6 && <span>Ver produto no Discord</span>}
        {isLink && !isInternalLink && <ExternalLink size={14} style={{ opacity: 0.8 }} />}
      </button>
    );

    return content;
  }

  if (comp.type === 3 || comp.type === 5 || comp.type === 6 || comp.type === 7 || comp.type === 8) {
    // Select Menu
    return (
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild disabled={comp.disabled}>
          <button
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            style={{
              background: "var(--bg-tertiary)",
              border: `1px solid ${hovered && !comp.disabled ? "var(--interactive-hover)" : "var(--border-subtle)"}`,
              borderRadius: "var(--radius-sm)",
              padding: "8px 12px",
              color: "var(--text-normal)",
              fontSize: 14,
              cursor: comp.disabled ? "not-allowed" : "pointer",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              width: "100%",
              maxWidth: 400,
              opacity: comp.disabled ? 0.5 : 1,
              transition: "border-color 0.1s",
              outline: "none",
            }}
          >
            <span style={{ color: comp.placeholder ? "var(--text-muted)" : "inherit", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {comp.placeholder || "Escolha uma opção..."}
            </span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginLeft: 8 }}>
              <polyline points="6 9 12 15 18 9"></polyline>
            </svg>
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content
            style={{
              minWidth: 300,
              maxWidth: 400,
              background: "var(--bg-floating)",
              border: "1px solid var(--border-subtle)",
              borderRadius: "var(--radius-md)",
              padding: 6,
              boxShadow: "var(--shadow-lg)",
              zIndex: 1000,
              maxHeight: 300,
              overflowY: "auto",
            }}
          >
            {comp.options?.map((opt, i) => (
              <DropdownMenu.Item
                key={i}
                onSelect={async () => {
                  const activeAccount = useNavigationStore.getState().activeAccountId;
                  const activeChannel = message.channel_id ?? useNavigationStore.getState().activeChannelId;
                  const activeGuild = message.guild_id ?? useNavigationStore.getState().activeGuildId;
                  
                  if (!activeAccount || !activeChannel) return;
                  const sessionId = useDiscordStore.getState().cache.session_ids[activeAccount];
                  if (!sessionId) {
                    toast.error("Erro: Sessão não encontrada. Tente reconectar.");
                    return;
                  }
                  try {
                    await sendInteraction(
                      activeAccount,
                      message.application_id ?? message.author.id,
                      activeChannel,
                      activeGuild ?? undefined,
                      message.id,
                      sessionId,
                      comp.custom_id ?? "",
                      comp.type, // usually 3 for String Select
                      [opt.value],
                      message.flags,
                    );
                    toast.success("Opção enviada com sucesso!");
                  } catch (err: unknown) {
                    toast.error(err instanceof Error ? err.message : String(err));
                  }
                }}
                style={{
                  padding: "8px 12px",
                  borderRadius: "var(--radius-sm)",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 14,
                  color: "var(--text-normal)",
                  outline: "none",
                }}
                className="hover-bg-modifier-selected"
              >
                {opt.emoji && (
                  <img
                    src={opt.emoji.id ? `https://cdn.discordapp.com/emojis/${opt.emoji.id}.${opt.emoji.animated ? "gif" : "webp"}?size=16` : undefined}
                    alt={opt.emoji.name ?? "emoji"}
                    style={{ width: 16, height: 16, objectFit: "contain" }}
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
                  />
                )}
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontWeight: 500 }}>{opt.label}</span>
                  {opt.description && (
                    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>{opt.description}</span>
                  )}
                </div>
              </DropdownMenu.Item>
            ))}
            
            {(!comp.options || comp.options.length === 0) && (
              <div style={{ padding: "8px 12px", color: "var(--text-muted)", fontSize: 13, textAlign: "center" }}>
                Opções não renderizadas (Select Dinâmico)
              </div>
            )}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    );
  }

  return null;
}
