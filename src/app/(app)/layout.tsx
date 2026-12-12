import { AppShell } from "@/components/app-shell";
import { PrivacyProvider } from "@/components/privacy-provider";

export default function AppLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <PrivacyProvider>
      <AppShell>{children}</AppShell>
    </PrivacyProvider>
  );
}
