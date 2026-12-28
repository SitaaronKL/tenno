import { vOnEmailEventArgs } from "@convex-dev/resend";
import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { bountyRows } from "./matcher";
import { teshinOffering } from "../lib/teshin";
import { BOARD_SHORT } from "../lib/board-names";

// The email templates the notifier can name, mirrors vReact in convex/email.ts.
type EmailBody =
  | {
      template: "RuleMatch";
      props: { ruleName: string; kind: string; title: string; detail?: string; expiresAt?: string; url: string };
    }
  | {
      template: "Digest";
      props: { items: { ruleName: string; title: string; detail?: string }[]; url: string };
    };

// One shape for a delivery, so a producer that drops a field fails here and not downstream.
export const vDelivery = v.object({
  notificationId: v.id("notifications"),
  userId: v.string(),
  channel: v.union(v.literal("email"), v.literal("imessage")),
  ruleName: v.string(),
  kind: v.string(),
  line: v.string(),
  email: v.string(),
  phone: v.union(v.string(), v.null()),
  photonUserId: v.union(v.string(), v.null()),
  phoneVerified: v.boolean(),
  attempts: v.number(),
  expiresAtText: v.optional(v.string()),
});

type Delivery = {
  notificationId: Id<"notifications">;
  userId: string;
  channel: "email" | "imessage";
  ruleName: string;
  kind: string;
  line: string;
  email: string;
  phone: string | null;
  photonUserId: string | null;
  phoneVerified: boolean;
  attempts: number;
  expiresAtText?: string;
};

function arrOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

// What actually matched, per kind, so the message says more than "fissure".
function summarize(event: Doc<"worldEvents"> | null, rule: Doc<"rules"> | null): string {
  const p = (event?.payload ?? {}) as Record<string, unknown>;
  const node = text(p.node);
  const at = node ? ` at ${node}` : "";
  switch (event?.kind) {
    case "bounty": {
      // The line names the rows the rule matched, so the reader knows which board and which jobs.
      const filter =
        rule?.filter.kind === "bounty"
          ? rule.filter
          : { kind: "bounty" as const, syndicates: null, level: null, missionTypes: null };
      const rows = bountyRows(filter, p)
        .map((j) => {
          const band =
            typeof j.minLevel === "number" && typeof j.maxLevel === "number"
              ? ` ${j.minLevel}-${j.maxLevel}`
              : "";
          // The bonus objective is the catch, so it rides along when the board prints one.
          const bonus = text(j.challenge) ? ` (${text(j.challenge)})` : "";
          // Fornax spans three hubs, so its rows say which one.
          const hub = p.syndicate === "Fornax Alliance" && text(j.title) ? `, ${text(j.title)}` : "";
          const tier = typeof j.tier === "number" ? `T${j.tier} ` : "";
          return `${tier}${text(j.missionType) || "Bounty"}${band}${bonus}${hub}`;
        })
        .join("; ");
      const board = text(p.syndicate);
      return `${BOARD_SHORT[board] ?? (board || "Bounties")}: ${rows || "new board"}`;
    }
    case "reset":
      return p.period === "weekly" ? "New week, weeklies are fresh" : "New day, dailies are fresh";
    case "circuit": {
      // The weekly brief: one line per section the rule kept on.
      const wants =
        rule?.filter.kind === "weeklyBrief"
          ? rule.filter
          : { circuit: true, teshin: true, archimedea: true };
      const lines: string[] = [];
      if (wants.circuit) {
        const normal = arrOf(p.normal).join(", ");
        const sp = arrOf(p.steelPath).join(", ");
        if (normal) lines.push(`circuit: ${normal}`);
        if (sp) lines.push(`sp incarnons: ${sp}`);
      }
      if (wants.teshin) lines.push(`teshin: ${teshinOffering(Date.now()).item}`);
      if (wants.archimedea) {
        for (const week of Array.isArray(p.archimedea) ? p.archimedea : []) {
          const w = (week ?? {}) as Record<string, unknown>;
          const missions = (Array.isArray(w.missions) ? w.missions : [])
            .map((m) => text((m as Record<string, unknown>).missionType))
            .filter(Boolean)
            .join(", ");
          if (missions) lines.push(`${text(w.variant) || "deep"} archimedea: ${missions}`);
        }
      }
      return lines.join("\n") || "New week is up";
    }
    case "fissure": {
      const mission = `${p.steelPath ? "SP " : ""}${text(p.tier)} ${text(p.missionType)}`.trim();
      return node ? `${mission} · ${place(node, text(p.missionType))}` : mission;
    }
    case "alert":
      return `Alert: ${text(p.missionType)}${at}`;
    case "invasion":
      return `Invasion${at}: ${text(p.description)}`;
    case "sortie":
      return `Sortie: ${text(p.boss)}`;
    case "archonHunt":
      return `Archon Hunt: ${text(p.boss)}`;
    case "baro":
      return `Baro Ki'Teer has arrived at ${text(p.location)}`;
    case "nightwave":
      return `Nightwave season ${String(p.season ?? "")}, new acts are up`;
    case "cycle":
      return `${text(p.world)} is ${text(p.state)}`;
    case "archimedea":
      return `${p.variant === "temporal" ? "Temporal" : "Deep"} Archimedea, new week`;
    case "arbitration":
      return `Arbitration: ${text(p.missionType)}${at}${p.tier ? ` (tier ${text(p.tier)})` : ""}`;
    default:
      return event?.kind ?? "event";
  }
}

