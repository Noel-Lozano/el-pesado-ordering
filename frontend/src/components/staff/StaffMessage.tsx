import type { ReactNode } from "react";

// Full-screen centred message: pairing states and the start-of-shift gate.
export function StaffMessage({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-6 py-10 text-center">
      <h1 className="font-display text-4xl font-normal">{title}</h1>
      {body && <p className="text-xl font-bold text-muted">{body}</p>}
      {children}
    </main>
  );
}
