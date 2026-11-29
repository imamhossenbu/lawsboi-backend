import { Router } from "express";
import { z } from "zod";
import { requirePermission, requireTeam } from "../../../middleware/auth.js";
import { parsed, validate } from "../../../middleware/validate.js";
import { badRequest, unwrap } from "../../../lib/errors.js";
import { db } from "../../../lib/supabase.js";
import { email, lang } from "../../auth/schemas.js";
import { logAudit } from "../../audit/service.js";
import { isAction, normalizePermissions } from "./permissions.js";
import { createRole, deleteRole, listRoles, memberCounts, presetOf, requireRole, roleName, roleOf, updateRole } from "./roles.js";
import { findMember, inviteMember, memberOf, memberView, reinviteMember, setActive } from "./service.js";

export const teamRouter = Router();
teamRouter.use(requireTeam);

const roleKey = z.string().regex(/^[a-z][a-z0-9-]{1,39}$/);
const idParam = z.object({ id: z.string().regex(/^AGT-\d+$/) });
const label = (m: { name: string; name_bn: string | null }) => ({ en: m.name, bn: m.name_bn ?? m.name });

teamRouter.get("/", requirePermission("settings.view"), async (_req, res) => {
  const [members, roles] = await Promise.all([db.from("team_members").select("*").order("member_no").then(unwrap), listRoles()]);
  const byKey = new Map(roles.map((r) => [r.key, r]));
  const counts = new Map<string, number>();
  for (const m of members) counts.set(m.role, (counts.get(m.role) ?? 0) + 1);
  res.json({
    members: members.map((m) => memberOf(m, byKey.get(m.role))),
    roles: roles.map((r) => roleOf(r, counts.get(r.key) ?? 0)),
    presets: Object.fromEntries(roles.map((r) => [r.key, presetOf(r)])),
  });
});

// Roles: the built-in three plus any the admins add, each with the actions a new member starts with.
const roleSchema = z.object({
  name: z.string().trim().min(1).max(60),
  nameBn: z.string().trim().max(60).optional(),
  permissions: z.array(z.string()).max(200),
});
const roleParam = z.object({ key: roleKey });
const roleTarget = (r: { key: string; name: string; name_bn: string }) => ({ type: "role", id: r.key, label: roleName(r) });

teamRouter.post("/roles", requirePermission("settings.team"), validate("body", roleSchema), async (req, res) => {
  const b = req.body as z.infer<typeof roleSchema>;
  if (b.permissions.some((p) => !isAction(p))) throw badRequest("Unknown permission.", { permissions: "unknown" });
  const role = await createRole(b);
  await logAudit(req, { action: "role.create", target: roleTarget(role), changes: [{ field: "permissions", to: role.permissions }] });
  res.status(201).json({ role: roleOf(role) });
});

teamRouter.patch("/roles/:key", requirePermission("settings.team"), validate("params", roleParam), validate("body", roleSchema.partial()), async (req, res) => {
  const b = req.body as Partial<z.infer<typeof roleSchema>>;
  if (b.permissions?.some((p) => !isAction(p))) throw badRequest("Unknown permission.", { permissions: "unknown" });
  const { before, role } = await updateRole(parsed<{ key: string }>(req, "params").key, b);
  const counts = await memberCounts();
  if (before !== role)
    await logAudit(req, {
      action: "role.edit",
      target: roleTarget(role),
      changes: [
        ...(before.name !== role.name ? [{ field: "name", from: before.name, to: role.name }] : []),
        ...(before.name_bn !== role.name_bn ? [{ field: "nameBn", from: before.name_bn, to: role.name_bn }] : []),
        ...(b.permissions !== undefined && role.key !== "admin" ? [{ field: "permissions", from: before.permissions, to: role.permissions }] : []),
      ],
    });
  res.json({ role: roleOf(role, counts.get(role.key) ?? 0) });
});

teamRouter.delete("/roles/:key", requirePermission("settings.team"), validate("params", roleParam), async (req, res) => {
  const role = await deleteRole(parsed<{ key: string }>(req, "params").key);
  await logAudit(req, { action: "role.delete", target: roleTarget(role) });
  res.json({ ok: true });
});

const inviteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  nameBn: z.string().trim().max(120).optional(),
  email,
  role: roleKey,
  permissions: z.array(z.string()).optional(),
  lang,
});

teamRouter.post("/", requirePermission("settings.team"), validate("body", inviteSchema), async (req, res) => {
  const { member, password, mail } = await inviteMember(req.body, req.member!);
  await logAudit(req, { action: "team.invite", target: { type: "member", id: member.public_id, label: label(member) }, changes: [{ field: "role", to: member.role }, { field: "email", to: member.email }] });
  res.status(201).json({ member: await memberView(member), password, mail });
});

