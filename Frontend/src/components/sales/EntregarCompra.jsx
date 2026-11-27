import { useState, useEffect, useCallback } from 'react';
import PropTypes from 'prop-types';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import useAuth from '../../context/useAuth';
import { formatearMoneda } from '../../utils/productImages';
import { API_BASE_URL } from '../../config/api';

/**
 * Componente de Entrega Física de Compras de Tienda (habilitado para Admin y Técnico).
 *
 * Permite localizar compras mediante Código de Seguridad, DNI o Correo del cliente,
 * verificar identidad + listado exacto de productos, confirmar la entrega física
 * (Retiro en local o Envío a domicilio) y emitir el comprobante de cierre.
 */
export default function EntregarCompra({ onAlerta, codigoInicial = '' }) {
  const { token } = useAuth();

  // Criterio de búsqueda: 'TOKEN' | 'DNI' | 'EMAIL'
  const [modoBusqueda, setModoBusqueda] = useState('TOKEN');
  const [valorBusqueda, setValorBusqueda] = useState(codigoInicial || '');
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [cargando, setCargando] = useState(false);

  const [comprasEncontradas, setComprasEncontradas] = useState([]);
  const [compraActiva, setCompraActiva] = useState(null);

  // Datos de validación al entregar
  const [receptorNombre, setReceptorNombre] = useState('');
  const [receptorDni, setReceptorDni] = useState('');
  const [observacionEntrega, setObservacionEntrega] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [ticketEntrega, setTicketEntrega] = useState(null);

  const [alertaLocal, setAlertaLocal] = useState(null);

  const dispararMensaje = useCallback(
    (tipo, mensaje) => {
      if (typeof onAlerta === 'function') {
        onAlerta(tipo, mensaje);
      } else {
        setAlertaLocal({ tipo, mensaje });
        setTimeout(() => setAlertaLocal(null), 6000);
      }
    },
    [onAlerta]
  );

  const ejecutarBusqueda = useCallback(
    async ({ modo = modoBusqueda, valor = valorBusqueda, pendientes = soloPendientes } = {}) => {
      if (!token) return;
      setCargando(true);
      setTicketEntrega(null);
      try {
        const params = { solo_pendientes: pendientes ? 'true' : 'false' };
        const limpio = String(valor || '').trim();
        if (limpio) {
          if (modo === 'TOKEN') params.codigo_seguridad = limpio;
          else if (modo === 'DNI') params.dni_cliente = limpio;
          else if (modo === 'EMAIL') params.email_cliente = limpio;
        }

        const res = await axios.get(`${API_BASE_URL}/api/sales/compras/entregar/`, {
          params,
          headers: { Authorization: `Bearer ${token}` }
        });
        const lista = Array.isArray(res.data?.resultados) ? res.data.resultados : [];
        setComprasEncontradas(lista);

        if (lista.length === 1) {
          seleccionarCompra(lista[0]);
        } else {
          setCompraActiva(null);
        }

        if (lista.length === 0 && limpio) {
          dispararMensaje(
            'error',
            'No se encontraron compras que coincidan con ese criterio. Probá desactivar "Solo pendientes".'
          );
        }
      } catch (err) {
        console.error('Error al buscar compras para entrega:', err);
        const msg = err.response?.data?.error || 'No fue posible consultar las compras para entrega.';
        dispararMensaje('error', msg);
      } finally {
        setCargando(false);
      }
    },
    [token, modoBusqueda, valorBusqueda, soloPendientes, dispararMensaje]
  );

  const seleccionarCompra = (compra) => {
    setCompraActiva(compra);
    setTicketEntrega(null);
    setReceptorNombre(compra?.cliente?.nombre_completo || '');
    setReceptorDni(compra?.cliente?.dni && compra.cliente.dni !== 'S/D' ? compra.cliente.dni : '');
    setObservacionEntrega(
      String(compra?.metodo_entrega || '').toUpperCase() === 'ENVIO'
        ? 'Pedido despachado y entregado en el domicilio del cliente.'
        : 'Productos verificados y entregados al cliente en mostrador.'
    );
  };

  // Carga inicial (o búsqueda inmediata si llega codigoInicial desde Cobros y Pagos)
  useEffect(() => {
    if (codigoInicial) {
      setModoBusqueda('TOKEN');
      setValorBusqueda(codigoInicial);
      setSoloPendientes(false);
      ejecutarBusqueda({ modo: 'TOKEN', valor: codigoInicial, pendientes: false });
    } else {
      ejecutarBusqueda({ modo: 'TOKEN', valor: '', pendientes: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigoInicial, token]);

  const handleSubmitBusqueda = (e) => {
    e.preventDefault();
    ejecutarBusqueda();
  };

  const handleConfirmarEntrega = async (e) => {
    e.preventDefault();
    if (!compraActiva || !compraActiva.puede_entregar || confirmando) return;

    setConfirmando(true);
    try {
      const res = await axios.post(
        `${API_BASE_URL}/api/sales/compras/entregar/${compraActiva.id_venta}/`,
        {
          receptor_nombre: receptorNombre.trim(),
          receptor_dni: receptorDni.trim(),
          observacion_entrega: observacionEntrega.trim()
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const compraActualizada = res.data?.compra || {
        ...compraActiva,
        estado_entrega: 'ENTREGADO',
        estado_entrega_legible: 'Entregado',
        puede_entregar: false
      };

      setCompraActiva(compraActualizada);
      setTicketEntrega(compraActualizada);
      setComprasEncontradas((prev) =>
        prev.map((c) => (c.id_venta === compraActualizada.id_venta ? compraActualizada : c))
      );
      dispararMensaje('success', res.data?.mensaje || 'Entrega de compra confirmada con éxito.');
    } catch (err) {
      console.error('Error al confirmar entrega de compra:', err);
      const msg = err.response?.data?.error || 'No pudimos confirmar la entrega en este momento.';
      dispararMensaje('error', msg);
    } finally {
      setConfirmando(false);
    }
  };

  const renderBadgeEntrega = (estadoEntrega) => {
    const est = String(estadoEntrega || '').toUpperCase();
    if (est === 'ENTREGADO') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          ✅ Entregado
        </span>
      );
    }
    if (est === 'PENDIENTE_ENVIO') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30">
          🚚 Pendiente de Envío
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
        🏪 Pendiente de Retiro
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Alerta local de respaldo */}
      <AnimatePresence>
        {alertaLocal && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className={`p-4 rounded-xl border text-xs font-semibold ${
              alertaLocal.tipo === 'error'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
            }`}
          >
            {alertaLocal.mensaje}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Panel de Búsqueda (Código de Seguridad, DNI o Correo — habilitado para Admin y Técnico) */}
      <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 text-[11px] font-mono border border-cyan-500/30 mb-1.5">
              Mostrador y Despacho de Tienda
            </span>
            <h2 className="text-xl font-black text-white">Entregar Compra de Productos</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Buscá la orden por Código de Seguridad, DNI o Correo del cliente, verificá los productos y confirmá la entrega física.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={soloPendientes}
              onChange={(e) => {
                const val = e.target.checked;
                setSoloPendientes(val);
                ejecutarBusqueda({ pendientes: val });
              }}
              className="rounded border-slate-600 bg-slate-900 text-cyan-400 focus:ring-cyan-400"
            />
            <span>Mostrar solo pendientes de entrega</span>
          </label>
        </div>

        {/* Selector de criterio */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'TOKEN', label: '🔑 Código de Seguridad', placeholder: 'Ej: A1B2C3D4E5' },
            { id: 'DNI', label: '🪪 DNI del Cliente', placeholder: 'Ej: 35111222' },
            { id: 'EMAIL', label: '📧 Correo Electrónico', placeholder: 'Ej: cliente@gmail.com' }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setModoBusqueda(tab.id);
                setValorBusqueda('');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                modoBusqueda === tab.id
                  ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300 shadow-sm shadow-cyan-500/20'
                  : 'bg-slate-900/70 border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmitBusqueda} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={valorBusqueda}
            onChange={(e) => setValorBusqueda(e.target.value)}
            placeholder={
              modoBusqueda === 'TOKEN'
                ? 'Ingresá el código de seguridad de la compra (o dejá vacío para listar)...'
                : modoBusqueda === 'DNI'
                  ? 'Ingresá el DNI del comprador...'
                  : 'Ingresá el correo electrónico del comprador...'
            }
            className="flex-1 px-4 py-3 rounded-xl bg-[#0F172A] border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/25"
          />
          <button
            type="submit"
            disabled={cargando}
            className="px-6 py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs uppercase tracking-wider shadow-lg shadow-cyan-500/20 transition-all cursor-pointer disabled:opacity-50"
          >
            {cargando ? 'Buscando...' : 'Buscar Compra'}
          </button>
        </form>
      </div>

      {/* Resultados encontrados */}
      {comprasEncontradas.length > 0 && !compraActiva && (
        <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl overflow-hidden shadow-xl">
          <div className="px-5 py-3.5 border-b border-slate-700/80 bg-slate-900/50 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Compras encontradas ({comprasEncontradas.length})
            </span>
            <span className="text-[11px] text-slate-400">Seleccioná una orden para validar y entregar</span>
          </div>
          <div className="divide-y divide-slate-800">
            {comprasEncontradas.map((c) => (
              <div
                key={c.id_venta}
                className="p-4 hover:bg-slate-800/45 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-black text-cyan-400 text-sm">
                      {c.codigo_seguridad || 'SIN CÓDIGO'}
                    </span>
                    {renderBadgeEntrega(c.estado_entrega)}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        c.pagada
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      {c.pagada ? 'Pagada' : 'Pago pendiente'}
                    </span>
                  </div>
                  <p className="text-xs text-white font-semibold">
                    {c.cliente?.nombre_completo} • DNI: {c.cliente?.dni} • {c.cliente?.email}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {c.fecha_venta} • {c.total_unidades} u. • {c.medio_pago} •{' '}
                    <span className="text-cyan-300 font-mono font-bold">
                      {formatearMoneda(c.monto_total)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => seleccionarCompra(c)}
                  className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-bold text-xs transition-all cursor-pointer shrink-0"
                >
                  Revisar y Entregar →
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ficha detallada de validación y entrega */}
      {compraActiva && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#1E293B] border border-cyan-500/35 rounded-2xl p-6 shadow-2xl space-y-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-700/80">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-black text-cyan-400">
                  {compraActiva.codigo_seguridad}
                </span>
                {renderBadgeEntrega(compraActiva.estado_entrega)}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    compraActiva.pagada
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                  }`}
                >
                  {compraActiva.pagada ? 'Pago Acreditado' : 'Pendiente de Pago'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Fecha: {compraActiva.fecha_venta} • Modalidad:{' '}
                <strong className="text-white">
                  {compraActiva.metodo_entrega === 'ENVIO' ? 'Envío a domicilio' : 'Retiro en local'}
                </strong>{' '}
                • Medio: <strong className="text-white">{compraActiva.medio_pago}</strong>
              </p>
            </div>
            {comprasEncontradas.length > 1 && (
              <button
                type="button"
                onClick={() => setCompraActiva(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
              >
                ← Volver al listado
              </button>
            )}
          </div>

          {/* Datos del Comprador */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#0F172A] border border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Cliente</p>
              <p className="font-bold text-white mt-0.5">{compraActiva.cliente?.nombre_completo}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0F172A] border border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">DNI / Documento</p>
              <p className="font-mono font-bold text-cyan-300 mt-0.5">{compraActiva.cliente?.dni}</p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0F172A] border border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Correo</p>
              <p className="font-semibold text-slate-200 mt-0.5 truncate" title={compraActiva.cliente?.email}>
                {compraActiva.cliente?.email}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0F172A] border border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Teléfono</p>
              <p className="font-mono text-slate-200 mt-0.5">{compraActiva.cliente?.telefono}</p>
            </div>
          </div>

          {compraActiva.direccion_entrega && (
            <div className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/30 text-xs text-violet-100">
              <span className="font-bold text-violet-300">📍 Domicilio de entrega:</span>{' '}
              {compraActiva.direccion_entrega}
            </div>
          )}

          {/* Checklist de productos a entregar */}
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Productos a Entregar ({compraActiva.total_unidades} unidades)
            </p>
            <div className="rounded-xl bg-[#0F172A] border border-slate-800 divide-y divide-slate-800">
              {(compraActiva.productos || []).map((prod, idx) => (
                <div
                  key={`${prod.nombre}-${idx}`}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">{prod.nombre}</p>
                    <p className="text-[11px] text-slate-400">
                      Cantidad: <strong className="text-cyan-300">{prod.cantidad}</strong> ×{' '}
                      {formatearMoneda(prod.precio_unitario)}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-cyan-300">
                    {formatearMoneda(prod.subtotal)}
                  </span>
                </div>
              ))}
              <div className="px-4 py-3 flex items-center justify-between bg-slate-900/70 text-sm font-black">
                <span className="text-white">Total de la compra</span>
                <span className="font-mono text-cyan-400">
                  {formatearMoneda(compraActiva.monto_total)}
                </span>
              </div>
            </div>
          </div>

          {/* Estado: Ya entregado / Ticket de cierre */}
          {compraActiva.estado_entrega === 'ENTREGADO' ? (
            <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/35 space-y-2 text-xs text-emerald-100">
              <div className="flex items-center gap-2 font-black text-sm text-emerald-300">
                <span>✅</span>
                <span>
                  {ticketEntrega ? '¡Entrega confirmada exitosamente!' : 'Esta compra ya fue entregada'}
                </span>
              </div>
              {compraActiva.fecha_entrega && (
                <p>
                  Fecha de entrega:{' '}
                  <strong className="font-mono">
                    {new Date(compraActiva.fecha_entrega).toLocaleString('es-AR')}
                  </strong>
                </p>
              )}
              {compraActiva.observacion_entrega && (
                <p className="text-emerald-200/90">Observación: {compraActiva.observacion_entrega}</p>
              )}
            </div>
          ) : !compraActiva.pagada ? (
            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200">
              ⚠️ Esta compra todavía tiene un <strong>pago pendiente</strong>. Para entregarla,
              acreditá primero el cobro desde <strong>Cobros y Pagos</strong> (si es Retiro en local
              y se cobra en caja, se marcará como entregada automáticamente).
            </div>
          ) : (
            <form onSubmit={handleConfirmarEntrega} className="space-y-4 pt-2 border-t border-slate-700/80">
              <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                Datos de Recepción y Confirmación
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    Nombre de quien retira / recibe
                  </label>
                  <input
                    type="text"
                    value={receptorNombre}
                    onChange={(e) => setReceptorNombre(e.target.value)}
                    placeholder="Nombre y Apellido"
                    maxLength={120}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">
                    DNI verificado
                  </label>
                  <input
                    type="text"
                    value={receptorDni}
                    onChange={(e) => setReceptorDni(e.target.value)}
                    placeholder="Documento presentado"
                    maxLength={40}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">
                  Observaciones de entrega (Opcional)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={observacionEntrega}
                  onChange={(e) => setObservacionEntrega(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400 resize-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={confirmando}
                  className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/25 transition-all cursor-pointer disabled:opacity-50"
                >
                  {confirmando ? 'Confirmando entrega...' : '✅ Confirmar Entrega de Productos'}
                </button>
              </div>
            </form>
          )}
        </motion.div>
      )}
    </div>
  );
}

EntregarCompra.propTypes = {
  onAlerta: PropTypes.func,
  codigoInicial: PropTypes.string
};
