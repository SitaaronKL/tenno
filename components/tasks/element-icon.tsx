import Image from "next/image";
import type { Element } from "@/lib/elements";
import { cn } from "@/lib/utils";

// alt is empty where the element's name is written right beside it.
export function ElementIcon({ element, alt = element, className }: { element: Element; alt?: string; className?: string }) {
  return (
    <Image
      src={`/elements/${element.toLowerCase()}.png`}
      alt={alt}
      title={element}
      width={20}
      height={20}
      className={cn("size-5 shrink-0", className)}
    />
  );
}
