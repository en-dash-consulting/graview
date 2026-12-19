/** How a badge says a count: past 99, "99+". */
export const badgeCount = (count: number): string =>
  count > 99 ? "99+" : String(count);

/** A host's unread count as drawn: a whole number, and none where it hands none, or something that is not one. */
export const unreadOf = (
  notifications: { readonly unread?: number } | undefined,
): number => {
  const unread = Math.trunc(notifications?.unread ?? 0);
  return unread > 0 && Number.isFinite(unread) ? unread : 0;
};