// "Void Cascade (Fornax)" for a Void Cascade mission says the mode twice, the planet is enough.
export function place(node: string, missionType: string): string {
  const match = /^(.*) \((.*)\)$/.exec(node);
  return match && missionType && match[1] === missionType ? match[2] : node;
}

// One line per match, used by both the instant message and the digest. The rule's name repeats
// what matched, so the line is only the match.
function describe(rule: Doc<"rules"> | null, event: Doc<"worldEvents"> | null): string {
  return summarize(event, rule);
}

// The user reads times in their own clock, not in UTC.
// Most matches end the same day, so the date only shows when it differs.
export function expiryText(event: { expiresAt?: number } | null, timezone: string, now = Date.now()): string | undefined {
  if (!event?.expiresAt) return undefined;
  try {
    const day = (at: number) =>
      new Intl.DateTimeFormat("en-US", { timeZone: timezone, dateStyle: "short" }).format(new Date(at));
    const sameDay = day(event.expiresAt) === day(now);
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      minute: "2-digit",
      ...(sameDay ? {} : { month: "short", day: "numeric" }),
    }).format(new Date(event.expiresAt));
  } catch {
    return new Date(event.expiresAt).toISOString();
  }
}

export const loadDelivery = internalQuery({
  args: { notificationId: v.id("notifications") },
  returns: v.union(vDelivery, v.null()),
  handler: async (ctx, { notificationId }): Promise<Delivery | null> => {
    const notification = await ctx.db.get("notifications", notificationId);
    if (!notification || notification.status !== "pending") return null;
    const rule = await ctx.db.get("rules", notification.ruleId);
    const event = await ctx.db.get("worldEvents", notification.eventId);
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", notification.userId))
      .first();
    // A user who never opened settings has no profile row, the account email still works.
    const user = await ctx.db.get(notification.userId);
    return {
      notificationId,
      userId: notification.userId,
      channel: notification.channel,
      ruleName: rule?.name ?? "Rule",
      kind: event?.kind ?? "event",
      line: notification.line ?? describe(rule, event),
      expiresAtText: expiryText(event, profile?.timezone ?? "UTC"),
      email: profile?.email || user?.email || "",
      phone: profile?.phone ?? null,
      photonUserId: profile?.photonUserId ?? null,
      phoneVerified: profile?.phoneVerifiedAt !== undefined,
      attempts: notification.attempts ?? 0,
    };
  },
});

// The hour the user is living in, so a digest lands when they asked for it.
export function localHour(timezone: string, at: number): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", hour12: false }).format(
      new Date(at),
    );
    return Number(parts) % 24;
  } catch {
    return new Date(at).getUTCHours();
  }
}

