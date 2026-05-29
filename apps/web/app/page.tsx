import { redirect } from 'next/navigation';

// Root page — middleware handles the actual redirect logic.
// This is a fallback for any edge cases.
export default function RootPage() {
  redirect('/login');
}
