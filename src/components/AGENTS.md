# src/components

- The appointment card is SessionDetailSheet only: Meeting section (lifecycle actions) and Payment section (money actions) stay separate, and closing a meeting goes through completionRoute in src/lib/meetingCard.ts, which never returns a route that records a new payment — so completion and payment cannot be coupled again by accident.
- Registering money from the card reuses IncomeConfirmationDialog (preselectAppointmentId); do not add a second payment form, so allocations, expected payments and invoices keep one write path.
