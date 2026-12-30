import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";

/**
 * In-app replacement for window.alert / window.confirm. Browsers silently block those
 * when the app runs in another site's frame, which is how itch.io shows it.
 */
interface DialogRequest {
  message: string;
  /** Set for a yes/no question; absent for a notice. */
  confirmLabel?: string;
  resolve: (ok: boolean) => void;
}

let present: ((request: DialogRequest) => void) | null = null;

function request(message: string, confirmLabel?: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!present) return resolve(false);
    present({ message, confirmLabel, resolve });
  });
}

export function showNotice(message: string): void {
  void request(message);
}

export function askConfirm(message: string, confirmLabel: string): Promise<boolean> {
  return request(message, confirmLabel);
}

export function AppDialogHost() {
  const [current, setCurrent] = useState<DialogRequest | null>(null);

  useEffect(() => {
    present = (next) =>
      setCurrent((previous) => {
        previous?.resolve(false);
        return next;
      });
    return () => {
      present = null;
    };
  }, []);

  const close = (ok: boolean) => {
    current?.resolve(ok);
    setCurrent(null);
  };

  return (
    <AlertDialog open={current !== null} onOpenChange={(open) => !open && close(false)}>
      {current && (
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {current.confirmLabel ? "Are you sure?" : "Hold up"}
            </AlertDialogTitle>
            <AlertDialogDescription>{current.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            {current.confirmLabel && <AlertDialogCancel>Cancel</AlertDialogCancel>}
            <AlertDialogAction onClick={() => close(true)}>
              {current.confirmLabel ?? "Got it"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      )}
    </AlertDialog>
  );
}
