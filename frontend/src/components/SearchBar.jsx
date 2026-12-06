'use client';
import { useApp } from '@/context/AppContext';

/* Controlled search box: the text lives in the shared app state so the top bar can fill it too. */
export default function SearchBar({ placeholder }) {
  const { search, setSearch } = useApp();
  return (
    <input className="search" type="search" placeholder={placeholder} autoComplete="off" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
  );
}