teamRouter.post("/:id/reinvite", requirePermission("settings.team"), validate("params", idParam), validate("body", z.object({ lang })), async (req, res) => {
  const { member, password, mail } = await reinviteMember(await findMember(parsed<{ id: string }>(req, "params").id), req.member!, req.body.lang);
  await logAudit(req, { action: "team.reinvite", target: { type: "member", id: member.public_id, label: label(member) }, changes: [{ field: "email", to: member.email }] });
  res.json({ member: await memberView(member), password, mail });
});

const patchSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    nameBn: z.string().trim().max(120).nullable(),
    role: roleKey,
    permissions: z.array(z.string()),
    active: z.boolean(),
  })
  .partial();

teamRouter.patch("/:id", requirePermission("settings.team"), validate("params", idParam), validate("body", patchSchema), async (req, res) => {
  const before = await findMember(parsed<{ id: string }>(req, "params").id);
  const b = req.body as z.infer<typeof patchSchema>;
  if (before.id === req.member!.id && (b.active === false || (b.role && b.role !== "admin"))) throw badRequest("You can't lock yourself out.");
  if (b.permissions?.some((p) => !isAction(p))) throw badRequest("Unknown permission.", { permissions: "unknown" });
  const newRole = b.role !== undefined ? await requireRole(b.role) : null;

  let member = before;
  if (b.active !== undefined && b.active !== before.active) {
    member = await setActive(before, b.active);
    await logAudit(req, { action: b.active ? "team.activate" : "team.deactivate", target: { type: "member", id: member.public_id, label: label(member) }, changes: [{ field: "active", from: !b.active, to: b.active }] });
  }
  const patch = {
    ...(b.name !== undefined && { name: b.name }),
    ...(b.nameBn !== undefined && { name_bn: b.nameBn }),
    // A new role resets the permissions to its preset unless the request sets them too
    ...(newRole && { role: newRole.key, permissions: b.permissions ? normalizePermissions(b.permissions) : presetOf(newRole) }),
    ...(b.role === undefined && b.permissions !== undefined && { permissions: normalizePermissions(b.permissions) }),
  };
  if (Object.keys(patch).length) {
    member = unwrap(await db.from("team_members").update(patch).eq("id", member.id).select("*").single());
    const target = { type: "member", id: member.public_id, label: label(member) };
    if (patch.name !== undefined || patch.name_bn !== undefined) await logAudit(req, { action: "team.edit", target, changes: [{ field: "name", from: before.name, to: member.name }] });
    if (b.role !== undefined && b.role !== before.role) await logAudit(req, { action: "team.role", target, changes: [{ field: "role", from: before.role, to: member.role }] });
    if (b.permissions !== undefined) {
      const was = new Set(before.permissions);
      const now = new Set(member.permissions);
      await logAudit(req, {
        action: "team.permissions",
        target,
        changes: [
          { field: "granted", to: member.permissions.filter((p) => !was.has(p)) },
          { field: "revoked", to: before.permissions.filter((p) => !now.has(p)) },
        ],
      });
    }
  }
  res.json({ member: await memberView(member) });
});

/** The signed-in member's own profile: name, phone, photo and the sign-off under their replies. */
const profileSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    nameBn: z.string().trim().max(120).nullable(),
    phone: z.string().trim().max(30),
    photo: z.string().max(200_000).nullable(),
    signature: z.object({ en: z.string().max(500), bn: z.string().max(500) }).partial(),
  })
  .partial();

teamRouter.patch("/me/profile", validate("body", profileSchema), async (req, res) => {
  const me = req.member!;
  const b = req.body as z.infer<typeof profileSchema>;
  const patch = {
    ...(b.name !== undefined && { name: b.name }),
    ...(b.nameBn !== undefined && { name_bn: b.nameBn }),
    ...(b.phone !== undefined && { phone: b.phone }),
    ...(b.photo !== undefined && { photo_url: b.photo }),
    ...(b.signature?.en !== undefined && { signature: b.signature.en }),
    ...(b.signature?.bn !== undefined && { signature_bn: b.signature.bn }),
  };
  const member = unwrap(await db.from("team_members").update(patch).eq("id", me.id).select("*").single());
  await logAudit(req, { action: "account.profile", target: { type: "account", id: member.public_id, label: label(member) }, changes: Object.keys(patch).map((field) => ({ field })) });
  res.json({ member: await memberView(member) });
});
