import { MoonIcon, SunIcon } from './Icons';
import { useTheme } from '../theme/ThemeProvider';

interface ThemeToggleProps {
  size?: number;
  className?: string;
}

export function ThemeToggle({ size = 17, className }: ThemeToggleProps) {
  const { darkMode, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
      title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
      className={
        className ??
        'btn-press inline-flex items-center justify-center h-9 w-9 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer shrink-0'
      }
    >
      {darkMode ? <SunIcon size={size} /> : <MoonIcon size={size} />}
    </button>
  );
}
