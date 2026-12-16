# src/components

- The appointment card is SessionDetailSheet only: its tabs keep money (Meeting & payment) apart from lifecycle actions (Appointment) and group attendance (Attendance, group meetings only), and closing a meeting goes through completionRoute in src/lib/meetingCard.ts, which never returns a route that records a new payment — so completion and payment cannot be coupled again by accident.
- Registering money from the card reuses IncomeConfirmationDialog (preselectAppointmentId); do not add a second payment form, so allocations, expected payments and invoices keep one write path.
- Cancelling from the card goes through cancellationRule in src/lib/meetingCard.ts (who cancelled + notice threshold decide charge: never or ask) and saves a stable reason code via the existing useCancelAppointment; do not add a second cancel path, so charge rules stay in one tested place.
