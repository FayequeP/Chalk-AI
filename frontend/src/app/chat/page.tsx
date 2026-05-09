import { AppShell } from "@/components/layout/app-shell";
import { EphemeralChat } from "@/components/features/ephemeral-chat";

export default function ChatPage() {
  return (
    <AppShell activeHref="/chat" title="Ask for Help" userRole="student">
      <EphemeralChat />
    </AppShell>
  );
}
