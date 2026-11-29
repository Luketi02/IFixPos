import { createContext, useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import useAuth from './useAuth';
import { API_BASE_URL } from '../config/api';

export const THEME_STORAGE_KEY = 'ifixpos_theme';

export const ThemeContext = createContext({
  theme: 'dark',
  isDark: true,
  isLight: false,
  setTheme: () => {},
  toggleTheme: () => {}
});

function leerTemaInicial() {
  try {
    const guardado = localStorage.getItem(THEME_STORAGE_KEY);
    if (guardado === 'light' || guardado === 'dark') {
      return guardado;
    }
  } catch {
    // Entornos sin acceso a localStorage
  }
  return 'dark';
}

function aplicarTemaAlDocumento(tema) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  const esOscuro = tema !== 'light';
  html.setAttribute('data-theme', esOscuro ? 'dark' : 'light');
  html.classList.toggle('dark', esOscuro);
  html.classList.toggle('light', !esOscuro);
  html.style.colorScheme = esOscuro ? 'dark' : 'light';
}

/**
 * Proveedor Global de Tema (Modo Oscuro / Modo Claro) para todo IFixPos.
 *
 * - Aplica `data-theme="light" | "dark"` en `<html>` de forma inmediata.
 * - Persiste en `localStorage` y sincroniza entre pestañas del navegador.
 * - Si el usuario está autenticado, sincroniza automáticamente con
 *   `PreferenciasUsuario.modo_oscuro` en el backend sin bloquear la UI.
 */
export function ThemeProvider({ children }) {
  const { token, user, isAuthenticated } = useAuth();
  const [theme, setThemeState] = useState(leerTemaInicial);
  const preferenciasCacheRef = useRef({ noti_c: true, noti_w: false });
  const usuarioSincronizadoRef = useRef(null);

  // Aplicar al DOM cada vez que cambia el tema
  useEffect(() => {
    aplicarTemaAlDocumento(theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignorar fallo de cuota/modo privado
    }
  }, [theme]);

  // Sincronización multi-pestaña vía evento storage
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        setThemeState(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Al iniciar sesión con un usuario, cargar su preferencia `modo_oscuro` desde BD
  useEffect(() => {
    const idUsuario = user?.id_usuario || user?.email || null;
    if (!isAuthenticated || !token || !idUsuario) {
      usuarioSincronizadoRef.current = null;
      return;
    }
    if (usuarioSincronizadoRef.current === idUsuario) {
      return;
    }

    let cancelado = false;
    usuarioSincronizadoRef.current = idUsuario;

    axios
      .get(`${API_BASE_URL}/api/auth/perfil/preferencias/`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      .then((res) => {
        if (cancelado || !res.data) return;
        preferenciasCacheRef.current = {
          noti_c: res.data.noti_c !== undefined ? Boolean(res.data.noti_c) : true,
          noti_w: res.data.noti_w !== undefined ? Boolean(res.data.noti_w) : false
        };
        if (res.data.modo_oscuro !== undefined) {
          const temaServidor = res.data.modo_oscuro ? 'dark' : 'light';
          setThemeState(temaServidor);
        }
      })
      .catch(() => {
        // Silencioso: si el usuario aún no completó onboarding o falla red, conserva localStorage
      });

    return () => {
      cancelado = true;
    };
  }, [isAuthenticated, token, user?.id_usuario, user?.email]);

  const persistirEnBackend = useCallback(
    (nuevoTema) => {
      if (!isAuthenticated || !token) return;
      const modoOscuro = nuevoTema === 'dark';
      axios
        .put(
          `${API_BASE_URL}/api/auth/perfil/preferencias/`,
          {
            noti_c: preferenciasCacheRef.current.noti_c,
            noti_w: preferenciasCacheRef.current.noti_w,
            modo_oscuro: modoOscuro
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }
        )
        .then((res) => {
          if (res.data) {
            preferenciasCacheRef.current = {
              noti_c: Boolean(res.data.noti_c),
              noti_w: Boolean(res.data.noti_w)
            };
          }
        })
        .catch(() => {
          // Persistencia optimista en segundo plano
        });
    },
    [isAuthenticated, token]
  );

  const setTheme = useCallback(
    (nuevoTema, { sincronizarBackend = true } = {}) => {
      const normalizado = nuevoTema === 'light' ? 'light' : 'dark';
      setThemeState(normalizado);
      if (sincronizarBackend) {
        persistirEnBackend(normalizado);
      }
    },
    [persistirEnBackend]
  );

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const siguiente = prev === 'dark' ? 'light' : 'dark';
      persistirEnBackend(siguiente);
      return siguiente;
    });
  }, [persistirEnBackend]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        isLight: theme === 'light',
        setTheme,
        toggleTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
