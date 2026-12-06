'use client';
import { useApp } from '@/context/AppContext';

/* Small message at the bottom of the screen, with an Undo button when the action can be reversed. */
export default function Toast() {
  const { toast, setToast } = useApp();
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      <span>{toast.text}</span>
      {toast.undo && <button onClick={toast.undo}>Undo</button>}
      <button className="x" aria-label="Dismiss" onClick={() => setToast(null)}>×</button>
    </div>
  );
}
