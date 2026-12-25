import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Reply, Trash2, Pin, User, Edit, SmilePlus } from "lucide-react";
import { toast } from "@/components/ui/Toast";
import { useProfileStore } from "@/stores/profileStore";

interface MessageContextMenuProps {
  x: number;
  y: number;
  messageId: string;
  content: string;
  isOwn: boolean;
  authorId?: string;
  onReply: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  isPinned?: boolean;
  onPin?: () => void;
  onUnpin?: () => void;
  onReact?: () => void;
  onClose: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Continue to the WebView-compatible fallback.
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  Object.assign(textarea.style, {
    position: "fixed",
    top: "0",
    left: "0",
    opacity: "0",
  });
  document.body.appendChild(textarea);
  try {
    textarea.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}

export function MessageContextMenu({
  x,
  y,
  messageId,
  content,
  isOwn,
  authorId,
  onReply,
  onEdit,
  onDelete,
  isPinned,
  onPin,
  onUnpin,
  onReact,
  onClose,
}: MessageContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const { openProfile } = useProfileStore();
  const [position, setPosition] = useState({ x, y });

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;

    const bounds = menu.getBoundingClientRect();
    setPosition({
      x: Math.max(8, Math.min(x, window.innerWidth - bounds.width - 8)),
      y: Math.max(8, Math.min(y, window.innerHeight - bounds.height - 8)),
    });
  }, [x, y]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    // Delay to avoid the same right-click closing immediately
    const timer = setTimeout(() => {
      document.addEventListener("mousedown", handleClick);
      document.addEventListener("keydown", handleKey);
    }, 10);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const handleCopy = async () => {
    const copied = await copyText(content);
    if (copied) toast.success("Mensagem copiada");
    else toast.error("Não foi possível copiar a mensagem");
    onClose();
  };

  const handleCopyId = async () => {
    const copied = await copyText(messageId);
    if (copied) toast.success("ID da mensagem copiado");
    else toast.error("Não foi possível copiar o ID da mensagem");
    onClose();
  };

  const handleReply = () => {
    onReply();
    onClose();
  };

  const handleEdit = () => {
    if (onEdit) {
      onEdit();
      onClose();
    }
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete();
      onClose();
    }
  };

  const handlePin = () => {
    if (isPinned && onUnpin) onUnpin();
    else if (!isPinned && onPin) onPin();
    onClose();
  };

  const handleViewProfile = () => {
    if (authorId) openProfile(authorId);
    onClose();
  };

  const handleReact = () => {
    onReact?.();
    onClose();
  };

  const menuStyle: React.CSSProperties = {
    position: "fixed",
    top: position.y,
    left: position.x,
    zIndex: 10001,
    background: "var(--bg-float)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
    boxShadow: "var(--shadow-lg)",
    minWidth: 180,
    maxWidth: "calc(100vw - 16px)",
    maxHeight: "calc(100vh - 16px)",
    overflowY: "auto",
    padding: "4px 0",
    userSelect: "none",
    animation: "fadeIn 80ms ease-out",
  };

  return createPortal(
    <div ref={menuRef} role="menu" aria-label="Ações da mensagem" style={menuStyle}>
      <ContextMenuItem
        icon={<Reply size={14} />}
        label="Responder"
        onClick={handleReply}
      />
      {authorId && (
        <ContextMenuItem
          icon={<User size={14} />}
          label="Ver Perfil"
          onClick={handleViewProfile}
        />
      )}
      <ContextMenuItem
        icon={<Copy size={14} />}
        label="Copiar texto"
        onClick={handleCopy}
      />
      <ContextMenuItem
        icon={<Copy size={14} />}
        label="Copiar ID da mensagem"
        onClick={handleCopyId}
      />
      {onReact && (
        <ContextMenuItem
          icon={<SmilePlus size={14} />}
          label="Adicionar reação"
          onClick={handleReact}
        />
      )}

      {isOwn && onEdit && (
        <ContextMenuItem
          icon={<Edit size={14} />}
          label="Editar Mensagem"
          onClick={handleEdit}
        />
      )}

      {/* Divider */}
      <div style={{ height: 1, background: "var(--border-subtle)", margin: "4px 0" }} />

      {(onPin || onUnpin) && (
        <ContextMenuItem
          icon={<Pin size={14} />}
          label={isPinned ? "Desfixar Mensagem" : "Fixar Mensagem"}
          onClick={handlePin}
        />
      )}

      {isOwn && onDelete && (
        <ContextMenuItem
          icon={<Trash2 size={14} />}
          label="Excluir mensagem"
          danger
          onClick={handleDelete}
        />
      )}
    </div>,
    document.body,
  );
}

function ContextMenuItem({
  icon,
  label,
  danger,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      role="menuitem"
      className={danger ? "hover-danger-bg" : "hover-bg-accent"}
      style={{
        width: "100%",
        background: "transparent",
        border: "none",
        padding: "6px 12px",
        textAlign: "left",
        fontSize: 13,
        color: danger ? "var(--text-danger)" : "var(--text-normal)",
        cursor: "pointer",
        transition: "background 80ms",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span style={{ flexShrink: 0, display: "flex", color: danger ? "var(--text-danger)" : "var(--text-muted)" }}>
        {icon}
      </span>
      {label}
    </button>
  );
}
