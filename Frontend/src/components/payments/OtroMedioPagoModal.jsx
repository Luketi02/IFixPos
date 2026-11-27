import { motion, AnimatePresence } from 'framer-motion';
import { formatearMoneda } from '../../utils/productImages';
import { useAccesibilidadModal } from '../../hooks/useAccesibilidadModal';

/**
 * Modal Reutilizable para Medios de Pago Personalizados / A coordinar.
 *
 * Se utiliza automáticamente cuando el Administrador crea un nuevo medio de pago
 * con flujo `PERSONALIZADO` (por ejemplo: pagos a coordinar, billeteras propias,
 * convenios corporativos o QR en mostrador).
 */
export default function OtroMedioPagoModal({
  isOpen,
  onClose,
  nombreMedioPago = 'Medio de Pago Personalizado',
  instrucciones = null,
  montoTotal = 0,
  recargoPorcentaje = 0,
  concepto = 'Operación en IFix',
  codigoSeguridad = null,
  textoConfirmar = 'Entendido, finalizar',
  procesando = false,
  onConfirmar
}) {
  const { contenedorRef } = useAccesibilidadModal(isOpen, onClose, procesando);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
        <motion.div
          ref={contenedorRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Instrucciones de pago con ${nombreMedioPago}`}
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-md rounded-2xl bg-[#1E293B] border border-cyan-500/30 shadow-2xl p-6 text-slate-100 focus:outline-none"
        >
          {/* Encabezado */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-700/70">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 text-lg font-black">
                💠
              </div>
              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Canal Habilitado • A Coordinar
                </span>
                <h3 className="text-lg font-extrabold text-white mt-0.5">
                  {nombreMedioPago}
                </h3>
              </div>
            </div>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={procesando}
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
                aria-label="Cerrar modal de medio de pago"
              >
                ✕
              </button>
            )}
          </div>

          {/* Resumen de monto y token */}
          <div className="mt-4 p-4 rounded-xl bg-[#0F172A] border border-slate-800 flex items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Concepto
              </p>
              <p className="text-sm font-bold text-white mt-0.5">{concepto}</p>
              {codigoSeguridad && (
                <p className="text-xs text-cyan-400 font-mono mt-1">
                  Código de seguridad: <span className="font-bold">{codigoSeguridad}</span>
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Total a abonar
              </p>
              <p className="text-xl font-black text-cyan-400">
                {formatearMoneda(montoTotal)}
              </p>
              {Number(recargoPorcentaje) > 0 && (
                <p className="text-[10px] text-amber-400 font-semibold">
                  Incluye {recargoPorcentaje}% de recargo
                </p>
              )}
            </div>
          </div>

          {/* Instrucciones configuradas por el Administrador */}
          <div className="mt-4 p-4 rounded-xl bg-slate-900/80 border border-slate-700/70 space-y-2 text-xs text-slate-300 leading-relaxed">
            <p className="font-bold text-white">
              Instrucciones para completar tu pago
            </p>
            {instrucciones ? (
              <p className="whitespace-pre-line text-slate-200">{instrucciones}</p>
            ) : (
              <p>
                Tu orden quedó registrada con el medio de pago{' '}
                <span className="text-cyan-300 font-semibold">{nombreMedioPago}</span>.
                Presentá tu código de seguridad en el local o aguardá el contacto de nuestro equipo para coordinar el cobro.
              </p>
            )}
          </div>

          <div className="mt-5 flex items-center justify-end gap-3">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                disabled={procesando}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            )}
            <button
              type="button"
              disabled={procesando}
              onClick={() =>
                onConfirmar?.({
                  metodoPago: 'PERSONALIZADO',
                  nombreMedioPago
                })
              }
              className="flex-1 py-2.5 px-5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-cyan-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {procesando ? 'Procesando...' : textoConfirmar}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
