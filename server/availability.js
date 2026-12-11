export function registrationDeadline(event) {
  const starts = new Date(event.start).getTime();
  const closes = new Date(event.closes).getTime();
  return Number.isFinite(starts) ? Math.min(starts, closes) : closes;
}

export function registrationReason(event, remaining, now = new Date()) {
  if (event.status === "cancelled") return "This event has been cancelled.";
  if (event.status !== "published") return "Registration is unavailable.";
  if (event.closed) return "Registration is closed.";
  if (Number(now) >= registrationDeadline(event)) return "Registration has ended.";
  if (now < new Date(event.opens)) return "Registration opens soon.";
  if (!remaining) return "This event is sold out.";
  return "";
}

export function availability(event, now = new Date()) {
  const tickets = event.tickets.map((ticket) => ({
    ...ticket,
    remaining: Math.max(
      0,
      Math.min(ticket.capacity - (event.ticketCounts?.[ticket.id] || 0), event.capacity - event.count),
    ),
  }));
  const remaining = Math.max(
    0,
    Math.min(
      event.capacity - event.count,
      event.tickets.reduce(
        (sum, ticket) => sum + Math.max(0, ticket.capacity - (event.ticketCounts?.[ticket.id] || 0)),
        0,
      ),
    ),
  );
  return { tickets, remaining, reason: registrationReason(event, remaining, now) };
}
