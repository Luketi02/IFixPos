import PropTypes from 'prop-types';
import useTheme from '../../context/useTheme';

/**
 * Switch animado tipo checkbox/pill para alternar entre Modo Oscuro y Modo Claro.
 *
 * En lugar de un círculo liso, la perilla deslizante muestra:
 * - Luna creciente (Modo Oscuro)
 * - Sol radiante (Modo Claro)
 *
 * Accesible por teclado (`input[type="checkbox"]` con `role="switch"`).
 */
export default function ThemeToggleSwitch({
  size = 'compact',
  className = '',
  checked: checkedProp,
  onChange: onChangeProp
}) {
  const { isLight, toggleTheme } = useTheme();

  // Soporta uso conectado automáticamente al ThemeContext o controlado (ej. Preferencias)
  const estaEnClaro = checkedProp !== undefined ? Boolean(checkedProp) : isLight;
  const handleChange = () => {
    if (typeof onChangeProp === 'function') {
      onChangeProp(!estaEnClaro);
    } else {
      toggleTheme();
    }
  };

  const esGrande = size === 'default';
  const trackSize = esGrande ? 'w-16 h-8' : 'w-14 h-7';
  const thumbSize = esGrande ? 'w-6 h-6' : 'w-5 h-5';
  const thumbTranslate = estaEnClaro
    ? esGrande
      ? 'translate-x-8'
      : 'translate-x-7'
    : 'translate-x-0';

  return (
    <label
      data-preserve-contrast="true"
      className={`relative inline-flex items-center cursor-pointer select-none shrink-0 ${className}`}
      title={estaEnClaro ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro'}
    >
      <input
        type="checkbox"
        role="switch"
        aria-checked={estaEnClaro}
        aria-label={estaEnClaro ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
        checked={estaEnClaro}
        onChange={handleChange}
        className="sr-only peer"
      />

      {/* Riel temático */}
      <span
        className={`relative inline-flex items-center p-1 rounded-full border transition-all duration-300 peer-focus-visible:ring-2 peer-focus-visible:ring-cyan-400 peer-focus-visible:ring-offset-1 ${trackSize} ${
          estaEnClaro
            ? 'bg-gradient-to-r from-sky-300 via-sky-200 to-amber-200 border-amber-400/80 shadow-[0_0_12px_rgba(251,191,36,0.35)]'
            : 'bg-gradient-to-r from-[#0B1120] via-slate-900 to-indigo-950 border-cyan-500/45 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
        }`}
      >
        {/* Decoración ambiental sutil dentro del riel */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute right-2 flex items-center gap-0.5 transition-opacity duration-300 ${
            estaEnClaro ? 'opacity-0' : 'opacity-80'
          }`}
        >
          <span className="w-1 h-1 rounded-full bg-cyan-300/80" />
          <span className="w-0.5 h-0.5 rounded-full bg-indigo-200/80 -translate-y-1" />
        </span>

        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-2 flex items-center transition-opacity duration-300 ${
            estaEnClaro ? 'opacity-90' : 'opacity-0'
          }`}
        >
          <span className="w-2.5 h-1 rounded-full bg-white/80 blur-[0.3px]" />
        </span>

        {/* Perilla deslizante con Luna (Dark) o Sol (Light) */}
        <span
          className={`relative z-10 flex items-center justify-center rounded-full shadow-md transition-all duration-300 ease-out transform ${thumbSize} ${thumbTranslate} ${
            estaEnClaro
              ? 'bg-amber-400 text-amber-950 shadow-[0_0_10px_rgba(245,158,11,0.75)] rotate-180'
              : 'bg-slate-800 text-cyan-300 border border-cyan-400/50 shadow-[0_0_10px_rgba(6,182,212,0.5)] rotate-0'
          }`}
        >
          {estaEnClaro ? (
            /* Ícono Sol (Modo Claro) */
            <svg
              className={esGrande ? 'w-4 h-4' : 'w-3.5 h-3.5'}
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4.5" />
              <path
                d="M12 2.25v2.25M12 19.5v2.25M4.22 4.22l1.59 1.59M18.19 18.19l1.59 1.59M2.25 12H4.5M19.5 12h2.25M4.22 19.78l1.59-1.59M18.19 5.81l1.59-1.59"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            /* Ícono Luna Creciente (Modo Oscuro) */
            <svg
              className={esGrande ? 'w-3.5 h-3.5' : 'w-3 h-3'}
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" />
            </svg>
          )}
        </span>
      </span>
    </label>
  );
}

ThemeToggleSwitch.propTypes = {
  size: PropTypes.oneOf(['compact', 'default']),
  className: PropTypes.string,
  checked: PropTypes.bool,
  onChange: PropTypes.func
};
