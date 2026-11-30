import { Toaster as Sonner } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    // Figma "Toast": night glass with a gold rim (dark only, like the app).
    <Sonner
      theme="dark"
      className="toaster group"
      // An x on every toast so it can go at once, not only after its timer (Paul 2026-11-30); swiping still works.
      // Sonner's own right-corner placement (its RTL values), so the x sits by the toast's end, away from its icon.
      closeButton
      style={
        {
          "--toast-close-button-start": "unset",
          "--toast-close-button-end": "0",
          "--toast-close-button-transform": "translate(30%, -30%)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          closeButton: "!h-6 !w-6 !border-white/25 !bg-night-card-2 !text-foreground",
          toast:
            "group toast group-[.toaster]:!bg-night-deep/90 group-[.toaster]:!text-foreground group-[.toaster]:!border-reward-gold/50 group-[.toaster]:!rounded-2xl group-[.toaster]:backdrop-blur-xl group-[.toaster]:shadow-[0_12px_32px_rgb(0_0_0/0.35)]",
          description: "group-[.toast]:!text-text-secondary",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
