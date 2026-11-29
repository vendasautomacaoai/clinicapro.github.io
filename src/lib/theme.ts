export function applyClinicTheme(primaryColor?: string, secondaryColor?: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const primary = primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor) ? primaryColor : '#0EA5E9';
  const secondary =
    secondaryColor && /^#[0-9a-fA-F]{6}$/.test(secondaryColor) ? secondaryColor : '#0284C7';
  root.style.setProperty('--clinic-primary', primary);
  root.style.setProperty('--clinic-secondary', secondary);
}