// One key per local hour, so a rerun of the cron cannot send the same digest twice.
export function localHourKey(timezone: string, at: number): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
    }).format(new Date(at));
  } catch {
    return new Date(at).toISOString().slice(0, 13);
  }
}

// One page of profiles, so the digest never depends on a single unbounded read.
export const dueUsers = internalQuery({
  args: { now: v.number(), cursor: v.union(v.string(), v.null()) },
  returns: v.object({
    userIds: v.array(v.id("users")),
    cursor: v.union(v.string(), v.null()),
    isDone: v.boolean(),
  }),
  handler: async (ctx, { now, cursor }) => {
    const page = await ctx.db.query("profiles").paginate({ cursor, numItems: 100 });
    const userIds = page.page
      .filter((profile) => localHour(profile.timezone, now) === profile.digestHour)
      .filter(
        (profile) =>
          profile.lastDigestAt === undefined ||
          localHourKey(profile.timezone, profile.lastDigestAt) !== localHourKey(profile.timezone, now),
      )
      .map((profile) => profile.userId);
    return { userIds, cursor: page.continueCursor, isDone: page.isDone };
  },
});

// Digest rows for one user, found through by_user_status so a busy neighbour cannot starve them.
export const pendingDigestFor = internalQuery({
  args: { userId: v.id("users") },
  returns: v.array(vDelivery),
  handler: async (ctx, { userId }): Promise<Delivery[]> => {
    const out: Delivery[] = [];
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const user = await ctx.db.get(userId);
    let cursor: string | null = null;
    let isDone = false;
    while (!isDone && out.length < 200) {
      const page = await ctx.db
        .query("notifications")
        .withIndex("by_user_status_mode", (q) =>
          q.eq("userId", userId).eq("status", "pending").eq("mode", "digest"),
        )
        .paginate({ cursor, numItems: 100 });
      cursor = page.continueCursor;
      isDone = page.isDone;
      for (const notification of page.page) {
        const rule = await ctx.db.get("rules", notification.ruleId);
        const event = await ctx.db.get("worldEvents", notification.eventId);
        out.push({
          notificationId: notification._id,
          userId,
          channel: notification.channel,
          ruleName: rule?.name ?? "Rule",
          kind: event?.kind ?? "event",
          line: notification.line ?? describe(rule, event),
          expiresAtText: expiryText(event, profile?.timezone ?? "UTC"),
          email: profile?.email || user?.email || "",
          phone: profile?.phone ?? null,
          photonUserId: profile?.photonUserId ?? null,
          phoneVerified: profile?.phoneVerifiedAt !== undefined,
          attempts: notification.attempts ?? 0,
        });
      }
    }
    return out;
  },
});

// Claim then send. Recording the hour after a dispatch lets a second cron run send it again.
export const claimDigest = internalMutation({
  args: { userId: v.id("users"), now: v.number() },
  returns: v.boolean(),
  handler: async (ctx, { userId, now }) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!profile) return false;
    if (
      profile.lastDigestAt !== undefined &&
      localHourKey(profile.timezone, profile.lastDigestAt) === localHourKey(profile.timezone, now)
    ) {
      return false;
    }
    await ctx.db.patch(profile._id, { lastDigestAt: now });
    return true;
  },
});

export const recordDigest = internalMutation({
  args: { userId: v.id("users"), at: v.number() },
  returns: v.null(),
  handler: async (ctx, { userId, at }) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (profile) await ctx.db.patch(profile._id, { lastDigestAt: at });
    return null;
  },
});

const MAX_ATTEMPTS = 3;

// A provider blip should not lose a match, so the send is queued again with a backoff.
export const retryLater = internalMutation({
  args: { notificationId: v.id("notifications"), attempts: v.number(), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { notificationId, attempts, error }) => {
    const delay = 60_000 * 2 ** (attempts - 1);
    await ctx.db.patch("notifications", notificationId, {
      attempts,
      nextAttemptAt: Date.now() + delay,
      error,
    });
    await ctx.scheduler.runAfter(delay, internal.notify.send, { notificationId });
    return null;
  },
});

