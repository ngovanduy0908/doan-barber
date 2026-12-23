"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export const PrintButton = () => (
  <div className="mb-4 flex justify-center gap-2 print:hidden">
    <Button className="h-10 px-5" onClick={() => window.print()}>
      <Printer className="size-4" /> In phiếu lương
    </Button>
    <Button variant="outline" className="h-10 px-5" onClick={() => window.close()}>
      Đóng
    </Button>
  </div>
);
