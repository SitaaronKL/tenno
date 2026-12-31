import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Upstream is CDN cached for 2 minutes, 5 is a good citizen and still fresh enough.
crons.interval("ingest", { minutes: 5 }, internal.ingest.pull.pull, { platform: "pc" });

// Coda rolls are reported by hand after each 4 day swap, half an hour picks them up soon enough.
crons.interval("coda offers", { minutes: 30 }, internal.coda.refresh, {});

// The swap itself is a clock, every fourth midnight UTC. Hourly, so a missed run catches up.
crons.hourly("coda swap", { minuteUTC: 1 }, internal.coda.announceSwap, {});

// Acrithis restocks on Monday and wiki players post it within hours, hourly also picks up fixes.
crons.interval("acrithis offers", { hours: 1 }, internal.acrithis.refresh, {});

// Natahgasa restocks at the same reset and is reported the same way.
crons.interval("natahgasa offers", { hours: 1 }, internal.natahgasa.refresh, {});

// Digest mode rules batch into one message per user per hour.
crons.hourly("digest", { minuteUTC: 0 }, internal.notify.digest, {});

// The daily and weekly resets are a clock, not a feed, so they are generated here.
crons.hourly("resets", { minuteUTC: 0 }, internal.resets.tick, {});

// Photon cools recipients who go quiet, one gentle text keeps the alert pipe open.
crons.daily("nudge quiet lines", { hourUTC: 17, minuteUTC: 0 }, internal.nudge.run, {});

// The checked in incursion and arbitration schedules run out, this warns a week before they do.
crons.daily("schedule horizon", { hourUTC: 5, minuteUTC: 0 }, internal.ingest.horizon.check, {});

// worldEvents and photonInbound are append only and check offs outlive their rotation,
// this is what keeps all three bounded.
crons.weekly("retention", { dayOfWeek: "sunday", hourUTC: 4, minuteUTC: 0 }, internal.retention.sweep, {});

export default crons;
