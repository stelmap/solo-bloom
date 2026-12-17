# src/lib

- Generic public booking duration is profiles.default_duration (lib/bookingDuration); booking_availability.session_duration_minutes is only a mirror synced by syncBookingDuration, and buffer_minutes is a separate break — so calendar default, label, slots and requests cannot drift apart.
- The break between sessions is edited in Calendar Settings and written to booking_availability.buffer_minutes only when the owner changed it (syncBookingBreak touches that one column), so differing saved breaks, custom hours and intervals are never flattened by an unrelated save.
- Agreement starters are identified by starterKey + documentLanguage inside the version content JSON (lib/agreementStarters), never by name; system details are filled into the client's draft only (lib/agreementPrefill), so templates stay reusable and free of personal data.
