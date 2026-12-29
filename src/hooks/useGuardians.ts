import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoWriteGuard } from "@/hooks/useDemoWorkspace";
import { fetchAllPages } from "@/lib/fetchAllPages";
import { CHILD_UI_ENABLED } from "@/lib/featureVisibility";
import {
  newLinkPermissions, type GuardianContact, type GuardianLink, type GuardianPermissions, type GuardianRelationship,
} from "@/lib/childGuardians";

/**
 * CHILD-01/02 data access. Guardian contacts live in their own tables and are read only here:
 * no reminder, email, invoice or booking code reads them, so nothing is sent to a guardian yet.
 */
const db = supabase as any;
const CONTACT = "id, full_name, email, phone, communication_language, notes, archived_at";
const LINK = `id, client_id, guardian_id, relationship, relationship_other, is_primary, is_payer, receives_reminders, is_verified_representative, verified_at, verified_note, archived_at, archive_reason, parent_meeting_every, parent_meeting_since, parent_meeting_joint, guardian:guardian_contacts(${CONTACT})`;

/** Every link of the practice (active and archived): one read feeds the list, the cards and the child's card. */
export function useGuardianLinks(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["guardian-links", user?.id],
    enabled: !!user && enabled && CHILD_UI_ENABLED,
    staleTime: 60_000,
    queryFn: () => fetchAllPages<GuardianLink>((from, to) =>
      db.from("client_guardians").select(LINK).order("created_at").order("id").range(from, to)),
  });
}

export function useGuardianContacts(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["guardian-contacts", user?.id],
    enabled: !!user && enabled && CHILD_UI_ENABLED,
    staleTime: 60_000,
    queryFn: () => fetchAllPages<GuardianContact>((from, to) =>
      db.from("guardian_contacts").select(CONTACT).order("full_name").order("id").range(from, to)),
  });
}

export interface ContactFields { full_name: string; email: string; phone: string; communication_language: string | null; notes: string }
export interface LinkFields extends Partial<GuardianPermissions> { relationship: GuardianRelationship; relationship_other?: string; verified_note?: string; parent_meeting_every?: number | null; parent_meeting_since?: string | null; parent_meeting_joint?: boolean }

const contactRow = (c: ContactFields) => ({
  full_name: c.full_name.trim(), email: c.email.trim() || null, phone: c.phone.trim() || null,
  communication_language: c.communication_language || null, notes: c.notes.trim() || null,
});
const linkRow = (l: LinkFields) => ({
  relationship: l.relationship,
  relationship_other: l.relationship === "other" ? (l.relationship_other?.trim() || null) : null,
  ...newLinkPermissions(l.relationship, l),
  verified_note: l.is_verified_representative ? (l.verified_note?.trim() || null) : null,
  // CHILD-07: written only when the form carries it, so other callers never switch a reminder off.
  ...(l.parent_meeting_every === undefined ? {} : {
    parent_meeting_every: l.parent_meeting_every,
    parent_meeting_since: l.parent_meeting_every ? (l.parent_meeting_since || null) : null,
    parent_meeting_joint: !!l.parent_meeting_every && !!l.parent_meeting_joint,
  }),
});

/** At most one primary contact per child: release the current one before another takes the place. */
async function releasePrimary(clientId: string, exceptLinkId?: string) {
  let q = db.from("client_guardians").update({ is_primary: false }).eq("client_id", clientId).eq("is_primary", true).is("archived_at", null);
  if (exceptLinkId) q = q.neq("id", exceptLinkId);
  const { error } = await q;
  if (error) throw error;
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => { qc.invalidateQueries({ queryKey: ["guardian-links"] }); qc.invalidateQueries({ queryKey: ["guardian-contacts"] }); };
}

/** Links a new contact, or an existing one chosen explicitly (never matched by email or phone). */
export function useAddGuardian() {
  const { user } = useAuth();
  const assertCanWrite = useDemoWriteGuard();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { clientId: string; guardianId?: string; contact?: ContactFields; link: LinkFields }) => {
      assertCanWrite();
      let guardianId = v.guardianId;
      let created = false;
      if (!guardianId) {
        const { data, error } = await db.from("guardian_contacts").insert({ ...contactRow(v.contact!), user_id: user!.id }).select("id").single();
        if (error) throw error;
        guardianId = data.id; created = true;
      }
      try {
        const row = linkRow(v.link);
        if (row.is_primary) await releasePrimary(v.clientId);
        const { error } = await db.from("client_guardians").insert({ ...row, user_id: user!.id, client_id: v.clientId, guardian_id: guardianId });
        if (error) throw error;
      } catch (e) {
        // do not leave a contact that belongs to no child
        if (created) await db.from("guardian_contacts").delete().eq("id", guardianId);
        throw e;
      }
    },
    onSettled: invalidate,
  });
}

export function useUpdateGuardian() {
  const assertCanWrite = useDemoWriteGuard();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { linkId: string; clientId: string; guardianId: string; contact: ContactFields; link: LinkFields }) => {
      assertCanWrite();
      const c = await db.from("guardian_contacts").update(contactRow(v.contact)).eq("id", v.guardianId);
      if (c.error) throw c.error;
      const row = linkRow(v.link);
      if (row.is_primary) await releasePrimary(v.clientId, v.linkId);
      const l = await db.from("client_guardians").update(row).eq("id", v.linkId);
      if (l.error) throw l.error;
    },
    onSettled: invalidate,
  });
}

/** Archiving keeps the row as history; the primary mark is released so another contact can take it. */
export function useArchiveGuardianLink() {
  const assertCanWrite = useDemoWriteGuard();
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (v: { linkId: string; archive: boolean; reason?: string }) => {
      assertCanWrite();
      const patch = v.archive
        ? { archived_at: new Date().toISOString(), archive_reason: v.reason?.trim() || null, is_primary: false }
        : { archived_at: null, archive_reason: null };
      const { error } = await db.from("client_guardians").update(patch).eq("id", v.linkId);
      if (error) throw error;
    },
    onSettled: invalidate,
  });
}

export const isDuplicateLink = (e: any) => String(e?.code) === "23505" || /client_guardians_active_pair/.test(String(e?.message));