// A digest group stays pending and the whole digest is attempted again after a backoff.
export const retryDigestLater = internalMutation({
  args: {
    userId: v.id("users"),
    ids: v.array(v.id("notifications")),
    attempts: v.number(),
    error: v.string(),
    now: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { userId, ids, attempts, error, now }) => {
    const delay = 60_000 * 2 ** (attempts - 1);
    for (const id of ids) {
      await ctx.db.patch("notifications", id, { attempts, nextAttemptAt: Date.now() + delay, error });
    }
    // The claim is released so the retry run can claim the same hour again.
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (profile) await ctx.db.patch(profile._id, { lastDigestAt: undefined });
    // The same hour, so the retry finds the user due again rather than waiting for tomorrow.
    await ctx.scheduler.runAfter(delay, internal.notify.digest, { now });
    return null;
  },
});

export const mark = internalMutation({
  args: {
    notificationIds: v.array(v.id("notifications")),
    status: v.union(
      v.literal("queued"),
      v.literal("sent"),
      v.literal("failed"),
      v.literal("skipped"),
    ),
    error: v.optional(v.string()),
    attempts: v.optional(v.number()),
    emailId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { notificationIds, status, error, attempts, emailId }) => {
    for (const id of notificationIds) {
      await ctx.db.patch("notifications", id, {
        status,
        error,
        attempts,
        emailId,
        nextAttemptAt: undefined,
        sentAt: status === "sent" ? Date.now() : undefined,
      });
    }
    return null;
  },
});

// Resend says what became of the mail. Until it does, the row reads queued, not sent.
export const onEmailEvent = internalMutation({
  args: vOnEmailEventArgs,
  returns: v.null(),
  handler: async (ctx, { id, event }) => {
    const type = event.type;
    const status =
      type === "email.delivered"
        ? ("sent" as const)
        : type === "email.bounced" || type === "email.failed" || type === "email.complained"
          ? ("failed" as const)
          : null;
    if (!status) return null;

    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_email", (q) => q.eq("emailId", id as unknown as string))
      .collect();
    for (const row of rows) {
      await ctx.db.patch(row._id, {
        status,
        sentAt: status === "sent" ? Date.now() : undefined,
        error: status === "failed" ? type : undefined,
      });
    }
    return null;
  },
});

// Where an email links back to, the deployment sets SITE_URL.
function siteUrl(): string {
  return process.env.SITE_URL ?? "https://tenno.watch";
}

// Why a notification cannot go out, null when it can. Never leave one pending.
function undeliverable(delivery: Delivery): string | null {
  if (delivery.channel === "email") return delivery.email ? null : "no email on file";
  if (!delivery.phone && !delivery.photonUserId) return "no phone on file";
  // Photon shares a line, an unverified number has never texted us and cannot be cold messaged.
  if (!delivery.phoneVerified) return "phone not verified";
  return null;
}

// The email id when the mail went to Resend, null for iMessage which is sent and done.
async function dispatch(
  ctx: ActionCtx,
  delivery: Delivery,
  subject: string,
  body: string,
  react: EmailBody,
): Promise<string | null> {
  if (delivery.channel === "email") {
    // A React element cannot cross a Convex function boundary, so the caller names the template.
    return await ctx.runAction(internal.email.sendEmail, { to: delivery.email, subject, react });
  }
  await ctx.runAction(internal.photon.sendText, {
    photonUserId: delivery.photonUserId ?? undefined,
    phone: delivery.phone ?? undefined,
    text: body,
  });
  return null;
}

// Email is not configured, so the row is settled now rather than retried into a wall.
const NOT_CONFIGURED = "email not configured";

// Photon's shared line cools cold recipients, the error names it and no retry can beat a clock.
const COOLING = /cooling period|has not replied/i;

function notConfigured(e: unknown): boolean {
  return e instanceof Error && e.message === NOT_CONFIGURED;
}

