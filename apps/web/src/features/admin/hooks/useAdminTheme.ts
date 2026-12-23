import { useEffect, useState } from 'react';

export type AdminTheme = 'dark' | 'light';
const KEY = 'agendaresolvida:admin-theme';

/** Tema do painel (persistido); aplica a classe `dark` no <html> enquanto o painel está aberto. */
export function useAdminTheme() {
  const [theme, setTheme] = useState<AdminTheme>(() =>
    typeof window !== 'undefined' && window.localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light',
  );

  useEffect(() => {
    window.localStorage.setItem(KEY, theme);
    const root = document.documentElement;
    const hadDark = root.classList.contains('dark');
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    return () => {
      root.classList.toggle('dark', hadDark);
      root.style.colorScheme = '';
    };
  }, [theme]);

  return { theme, toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) };
}
