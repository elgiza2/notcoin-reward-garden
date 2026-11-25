import { X } from "lucide-react";
import { Drawer as DrawerPrimitive } from "vaul";
import type { ReactNode } from "react";

export type PopTone = "lime" | "pink" | "aqua" | "butter";

/**
 * The single pop-up shell every dialog in the app renders through: a bottom sheet
 * with a pastel header band, a serif title and one sticky action area.
 * Each instance declares its own direction so wallet SDK markup stays untouched.
 */
export function PopSheet({
  open,
  onClose,
  kicker,
  title,
  subtitle,
  tone = "lime",
  locked = false,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  kicker: string;
  title: string;
  subtitle?: string;
  tone?: PopTone;
  locked?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <DrawerPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && !locked) onClose();
      }}
      shouldScaleBackground={false}
      direction="bottom"
    >
      <DrawerPrimitive.Portal>
        <DrawerPrimitive.Overlay className="pop-overlay" />
        <DrawerPrimitive.Content dir="ltr" lang="en" aria-describedby={undefined} className="pop-surface">
          <div className="pop-grab" aria-hidden />
          <DrawerPrimitive.Close className="pop-close" aria-label="Close" onClick={onClose}>
            <X className="h-4 w-4" />
          </DrawerPrimitive.Close>
          <header className={`pop-head pop-${tone}`}>
            <span className="kicker">{kicker}</span>
            <DrawerPrimitive.Title className="pop-title">{title}</DrawerPrimitive.Title>
            {subtitle ? <p className="pop-sub">{subtitle}</p> : null}
          </header>
          <div className="pop-body">{children}</div>
          {footer ? <div className="pop-foot">{footer}</div> : null}
        </DrawerPrimitive.Content>
      </DrawerPrimitive.Portal>
    </DrawerPrimitive.Root>
  );
}
