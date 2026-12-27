import { truncate } from "../src/lib/truncate";
import { v, ConvexError, type Infer } from "convex/values";
import {
  action,
  mutation,
  query,
  internalMutation,
  internalQuery,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { personal, removeMember } from "./membership";
import { internal } from "./_generated/api";

export async function identify(ctx: Pick<QueryCtx, "auth">) {
  const user = await ctx.auth.getUserIdentity();
  if (!user) throw new ConvexError("Sign in to continue.");
  return user.subject;
}

// WorkOS tokens don't necessarily contain email. Never take an address from the
// browser when deciding who can claim a grant.
async function workOSAccount(subject: string) {
  const response = await fetch(
    "https://api.workos.com/user_management/users/" + encodeURIComponent(subject),
    { headers: { Authorization: "Bearer " + process.env.WORKOS_API_KEY } },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new ConvexError("Could not verify the WorkOS account.");
  const user = await response.json();
  if (user.id !== subject) throw new ConvexError("Account mismatch.");
  return {
    subject,
    name: truncate([user.first_name, user.last_name].filter(Boolean).join(" ").trim(), 80),
    email: user.email_verified === true ? user.email.trim().toLowerCase() : undefined,
  };
}

export const connect = action({
  args: {},
  handler: async (ctx): Promise<void> => {
    const account = await workOSAccount(await identify(ctx));
    if (!account) throw new ConvexError("Account unavailable.");
    await ctx.runMutation(internal.users.register, account);
  },
});

export function normalizeAddress(email: string) {
  const address = email.trim().toLowerCase();
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
    throw new ConvexError("Enter a valid email address.");
  return address;
}

export const candidate = internalQuery({
  args: { target: v.union(v.id("documents"), v.id("spaces")), address: v.string() },
  handler: async (ctx, { target, address }) => {
    const user = await identify(ctx);
    const item = await ctx.db.get(target);
    if (!item || item.owner !== user || ("personal" in item && item.personal))
      throw new ConvexError("Access denied.");
    const profile = await ctx.db
      .query("profiles")
      .withIndex("byEmail", (q) => q.eq("email", address))
      .unique();
    return profile?.subject ?? null;
  },
});

export const recipientBinding = v.optional(v.object({ subject: v.string(), verified: v.boolean() }));

// An unrecognized or reassigned address stays pending until a verified sign-in.
export async function lookupRecipient(
  ctx: ActionCtx,
  target: Id<"documents"> | Id<"spaces">,
  email: string,
): Promise<Infer<typeof recipientBinding>> {
  const address = normalizeAddress(email);
  const subject = await ctx.runQuery(internal.users.candidate, { target, address });
  if (!subject) return;
  const account = await workOSAccount(subject);
  return { subject, verified: account?.email === address };
}

// Repeat the profile check in the write transaction in case a concurrent
// sign-in changed the binding, including registration of a missing profile.
export async function checkRecipient(
  ctx: MutationCtx,
  address: string,
  binding: Infer<typeof recipientBinding>,
) {
  const profile = await ctx.db
    .query("profiles")
    .withIndex("byEmail", (q) => q.eq("email", address))
    .unique();
  if (profile?.subject !== binding?.subject) throw new ConvexError("Address changed. Try again.");
  return binding?.verified ? binding.subject : undefined;
}

// A verified address can change owners. Expire bound invitations and grants
// rather than silently transferring them to an unrelated account.
async function releaseAddress(ctx: MutationCtx, subject: string, email: string) {
  const members = await ctx.db
    .query("members")
    .withIndex("byEmail", (q) => q.eq("email", email).eq("subject", subject))
    .collect();
  for (const row of members) await removeMember(ctx, row);
  const grants = await ctx.db
    .query("grants")
    .withIndex("byEmail", (q) => q.eq("email", email).eq("subject", subject))
    .collect();
  for (const grant of grants) await ctx.db.delete(grant._id);
}

export const register = internalMutation({
  args: { subject: v.string(), name: v.string(), email: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("profiles")
      .withIndex("bySubject", (q) => q.eq("subject", args.subject))
      .unique();
    if (existing?.email && existing.email !== args.email)
      await releaseAddress(ctx, args.subject, existing.email);
    if (args.email) {
      const address = args.email;
      const others = await ctx.db
        .query("profiles")
        .withIndex("byEmail", (q) => q.eq("email", address))
        .collect();
      for (const other of others)
        if (other.subject !== args.subject) {
          await releaseAddress(ctx, other.subject, address);
          await ctx.db.patch(other._id, { email: undefined });
        }
    }
    // Keep the same face across profile edits. Never send a WorkOS id as the avatar seed.
    const avatar =
      existing?.avatar ?? Array.from(args.subject).reduce((n, c) => (31 * n + c.charCodeAt(0)) % 100, 0);
    if (existing)
      await ctx.db.replace(existing._id, {
        ...args,
        name: existing.customName || args.name,
        customName: existing.customName,
        avatar,
      });
    else await ctx.db.insert("profiles", { ...args, avatar });
    await personal(ctx, args.subject);
    if (!args.email) return;
    const invitations = await ctx.db
      .query("members")
      .withIndex("byEmail", (q) => q.eq("email", args.email!).eq("subject", undefined))
      .collect();
    for (const invitation of invitations) await ctx.db.patch(invitation._id, { subject: args.subject });
    const pending = await ctx.db
      .query("grants")
      .withIndex("byEmail", (q) => q.eq("email", args.email!).eq("subject", undefined))
      .collect();
    for (const grant of pending) await ctx.db.patch(grant._id, { subject: args.subject });
  },
});

export const myName = query({
  args: {},
  handler: async (ctx) => {
    const subject = await identify(ctx);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("bySubject", (q) => q.eq("subject", subject))
      .unique();
    return profile?.name ?? "";
  },
});

export const myAvatar = query({
  args: {},
  handler: async (ctx) => {
    const subject = await identify(ctx);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("bySubject", (q) => q.eq("subject", subject))
      .unique();
    return profile?.avatar ?? 0;
  },
});
export const setName = mutation({
  args: { name: v.string(), avatar: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { avatar } = args;
    const subject = await identify(ctx);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("bySubject", (q) => q.eq("subject", subject))
      .unique();
    const name = args.name.trim();
    if (!profile || !name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name))
      throw new ConvexError("Choose a display name.");
    if (avatar !== undefined && (!Number.isSafeInteger(avatar) || avatar < 0 || avatar > 99))
      throw new ConvexError("Choose an avatar.");
    await ctx.db.patch(profile._id, { name, customName: name, avatar: avatar ?? profile.avatar });
  },
});
