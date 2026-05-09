"use client";

import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/use-auth";
import { useIsMobile } from "@/hooks/use-mobile";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const isMobile = useIsMobile();

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <AuthProvider>
        <TooltipProvider>
          {children}
          <Toaster
            closeButton
            expand
            offset={isMobile ? "1rem" : "1.5rem"}
            position={isMobile ? "bottom-center" : "top-right"}
            richColors
            visibleToasts={4}
          />
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
