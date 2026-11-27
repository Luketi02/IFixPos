import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';
import { formatearMoneda } from '../../utils/productImages';
import { API_BASE_URL } from '../../config/api';

/**
 * Modal reutilizable de Detalle de Compra del Cliente.
 *
 * Muestra toda la información relevante de una compra (items, desglose de importes,
 * modalidad de entrega, pasos a seguir claros, código de seguridad copiable y
 * descarga de factura PDF oficial cuando está pagada).
 * Regla estricta: jamás renderiza IDs internos de base de datos.
 */
export default function DetalleCompraModal({ isOpen, onClose, compra }) {
  const [copiadoCodigo, setCopiadoCodigo] = useState(false);
  const [descargandoFactura, setDescargandoFactura] = useState(false);
  const [errorFactura, setErrorFactura] = useState('');

  if (!isOpen || !compra) return null;

  const esEnvio = String(compra.metodo_entrega || '').toUpperCase() === 'ENVIO';
  const esPagada = Boolean(compra.pagada);
  const esAnulada = Boolean(compra.anulada);
  const esEntregada = Boolean(
    compra.entregada || String(compra.estado_entrega || '').toUpperCase() === 'ENTREGADO'
  );

  const copiarCodigo = async () => {
    if (!compra.codigo_seguridad) return;
    try {
      await navigator.clipboard.writeText(compra.codigo_seguridad);
      setCopiadoCodigo(true);
      setTimeout(() => setCopiadoCodigo(false), 2500);
    } catch {
      setCopiadoCodigo(false);
    }
  };

  const handleDescargarFactura = async () => {
    if (!compra.codigo_seguridad || descargandoFactura) return;
    setDescargandoFactura(true);
    setErrorFactura('');
    try {
      const token = localStorage.getItem('access_token');
      const res = await axios.get(
        `${API_BASE_URL}/api/sales/compras/comprobante/${encodeURIComponent(compra.codigo_seguridad)}/`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          responseType: 'blob'
        }
      );
      const urlBlob = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const enlace = document.createElement('a');
      enlace.href = urlBlob;
      enlace.setAttribute('download', `Factura_${compra.codigo_seguridad}.pdf`);
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.URL.revokeObjectURL(urlBlob);
    } catch (err) {
      console.error('Error al descargar comprobante PDF:', err);
      setErrorFactura('No pudimos generar el comprobante PDF en este momento. Intentá nuevamente.');
      setTimeout(() => setErrorFactura(''), 6000);
    } finally {
      setDescargandoFactura(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md"
        onClick={onClose}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Detalle de compra"
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-[#1E293B] border border-cyan-500/35 shadow-2xl p-6 text-slate-100"
        >
          {/* Encabezado */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-700/80">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 text-xl">
                🛍️
              </div>
              <div>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    esAnulada
                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                      : esPagada
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}
                >
                  {compra.estado_legible || (esPagada ? 'Pago acreditado' : 'Pendiente de abono')}
                </span>
                <h3 className="text-lg font-extrabold text-white mt-0.5">
                  Detalle de tu Compra
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Cerrar detalle de compra"
            >
              ✕
            </button>
          </div>

          {/* Código de seguridad y fecha */}
          <div className="mt-4 p-4 rounded-xl bg-[#0F172A] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Código de seguridad
              </p>
              <div className="flex items-center gap-2 mt-1">
                <span className="font-mono text-base font-black text-cyan-400 tracking-wider">
                  {compra.codigo_seguridad || '—'}
                </span>
                {compra.codigo_seguridad && (
                  <button
                    type="button"
                    onClick={copiarCodigo}
                    className="px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-semibold text-cyan-300 transition-colors cursor-pointer"
                  >
                    {copiadoCodigo ? '✓ Copiado' : 'Copiar'}
                  </button>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Fecha de compra
              </p>
              <p className="text-xs font-mono text-slate-200 mt-1">
                {compra.fecha_venta}
              </p>
            </div>
          </div>

          {/* Estado de Entrega / Pasos a seguir */}
          {!esAnulada && esEntregada ? (
            <div className="mt-4 p-4 rounded-xl border bg-emerald-500/10 border-emerald-500/35 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-lg">✅</span>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Compra Entregada • Operación Finalizada
                </h4>
              </div>
              <div className="text-xs text-slate-200 leading-relaxed space-y-1.5">
                <p>
                  Los productos de tu compra ya fueron entregados correctamente.
                  {compra.puede_descargar_factura && ' Podés descargar tu factura PDF oficial cuando lo necesites.'}
                </p>
                {compra.fecha_entrega && (
                  <p className="text-emerald-200 font-semibold font-mono text-[11px]">
                    📅 Entregada el: {new Date(compra.fecha_entrega).toLocaleString('es-AR')}
                  </p>
                )}
              </div>
            </div>
          ) : !esAnulada && (
            <div
              className={`mt-4 p-4 rounded-xl border space-y-2 ${
                esEnvio
                  ? 'bg-violet-500/10 border-violet-500/35'
                  : 'bg-emerald-500/10 border-emerald-500/35'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">{esEnvio ? '🚚' : '🏪'}</span>
                <h4
                  className={`text-xs font-extrabold uppercase tracking-wider ${
                    esEnvio ? 'text-violet-300' : 'text-emerald-300'
                  }`}
                >
                  Pasos a seguir • {esEnvio ? 'Envío a domicilio' : 'Retiro en local'}
                </h4>
              </div>
              {esEnvio ? (
                <div className="text-xs text-slate-200 leading-relaxed space-y-1.5">
                  <p>
                    En unos pocos días nuestro equipo se contactará con vos para coordinar y acercarte
                    tu compra al domicilio seleccionado.
                  </p>
                  {compra.direccion_entrega && (
                    <p className="text-violet-200 font-semibold">
                      📍 Domicilio de entrega: {compra.direccion_entrega}
                    </p>
                  )}
                  <p className="text-slate-300">
                    Recordá tener a mano tu código de seguridad al momento de recibir el pedido.
                  </p>
                </div>
              ) : (
                <div className="text-xs text-slate-200 leading-relaxed space-y-1.5">
                  <p>
                    ¡Tu compra ya está lista en nuestro local esperando a que la retires!
                    {!esPagada && ' Podés abonar directamente en caja al momento del retiro.'}
                  </p>
                  {compra.datos_local?.direccion && (
                    <p className="text-emerald-200 font-semibold">
                      📍 Sucursal: {compra.datos_local.nombre} — {compra.datos_local.direccion}
                    </p>
                  )}
                  {compra.datos_local?.telefono && (
                    <p className="text-slate-300">
                      📞 Consultas: {compra.datos_local.telefono}
                    </p>
                  )}
                  <p className="text-slate-300">
                    Presentá tu código de seguridad en mostrador para agilizar la entrega.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Instrucciones del medio de pago personalizado (si existen y está pendiente) */}
          {!esPagada && !esAnulada && compra.instrucciones_pago && (
            <div className="mt-4 p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-100 leading-relaxed">
              <p className="font-bold text-cyan-300 mb-1">
                Instrucciones de pago ({compra.medio_pago})
              </p>
              <p className="whitespace-pre-line">{compra.instrucciones_pago}</p>
            </div>
          )}

          {/* Datos de entrega y medio de pago */}
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Modalidad de entrega
              </p>
              <p className="font-bold text-white mt-0.5">
                {esEnvio ? 'Envío a domicilio' : 'Retiro en local'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Medio de pago
              </p>
              <p className="font-bold text-white mt-0.5">
                {compra.medio_pago || 'Abono en sucursal'}
              </p>
            </div>
          </div>

          {/* Lista de productos comprados */}
          <div className="mt-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-2">
              Productos incluidos
            </p>
            <div className="rounded-xl bg-[#0F172A] border border-slate-800 divide-y divide-slate-800/80">
              {(compra.items || []).map((item, idx) => (
                <div
                  key={`${item.nombre}-${idx}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-100 truncate">{item.nombre}</p>
                    <p className="text-[11px] text-slate-400">
                      Cantidad: {item.cantidad} × {formatearMoneda(item.precio_unitario)}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-cyan-300 shrink-0">
                    {formatearMoneda(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Totales */}
          <div className="mt-4 p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span>Subtotal de productos</span>
              <span className="font-mono">{formatearMoneda(compra.monto_subtotal)}</span>
            </div>
            {Number(compra.costo_envio) > 0 && (
              <div className="flex items-center justify-between text-slate-400">
                <span>Costo de envío</span>
                <span className="font-mono">{formatearMoneda(compra.costo_envio)}</span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-slate-700/80 text-sm font-black">
              <span className="text-white">Total</span>
              <span className="font-mono text-cyan-400">{formatearMoneda(compra.total)}</span>
            </div>
          </div>

          {errorFactura && (
            <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
              {errorFactura}
            </div>
          )}

          {/* Acciones */}
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            {compra.puede_descargar_factura && (
              <button
                type="button"
                disabled={descargandoFactura}
                onClick={handleDescargarFactura}
                className="px-4 py-2.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 font-bold text-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {descargandoFactura ? 'Descargando PDF...' : '📄 Descargar Factura PDF'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs transition-all cursor-pointer"
            >
              Entendido
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
