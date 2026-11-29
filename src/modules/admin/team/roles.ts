import { badRequest, conflict, notFound, unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import type { TeamRoleRow } from "../../../types/rows.js";
import { allActions, normalizePermissions, type Action } from "./permissions.js";

// Team roles live in team_roles: the three built-in ones (admin, editor, support) and any the admins add. A role is
// a name and the actions a new member of it starts with; "admin" always holds every action.

export type Text = { en: string; bn: string };
export const roleName = (r: Pick<TeamRoleRow, "name" | "name_bn">): Text => ({ en: r.name, bn: r.name_bn || r.name });

/** The actions a member of this role starts with. */
export const presetOf = (r: Pick<TeamRoleRow, "key" | "permissions">): Action[] => (r.key === "admin" ? allActions : normalizePermissions(r.permissions));

/** A role as the admin panel lists it. */
export const roleOf = (r: TeamRoleRow, members = 0) => ({
  key: r.key,
  name: roleName(r),
  permissions: presetOf(r),
  builtin: r.builtin,
  members,
});

export async function listRoles() {
  return unwrap(await db.from("team_roles").select("*").order("sort").order("created_at"));
}

export async function findRole(key: string) {
  const { data, error } = await db.from("team_roles").select("*").eq("key", key).maybeSingle();
  if (error) throw error;
  return data;
}

/** The role, or a 400 naming the field: for a member's role in an invite or edit. */
export async function requireRole(key: string) {
  const role = await findRole(key);
  if (!role) throw badRequest("Unknown role.", { role: "unknown" });
  return role;
}

/** "Legal researcher" → "legal-researcher"; a number is added when the key is taken. */
async function freshKey(name: string) {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .replace(/^[^a-z]+/, "")
      .slice(0, 32) || "role";
  const stem = base.length < 2 ? `role-${base}` : base;
  const taken = new Set(((await db.from("team_roles").select("key").like("key", `${stem}%`)).data ?? []).map((r) => r.key));
  if (!taken.has(stem)) return stem;
  for (let i = 2; ; i++) if (!taken.has(`${stem}-${i}`)) return `${stem}-${i}`;
}

export async function createRole(input: { name: string; nameBn?: string; permissions: string[] }) {
  const sort = ((await db.from("team_roles").select("sort").order("sort", { ascending: false }).limit(1)).data?.[0]?.sort ?? 0) + 10;
  return unwrap(
    await db
      .from("team_roles")
      .insert({ key: await freshKey(input.name), name: input.name, name_bn: input.nameBn ?? "", permissions: normalizePermissions(input.permissions), sort })
      .select("*")
      .single(),
  );
}

export async function updateRole(key: string, input: { name?: string; nameBn?: string; permissions?: string[] }) {
  const role = await findRole(key);
  if (!role) throw notFound("That role");
  const patch = {
    ...(input.name !== undefined && { name: input.name }),
    ...(input.nameBn !== undefined && { name_bn: input.nameBn }),
    // The administrator's actions are always all of them
    ...(input.permissions !== undefined && key !== "admin" && { permissions: normalizePermissions(input.permissions) }),
  };
  if (!Object.keys(patch).length) return { before: role, role };
  return { before: role, role: unwrap(await db.from("team_roles").update(patch).eq("key", key).select("*").single()) };
}

export async function deleteRole(key: string) {
  const role = await findRole(key);
  if (!role) throw notFound("That role");
  if (role.builtin) throw conflict("Built-in roles can't be deleted.");
  const { count } = await db.from("team_members").select("id", { count: "exact", head: true }).eq("role", key);
  if (count) throw conflict("Move its members to another role first.", { role: "in_use" });
  unwrap(await db.from("team_roles").delete().eq("key", key).select("key"));
  return role;
}

/** Member counts per role key, active or not. */
export async function memberCounts() {
  const rows = unwrap(await db.from("team_members").select("role"));
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.role, (counts.get(r.role) ?? 0) + 1);
  return counts;
}
