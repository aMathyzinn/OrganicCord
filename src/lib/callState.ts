interface IncomingDmCallDecision {
  currentUserId: string | null | undefined;
  ringingUserIds: readonly string[];
}

/**
 * Discord marks the receiving account in `ringing`. The active UI channel is
 * not a reliable direction signal: the user may already be connecting to this DM.
 */
export function shouldShowIncomingDmCall({
  currentUserId,
  ringingUserIds,
}: IncomingDmCallDecision): boolean {
  return Boolean(currentUserId && ringingUserIds.includes(currentUserId));
}