// The agent offers a test right after making a rule, so the user sees one land for real.
export const testProfile = internalQuery({
  args: { userId: v.id("users") },
  returns: v.union(
    v.object({
      email: v.string(),
      phone: v.union(v.string(), v.null()),
      photonUserId: v.union(v.string(), v.null()),
      phoneVerified: v.boolean(),
    }),
    v.null(),
  ),
  handler: async (ctx, { userId }) => {
    const profile = await ctx.db
      .query("profiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .unique();
    if (!profile) return null;
    return {
      email: profile.email,
      phone: profile.phone ?? null,
      photonUserId: profile.photonUserId ?? null,
      phoneVerified: profile.phoneVerifiedAt !== undefined,
    };
  },
});

export const sendTest = internalAction({
  args: { userId: v.id("users"), channel: v.union(v.literal("email"), v.literal("imessage")) },
  returns: v.string(),
  handler: async (ctx, { userId, channel }): Promise<string> => {
    const profile = await ctx.runQuery(internal.notify.testProfile, { userId });
    if (!profile) return "no profile yet, sign in on the site first";
    if (channel === "email") {
      if (!profile.email) return "no email on file";
      try {
        await ctx.runAction(internal.email.sendEmail, {
          to: profile.email,
          subject: "Voidwatch test notification",
          react: {
            template: "RuleMatch" as const,
            props: {
              ruleName: "Test notification",
              kind: "test",
              title: "This is what an alert looks like",
              url: siteUrl(),
            },
          },
        });
      } catch (caught) {
        if (notConfigured(caught)) return "email is not set up on this deployment";
        throw caught;
      }
      return "sent, check your inbox";
    }
    if (!profile.phone && !profile.photonUserId) return "no phone on file, add it under Settings";
    if (!profile.phoneVerified) return "phone not verified, text the Voidwatch line once first";
    await ctx.runAction(internal.photon.sendText, {
      photonUserId: profile.photonUserId ?? undefined,
      phone: profile.phone ?? undefined,
      text: "voidwatch test, alerts will land here like this",
    });
    return "sent, check your messages";
  },
});

// The rule may already email this event on its own channel, the fallback must not double it.
export const hasEmailSibling = internalQuery({
  args: { notificationId: v.id("notifications") },
  returns: v.boolean(),
  handler: async (ctx, { notificationId }) => {
    const notification = await ctx.db.get("notifications", notificationId);
    if (!notification) return false;
    const siblings = await ctx.db
      .query("notifications")
      .withIndex("by_rule_event", (q) =>
        q.eq("ruleId", notification.ruleId).eq("eventId", notification.eventId),
      )
      .collect();
    return siblings.some((row) => row.channel === "email" && row._id !== notificationId);
  },
});

export const send = internalAction({
  args: { notificationId: v.id("notifications") },
  returns: v.null(),
  handler: async (ctx, { notificationId }) => {
    const delivery = (await ctx.runQuery(internal.notify.loadDelivery, { notificationId })) as Delivery | null;
    if (!delivery) return null;
    const reason = undeliverable(delivery);
    if (reason) {
      await ctx.runMutation(internal.notify.mark, {
        notificationIds: [notificationId],
        status: "skipped",
        error: reason,
      });
      return null;
    }
    const ends = delivery.expiresAtText ? `Ends ${delivery.expiresAtText}` : undefined;
    const body = ends ? `${delivery.line}\n${ends}` : delivery.line;
    const subject = `Voidwatch: ${delivery.ruleName}`;
    // The expiry is on its own line already, the template must not print it twice.
    const react: EmailBody = {
      template: "RuleMatch",
      props: {
        ruleName: delivery.ruleName,
        kind: delivery.kind,
        title: delivery.line,
        expiresAt: delivery.expiresAtText,
        url: siteUrl(),
      },
    };
    try {
      const emailId = await dispatch(ctx, delivery, subject, body, react);
      await ctx.runMutation(internal.notify.mark, {
        notificationIds: [notificationId],
        // Email is queued until Resend reports delivery, iMessage is sent the moment it goes.
        status: emailId ? "queued" : "sent",
        attempts: delivery.attempts + 1,
        emailId: emailId ?? undefined,
      });
    } catch (e) {
      const attempts = delivery.attempts + 1;
      const error = e instanceof Error ? e.message : String(e);
      if (notConfigured(e)) {
        // No key, no amount of retrying will help, and the user should see why.
        await ctx.runMutation(internal.notify.mark, {
          notificationIds: [notificationId],
          status: "skipped",
          error: NOT_CONFIGURED,
          attempts,
        });
      } else if (delivery.channel === "imessage" && COOLING.test(error)) {
        // Photon caps cold sends per day, retrying cannot land until the user texts the line.
        const doubled = await ctx.runQuery(internal.notify.hasEmailSibling, { notificationId });
        let note = "iMessage is cooling until you text the Voidwatch line back";
        if (!doubled && delivery.email) {
          try {
            await ctx.runAction(internal.email.sendEmail, { to: delivery.email, subject, react });
            note += ", sent by email instead";
          } catch {
            // The fallback is best effort, the cooling note still explains the miss.
          }
        }
        await ctx.runMutation(internal.notify.mark, {
          notificationIds: [notificationId],
          status: "skipped",
          error: note,
          attempts,
        });
      } else if (attempts < MAX_ATTEMPTS) {
        await ctx.runMutation(internal.notify.retryLater, { notificationId, attempts, error });
      } else {
        await ctx.runMutation(internal.notify.mark, {
          notificationIds: [notificationId],
          status: "failed",
          error,
          attempts,
        });
      }
    }
    return null;
  },
});

export const digest = internalAction({
  // now is injectable so the hour the digest picks is testable.
  args: { now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = args.now ?? Date.now();
    let cursor: string | null = null;
    let isDone = false;

    while (!isDone) {
      const page: { userIds: Id<"users">[]; cursor: string | null; isDone: boolean } = await ctx.runQuery(
        internal.notify.dueUsers,
        { now, cursor },
      );
      cursor = page.cursor;
      isDone = page.isDone;

      for (const userId of page.userIds) {
        const pending = (await ctx.runQuery(internal.notify.pendingDigestFor, { userId })) as Delivery[];
        if (pending.length === 0) continue;
        // Claim the hour first, so a second run of the cron finds nothing left to send.
        const claimed: boolean = await ctx.runMutation(internal.notify.claimDigest, { userId, now });
        if (!claimed) continue;

        const groups = new Map<string, Delivery[]>();
        for (const delivery of pending) {
          const group = groups.get(delivery.channel) ?? [];
          group.push(delivery);
          groups.set(delivery.channel, group);
        }

        for (const group of groups.values()) {
          const ids = group.map((d) => d.notificationId);
          const reason = undeliverable(group[0]);
          if (reason) {
            await ctx.runMutation(internal.notify.mark, { notificationIds: ids, status: "skipped", error: reason });
            continue;
          }
          const body = group
            .map((d) => (d.expiresAtText ? `${d.line} (ends ${d.expiresAtText})` : d.line))
            .join("\n");
          try {
            const emailId = await dispatch(ctx, group[0], `Voidwatch digest: ${group.length} matches`, body, {
              template: "Digest",
              props: {
                items: group.map((d) => ({
                  ruleName: d.ruleName,
                  title: d.line,
                  detail: d.expiresAtText ? `Ends ${d.expiresAtText}` : undefined,
                })),
                url: siteUrl(),
              },
            });
            await ctx.runMutation(internal.notify.mark, {
              notificationIds: ids,
              status: emailId ? "queued" : "sent",
              attempts: (group[0].attempts ?? 0) + 1,
              emailId: emailId ?? undefined,
            });
          } catch (e) {
            // A provider blip must not lose the whole digest, the same three tries as an instant send.
            const attempts = (group[0].attempts ?? 0) + 1;
            const error = e instanceof Error ? e.message : String(e);
            if (notConfigured(e)) {
              await ctx.runMutation(internal.notify.mark, {
                notificationIds: ids,
                status: "skipped",
                error: NOT_CONFIGURED,
                attempts,
              });
            } else if (attempts < MAX_ATTEMPTS) {
              await ctx.runMutation(internal.notify.retryDigestLater, {
                userId,
                ids,
                attempts,
                error,
                now,
              });
            } else {
              await ctx.runMutation(internal.notify.mark, {
                notificationIds: ids,
                status: "failed",
                error,
                attempts,
              });
            }
          }
        }
      }
    }
    return null;
  },
});
