/* App-wide toast: const toast = useToast(); toast('Saved'); */
import { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(() => {});

export function ToastProvider({ children, duration = 2700 }) {
  const [msg, setMsg] = useState(null); // { text, id }
  const timer = useRef();
  const toast = useCallback((text) => {
    clearTimeout(timer.current);
    setMsg({ text, id: Date.now() }); // new id → remount → animation restarts
    timer.current = setTimeout(() => setMsg(null), duration);
  }, [duration]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div key={msg?.id} className="toast" role="status" aria-live="polite" hidden={!msg}>{msg?.text}</div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
