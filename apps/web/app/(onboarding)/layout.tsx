export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#080e1e] px-4 py-10">
      <div className="w-full max-w-md mx-auto">{children}</div>
    </div>
  );
}
