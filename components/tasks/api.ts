"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { acrithisWeek } from "@/lib/acrithis";
import type { Offer, TaskView } from "@/lib/tasks";

export type Task = TaskView & { id: Id<"tasks"> };

export const useTasks = () => {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.tasks.list, isAuthenticated ? {} : "skip") as Task[] | undefined;
};

export const useCanSave = () => {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.completions.canSave, isAuthenticated ? {} : "skip");
};

export const useAddTask = () => useMutation(api.tasks.add);
export const useRemoveTask = () => useMutation(api.tasks.remove);

// The box flips on the click, the round trip only confirms it.
export const useSetHave = () =>
  useMutation(api.tasks.setHave).withOptimisticUpdate((store, { id, name, have }) => {
    const tasks = store.getQuery(api.tasks.list, {});
    if (!tasks) return;
    const next = tasks.map((task) => {
      if (task.id !== id) return task;
      const steps = task.steps.map((step) => (step.name === name ? { ...step, have } : step));
      const stock = task.stock.map((item) => (item.name === name ? { ...item, have } : item));
      return { ...task, steps, stock, done: steps.filter((step) => step.have >= step.want).length };
    });
    store.setQuery(api.tasks.list, {}, next);
  });

// What the two weekly vendors hold, only while the report is for this week.
export function useVendorOffers(now: number): Offer[] {
  const natahgasa = useQuery(api.natahgasa.latest, {});
  const acrithis = useQuery(api.acrithis.latest, {});
  const week = acrithisWeek(now);
  return [
    ...(natahgasa?.week === week
      ? [{ from: "Natahgasa this week", items: natahgasa.offers.map((offer) => offer.item) }]
      : []),
    ...(acrithis?.week === week ? [{ from: "Acrithis this week", items: acrithis.wares }] : []),
  ];
}
