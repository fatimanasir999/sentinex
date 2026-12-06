'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';

/* No separate front page: signed-in users go to the dashboard, everyone else to the login. */
export default function Home() {
  const router = useRouter();
  const { ready, token } = useApp();
  useEffect(() => { if (ready) router.replace(token ? '/dashboard' : '/login'); }, [ready, token, router]);
  return null;
}
