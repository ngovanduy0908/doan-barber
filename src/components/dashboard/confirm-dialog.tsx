"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type ConfirmCopy = { title: string; desc: string; cta: string; destructive?: boolean };

export function ConfirmDialog({ copy, pending, onClose, onConfirm }: { copy: ConfirmCopy | null; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <Dialog open={!!copy} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {copy && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.desc}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" disabled={pending} />}>Hủy</DialogClose>
              <Button variant={copy.destructive ? "destructive" : "default"} disabled={pending} onClick={onConfirm}>
                {pending && <Loader2 className="size-4 animate-spin" />}
                {copy.cta}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
