import AccessGuard from "@/components/AccessGuard";

export default function Topik2Layout({ children }: { children: React.ReactNode }) {
  return (
    <AccessGuard requiredScope="topik2" allowPreview>
      {children}
    </AccessGuard>
  );
}