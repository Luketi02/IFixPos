import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import useAuth from '../../context/useAuth';
import AdminSidebar from '../../components/navigation/AdminSidebar';
import UserProfileDropdown from '../../components/navigation/UserProfileDropdown';
import DetalleCompraModal from '../../components/sales/DetalleCompraModal';
import Paginacion from '../../components/common/Paginacion';
import { formatearMoneda } from '../../utils/productImages';
import logoEmpresa from '../../assets/img/itemLogoVentana.png';
import { API_BASE_URL } from '../../config/api';

const FILTER_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-[#F8FAFC] placeholder-slate-500 text-xs font-medium transition-all duration-200 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25';

/**
 * Pantalla del Portal del Cliente: Historial de Compras.
 *
 * Permite consultar y filtrar todas las compras realizadas en la tienda virtual
 * (espejando los parámetros de filtrado de Cobros y Pagos) y abrir el modal de detalle
 * con pasos a seguir y comprobante fiscal.
 * Nunca muestra identificadores internos de base de datos.
 */
export default function ClientPurchaseHistoryScreen() {
  const navigate = useNavigate();
  const { token } = useAuth();

  // Estado de datos
  const [compras, setCompras] = useState([]);
  const [resumen, setResumen] = useState({
    pagadas: 0,
    pendientes: 0,
    anuladas: 0,
    entregadas: 0,
    pendientes_entrega: 0,
    monto_total_pagado: '0.00'
  });
  const [mediosDisponibles, setMediosDisponibles] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // Filtros análogos a Cobros y Pagos
  const [busqueda, setBusqueda] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [estadoPago, setEstadoPago] = useState('TODOS');
  const [estadoEntrega, setEstadoEntrega] = useState('TODOS');
  const [metodoEntrega, setMetodoEntrega] = useState('TODOS');
  const [medioPago, setMedioPago] = useState('');

  // Paginación y modal de detalle
  const [paginaActual, setPaginaActual] = useState(1);
  const TAMANO_PAGINA = 10;
  const [compraSeleccionada, setCompraSeleccionada] = useState(null);

  // Auto-ocultar errores suavemente a los 6 segundos
  useEffect(() => {
    if (!errorMessage) return undefined;
    const t = setTimeout(() => setErrorMessage(''), 6000);
    return () => clearTimeout(t);
  }, [errorMessage]);

  const consultarHistorial = useCallback(
    async (override = null) => {
      if (!token) return;
      const fBusqueda = override ? override.busqueda : busqueda.trim();
      const fDesde = override ? override.fechaDesde : fechaDesde;
      const fHasta = override ? override.fechaHasta : fechaHasta;
      const fEstado = override ? override.estadoPago : estadoPago;
      const fEstadoEntrega = override ? override.estadoEntrega : estadoEntrega;
      const fEntrega = override ? override.metodoEntrega : metodoEntrega;
      const fMedio = override ? override.medioPago : medioPago;

      if (fDesde && fHasta && fDesde > fHasta) {
        setErrorMessage('La fecha desde no puede ser posterior a la fecha hasta.');
        return;
      }

      setCargando(true);
      setErrorMessage('');
      try {
        const params = {};
        if (fBusqueda) params.busqueda = fBusqueda;
        if (fDesde) params.fecha_desde = fDesde;
        if (fHasta) params.fecha_hasta = fHasta;
        if (fEstado && fEstado !== 'TODOS') params.estado_pago = fEstado;
        if (fEstadoEntrega && fEstadoEntrega !== 'TODOS') params.estado_entrega = fEstadoEntrega;
        if (fEntrega && fEntrega !== 'TODOS') params.metodo_entrega = fEntrega;
        if (fMedio) params.medio_pago = fMedio;

        const res = await axios.get(`${API_BASE_URL}/api/sales/compras/mis-compras/`, {
          headers: { Authorization: `Bearer ${token}` },
          params
        });

        setCompras(Array.isArray(res.data?.resultados) ? res.data.resultados : []);
        if (res.data?.resumen) {
          setResumen(res.data.resumen);
        }
        if (Array.isArray(res.data?.medios_disponibles) && !fMedio) {
          setMediosDisponibles(res.data.medios_disponibles);
        }
        setPaginaActual(1);
      } catch (err) {
        console.error('Error al cargar historial de compras:', err);
        const dataErr = err.response?.data;
        const msg =
          dataErr?.fecha_desde?.[0] ||
          dataErr?.error ||
          dataErr?.detail ||
          'No pudimos recuperar tu historial de compras en este momento.';
        setErrorMessage(msg);
      } finally {
        setCargando(false);
      }
    },
    [token, busqueda, fechaDesde, fechaHasta, estadoPago, estadoEntrega, metodoEntrega, medioPago]
  );

  // Carga inicial
  useEffect(() => {
    consultarHistorial({
      busqueda: '',
      fechaDesde: '',
      fechaHasta: '',
      estadoPago: 'TODOS',
      estadoEntrega: 'TODOS',
      metodoEntrega: 'TODOS',
      medioPago: ''
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const handleAplicarFiltros = (e) => {
    e.preventDefault();
    consultarHistorial();
  };

  const handleLimpiarFiltros = () => {
    setBusqueda('');
    setFechaDesde('');
    setFechaHasta('');
    setEstadoPago('TODOS');
    setEstadoEntrega('TODOS');
    setMetodoEntrega('TODOS');
    setMedioPago('');
    consultarHistorial({
      busqueda: '',
      fechaDesde: '',
      fechaHasta: '',
      estadoPago: 'TODOS',
      estadoEntrega: 'TODOS',
      metodoEntrega: 'TODOS',
      medioPago: ''
    });
  };

  const hayFiltrosActivos = Boolean(
    busqueda.trim() ||
      fechaDesde ||
      fechaHasta ||
      estadoPago !== 'TODOS' ||
      estadoEntrega !== 'TODOS' ||
      metodoEntrega !== 'TODOS' ||
      medioPago
  );

  const comprasPaginadas = useMemo(() => {
    const inicio = (paginaActual - 1) * TAMANO_PAGINA;
    return compras.slice(inicio, inicio + TAMANO_PAGINA);
  }, [compras, paginaActual]);

  const renderBadgeEstado = (compra) => {
    if (compra.anulada) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
          Cancelada
        </span>
      );
    }
    if (compra.pagada) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          Pagada
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
        Pendiente
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-[#F8FAFC] font-sans flex flex-col md:flex-row selection:bg-cyan-500/30 selection:text-cyan-200">
      <AdminSidebar activeMenu="client-purchases" />

      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className="h-16 border-b border-slate-800 bg-[#1E293B]/70 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <img
              src={logoEmpresa}
              alt="Logo IFixPos"
              className="w-8 h-8 object-contain drop-shadow-[0_2px_8px_rgba(6,182,212,0.4)]"
            />
            <span className="text-xs font-mono text-cyan-400 font-semibold">
              Historial de Compras
            </span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('/tienda')}
              className="px-3.5 py-1.5 rounded-lg border border-slate-700/80 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              Ir a la Tienda
            </button>
            <UserProfileDropdown align="right" />
          </div>
        </header>

        <main className="flex-1 p-6 sm:p-10 max-w-6xl mx-auto w-full">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="space-y-6"
          >
            {/* Cabecera */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#F8FAFC]">
                  Historial de Compras
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  Consultá todas tus compras realizadas, filtrá por fecha o estado y accedé al detalle completo y comprobantes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/tienda')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 text-sm font-bold transition-all shadow-[0_0_18px_rgba(6,182,212,0.3)] cursor-pointer"
              >
                <span>🛍️</span>
                <span>Explorar Tienda</span>
              </button>
            </div>

            {/* Tarjetas KPI */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-[#1E293B] border border-slate-700/70">
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  Compras Encontradas
                </p>
                <p className="text-2xl font-black text-white mt-1">{compras.length}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1E293B] border border-emerald-500/25">
                <p className="text-[11px] uppercase tracking-wider text-emerald-300/80 font-semibold">
                  Pagadas
                </p>
                <p className="text-2xl font-black text-emerald-400 mt-1">{resumen.pagadas}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1E293B] border border-amber-500/25">
                <p className="text-[11px] uppercase tracking-wider text-amber-300/80 font-semibold">
                  Pendientes de Abono
                </p>
                <p className="text-2xl font-black text-amber-400 mt-1">{resumen.pendientes}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#1E293B] border border-cyan-500/25">
                <p className="text-[11px] uppercase tracking-wider text-cyan-300/80 font-semibold">
                  Total Acreditado
                </p>
                <p className="text-xl sm:text-2xl font-black text-cyan-400 mt-1 font-mono">
                  {formatearMoneda(resumen.monto_total_pagado)}
                </p>
              </div>
            </div>

            {/* Panel de Filtros (análogos a Cobros y Pagos) */}
            <form
              onSubmit={handleAplicarFiltros}
              className="p-5 rounded-2xl bg-[#1E293B] border border-slate-700/80 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Código de Seguridad o Producto
                  </label>
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por código o nombre del artículo..."
                    className={FILTER_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Fecha Desde
                  </label>
                  <input
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => setFechaDesde(e.target.value)}
                    className={FILTER_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Fecha Hasta
                  </label>
                  <input
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => setFechaHasta(e.target.value)}
                    className={FILTER_CLASS}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Estado de Pago
                  </label>
                  <select
                    value={estadoPago}
                    onChange={(e) => setEstadoPago(e.target.value)}
                    className={`${FILTER_CLASS} cursor-pointer`}
                  >
                    <option value="TODOS">Todos los estados</option>
                    <option value="PAGADO">Pagada / Acreditada</option>
                    <option value="PENDIENTE">Pendiente de abono</option>
                    <option value="ANULADO">Cancelada</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Estado de Entrega
                  </label>
                  <select
                    value={estadoEntrega}
                    onChange={(e) => setEstadoEntrega(e.target.value)}
                    className={`${FILTER_CLASS} cursor-pointer`}
                  >
                    <option value="TODOS">Todas las entregas</option>
                    <option value="ENTREGADO">Entregadas</option>
                    <option value="PENDIENTE_RETIRO">Pendiente de retiro en local</option>
                    <option value="PENDIENTE_ENVIO">Pendiente de envío a domicilio</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Modalidad de Entrega
                  </label>
                  <select
                    value={metodoEntrega}
                    onChange={(e) => setMetodoEntrega(e.target.value)}
                    className={`${FILTER_CLASS} cursor-pointer`}
                  >
                    <option value="TODOS">Todas las modalidades</option>
                    <option value="RETIRO">Retiro en local</option>
                    <option value="ENVIO">Envío a domicilio</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Medio de Pago
                  </label>
                  <select
                    value={medioPago}
                    onChange={(e) => setMedioPago(e.target.value)}
                    className={`${FILTER_CLASS} cursor-pointer`}
                  >
                    <option value="">Todos los medios</option>
                    {mediosDisponibles.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-700/60">
                {hayFiltrosActivos && (
                  <button
                    type="button"
                    onClick={handleLimpiarFiltros}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
                <button
                  type="submit"
                  disabled={cargando}
                  className="px-5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs transition-all shadow-lg shadow-cyan-500/20 cursor-pointer disabled:opacity-50"
                >
                  {cargando ? 'Consultando...' : 'Aplicar Filtros'}
                </button>
              </div>
            </form>

            {/* Listado de Compras */}
            <div className="rounded-2xl bg-[#1E293B] border border-slate-700/80 overflow-hidden">
              {cargando ? (
                <div className="p-8 space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-slate-800/70 animate-pulse border border-slate-700/50"
                    />
                  ))}
                </div>
              ) : compras.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-800 border border-slate-700 flex items-center justify-center text-2xl">
                    🛒
                  </div>
                  <h3 className="text-base font-bold text-white">
                    {hayFiltrosActivos
                      ? 'No encontramos compras con esos filtros'
                      : 'Todavía no realizaste compras'}
                  </h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    {hayFiltrosActivos
                      ? 'Probá ampliando el rango de fechas o limpiando los criterios de búsqueda.'
                      : 'Cuando compres repuestos o accesorios desde nuestra tienda virtual, podrás consultar aquí el estado y comprobantes de cada pedido.'}
                  </p>
                  {hayFiltrosActivos ? (
                    <button
                      type="button"
                      onClick={handleLimpiarFiltros}
                      className="mt-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-bold transition-colors cursor-pointer"
                    >
                      Mostrar todas mis compras
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => navigate('/tienda')}
                      className="mt-2 px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black transition-colors cursor-pointer"
                    >
                      Explorar Tienda
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-700/80 bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-400 font-bold">
                          <th className="py-3.5 px-4">Fecha</th>
                          <th className="py-3.5 px-4">Código de Seguridad</th>
                          <th className="py-3.5 px-4">Productos</th>
                          <th className="py-3.5 px-4">Entrega</th>
                          <th className="py-3.5 px-4">Medio de Pago</th>
                          <th className="py-3.5 px-4">Estado</th>
                          <th className="py-3.5 px-4 text-right">Total</th>
                          <th className="py-3.5 px-4 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800 text-xs">
                        {comprasPaginadas.map((compra, idx) => {
                          const primerItem = compra.items?.[0]?.nombre || 'Compra de tienda';
                          const extras = Math.max(0, (compra.items?.length || 1) - 1);
                          const esEnvio = String(compra.metodo_entrega || '').toUpperCase() === 'ENVIO';

                          return (
                            <tr
                              key={`${compra.codigo_seguridad || 'compra'}-${idx}`}
                              className="hover:bg-slate-800/45 transition-colors"
                            >
                              <td className="py-3.5 px-4 font-mono text-slate-300 whitespace-nowrap">
                                {compra.fecha_venta}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-cyan-400 whitespace-nowrap">
                                {compra.codigo_seguridad || '—'}
                              </td>
                              <td className="py-3.5 px-4 max-w-[230px]">
                                <p className="font-semibold text-white truncate" title={primerItem}>
                                  {primerItem}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {compra.cantidad_items}{' '}
                                  {compra.cantidad_items === 1 ? 'unidad' : 'unidades'}
                                  {extras > 0 ? ` (+${extras} artículo${extras > 1 ? 's' : ''})` : ''}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <div className="flex flex-col gap-1 items-start">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                      compra.entregada || compra.estado_entrega === 'ENTREGADO'
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                        : esEnvio
                                          ? 'bg-violet-500/15 text-violet-300 border-violet-500/30'
                                          : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/25'
                                    }`}
                                  >
                                    <span>
                                      {compra.entregada || compra.estado_entrega === 'ENTREGADO'
                                        ? '✅'
                                        : esEnvio
                                          ? '🚚'
                                          : '🏪'}
                                    </span>
                                    <span>
                                      {compra.entregada || compra.estado_entrega === 'ENTREGADO'
                                        ? 'Entregada'
                                        : esEnvio
                                          ? 'Envío pendiente'
                                          : 'Retiro pendiente'}
                                    </span>
                                  </span>
                                </div>
                              </td>
                              <td className="py-3.5 px-4 text-slate-200 font-medium whitespace-nowrap">
                                {compra.medio_pago}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {renderBadgeEstado(compra)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono font-black text-white whitespace-nowrap">
                                {formatearMoneda(compra.total)}
                              </td>
                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setCompraSeleccionada(compra)}
                                  className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 font-bold text-xs transition-all cursor-pointer"
                                >
                                  Ver detalle
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {compras.length > TAMANO_PAGINA && (
                    <div className="px-4 py-3 border-t border-slate-800">
                      <Paginacion
                        paginaActual={paginaActual}
                        totalItems={compras.length}
                        tamanoPagina={TAMANO_PAGINA}
                        onCambiarPagina={setPaginaActual}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </main>
      </div>

      {/* Alerta Flotante de Error (auto-desaparece a los 6 s) */}
      <div className="fixed bottom-6 left-6 z-50 flex flex-col gap-2 pointer-events-none max-w-md">
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              key="error-historial"
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: 0.95 }}
              transition={{ duration: 0.25 }}
              role="alert"
              className="pointer-events-auto p-4 rounded-2xl bg-rose-950/90 border border-rose-500/50 text-rose-200 text-xs sm:text-sm font-medium flex items-center justify-between shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-rose-400 text-base">⚠️</span>
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage('')}
                className="text-rose-400 hover:text-rose-200 p-1 ml-2 text-xs font-mono cursor-pointer"
                aria-label="Cerrar alerta"
              >
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modal de Detalle de Compra */}
      <DetalleCompraModal
        isOpen={Boolean(compraSeleccionada)}
        onClose={() => setCompraSeleccionada(null)}
        compra={compraSeleccionada}
      />
    </div>
  );
}
