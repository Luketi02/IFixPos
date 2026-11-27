// @ts-check
import { defineConfig, devices } from '@playwright/test';

/**
 * Genera una marca temporal consistente (AAAA-MM-DD_HH-MM) compartida entre
 * el proceso principal y los workers para identificar cada corrida en Resultados/.
 */
function obtenerSelloEjecucion() {
  if (!process.env.PLAYWRIGHT_RUN_STAMP) {
    const ahora = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const fecha = `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`;
    const hora = `${pad(ahora.getHours())}-${pad(ahora.getMinutes())}`;
    process.env.PLAYWRIGHT_RUN_STAMP = `${fecha}_${hora}`;
  }
  return process.env.PLAYWRIGHT_RUN_STAMP;
}

const selloEjecucion = obtenerSelloEjecucion();

/**
 * Configuración de pruebas E2E de IFixPos (Playwright + JavaScript).
 * - Código de tests: ./Suite_Pruebas/Tests
 * - Resultados automáticos (HTML, JSON y evidencias): ./Suite_Pruebas/Resultados
 *
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './Suite_Pruebas/Tests',
  outputDir: `./Suite_Pruebas/Resultados/Evidencias_E2E_${selloEjecucion}`,
  /* Ejecución estrictamente secuencial para evitar colisiones sobre la BD local */
  fullyParallel: false,
  workers: 1,
  /* Evita dejar test.only olvidados en CI */
  forbidOnly: !!process.env.CI,
  /* Reintentos únicamente en CI */
  retries: process.env.CI ? 2 : 0,
  /* Timeout global por test */
  timeout: 90_000,
  expect: {
    timeout: 10_000,
  },
  /* Reportes automáticos guardados en Suite_Pruebas/Resultados con fecha y hora */
  reporter: [
    ['list'],
    [
      'html',
      {
        outputFolder: `./Suite_Pruebas/Resultados/Reporte_HTML_E2E_${selloEjecucion}`,
        open: 'never',
      },
    ],
    [
      'json',
      {
        outputFile: `./Suite_Pruebas/Resultados/Resultado_E2E_${selloEjecucion}.json`,
      },
    ],
  ],
  /* Opciones compartidas para todas las pruebas */
  use: {
    baseURL: 'http://localhost:5173',
    screenshot: 'only-on-failure',
    video: 'on-first-retry',
    trace: 'on-first-retry',
    locale: 'es-AR',
  },

  /* Navegador habilitado: únicamente Chromium */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
