import { useEffect } from "react";
import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  // Tap a toast to dismiss it too (Paul 2026-12-01), not only swipe: a tap clicks its hidden
  // close button, which dismisses that one toast. Its own buttons (an action) still work.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      const li = t?.closest?.("[data-sonner-toast]");
      if (!li || t?.closest("button, a")) return;
      li.querySelector<HTMLButtonElement>("[data-close-button]")?.click();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return (
    // Figma "Toast": night glass with a gold rim (dark only, like the app).
    <Sonner
      theme="dark"
      className="toaster group"
      // Swipe a toast away (up, left or right) to dismiss it at once (Paul 2026-11-30: a swipe, not an x).
      swipeDirections={["top", "left", "right"]}
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "group toast cursor-pointer group-[.toaster]:!bg-night-deep/90 group-[.toaster]:!text-foreground group-[.toaster]:!border-reward-gold/50 group-[.toaster]:!rounded-2xl group-[.toaster]:backdrop-blur-xl group-[.toaster]:shadow-[0_12px_32px_rgb(0_0_0/0.35)]",
          description: "group-[.toast]:!text-text-secondary",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          // Kept for the tap above, never shown (no x on toasts).
          closeButton: "!hidden",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
