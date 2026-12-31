"use client";

import Link from "next/link";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/page-header";
import { LogoMark } from "@/components/shell/logo-mark";
import { ClientOnly } from "@/components/rules/client-only";
import { useNow } from "@/components/panels/use-now";
import { useWorldState } from "@/components/panels/world-state";
import { AddTask, type NewTask } from "@/components/tasks/add-task";
import { useAddTask, useCanSave, useRemoveTask, useSetHave, useTasks, useVendorOffers } from "@/components/tasks/api";
import { TaskCard } from "@/components/tasks/task-card";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/errors";
import { offersNow } from "@/lib/tasks";

function TasksBody() {
  const now = useNow();
  const tasks = useTasks();
  const canSave = useCanSave();
  const offers = offersNow(useWorldState(), useVendorOffers(now), now);
  const add = useAddTask();
  const setHave = useSetHave();
  const remove = useRemoveTask();

  const failed = (fallback: string) => (caught: unknown) => {
    toast.error(errorMessage(caught, fallback));
  };

  async function onAdd(task: NewTask): Promise<boolean> {
    try {
      await add(task);
      return true;
    } catch (caught) {
      failed("Could not add that, try again.")(caught);
      return false;
    }
  }

  if (tasks === undefined || canSave === undefined) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (!canSave) {
    return (
      <p className="text-sm text-muted-foreground">
        Tasks are saved to your account.{" "}
        <Link href="/login" className="text-foreground underline underline-offset-4">
          Sign in
        </Link>{" "}
        to start a list.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <AddTask taken={tasks.map((task) => task.kind)} onAdd={onAdd} />
      {tasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-card px-6 py-16 text-center ring-1 ring-foreground/10">
          <LogoMark size={32} className="opacity-40" />
          <p className="text-sm text-muted-foreground">Nothing here yet. Pick a list above, or tell your Cephalon.</p>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              offers={offers}
              now={now}
              onSetHave={(name, have) =>
                void setHave({ id: task.id, name, have }).catch(failed("Could not save that, try again."))
              }
              onRemove={() => void remove({ id: task.id }).catch(failed("Could not remove that, try again."))}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function TasksPage() {
  return (
    <>
      <PageHeader title="Tasks" helper="The long grinds: what is left, and what to do next." />
      <ClientOnly fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <TasksBody />
      </ClientOnly>
    </>
  );
}
