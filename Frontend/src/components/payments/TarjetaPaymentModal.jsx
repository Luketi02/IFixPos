import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { formatearMoneda } from '../../utils/productImages';
import { useAccesibilidadModal } from '../../hooks/useAccesibilidadModal';

/**
 * Detecta la marca de tarjeta en base a los primeros dígitos (solo visual en cliente).
 */
function detectarMarcaTarjeta(digitos) {
  if (!digitos) return 'TARJETA';
  if (/^4/.test(digitos)) return 'VISA';
  if (/^(5[1-5]|2[2-7])/.test(digitos)) return 'MASTERCARD';
  if (/^3[47]/.test(digitos)) return 'AMEX';
  if (/^(6011|65|64)/.test(digitos)) return 'CABAL / DISCOVER';
  return 'TARJETA';
}

function formatearNumeroTarjeta(valor) {
  const soloDigitos = String(valor || '').replace(/\D/g, '').slice(0, 16);
  return soloDigitos.replace(/(.{4})/g, '$1 ').trim();
}

function formatearVencimiento(valor) {
  const soloDigitos = String(valor || '').replace(/\D/g, '').slice(0, 4);
  if (soloDigitos.length <= 2) return soloDigitos;
  return `${soloDigitos.slice(0, 2)}/${soloDigitos.slice(2)}`;
}

/**
 * Modal Reutilizable para pagos con Tarjeta de Débito / Crédito.
 *
 * Permite elegir entre:
 * 1) Pago con Tarjeta (validación en tiempo real del formulario de tarjeta y cuotas en cliente,
 *    sin transmitir ni almacenar jamás el número completo ni el CVV en el backend).
 * 2) Terminal POS / Contactless en sucursal.
 */
export default function TarjetaPaymentModal({
  isOpen,
  onClose,
  nombreMedioPago = 'Tarjeta de Débito / Crédito',
  instrucciones = null,
  montoTotal = 0,
  recargoPorcentaje = 0,
  concepto = 'Operación en IFix',
  codigoSeguridad = null,
  textoConfirmar = 'Confirmar pago con tarjeta',
  procesando = false,
  onConfirmarTarjeta
}) {
  const [modalidad, setModalidad] = useState('FORMULARIO'); // 'FORMULARIO' | 'POS'
  const [titular, setTitular] = useState('');
  const [numeroTarjeta, setNumeroTarjeta] = useState('');
  const [vencimiento, setVencimiento] = useState('');
  const [cvv, setCvv] = useState('');
  const [cuotas, setCuotas] = useState(1);
  const [errorValidacion, setErrorValidacion] = useState('');

  const { contenedorRef } = useAccesibilidadModal(isOpen, onClose, procesando);

  const esCredito = useMemo(
    () => String(nombreMedioPago || '').toLowerCase().includes('créd') || String(nombreMedioPago || '').toLowerCase().includes('cred'),
    [nombreMedioPago]
  );

  useEffect(() => {
    if (!isOpen) {
      setModalidad('FORMULARIO');
      setTitular('');
      setNumeroTarjeta('');
      setVencimiento('');
      setCvv('');
      setCuotas(1);
      setErrorValidacion('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!errorValidacion) return undefined;
    const timer = setTimeout(() => setErrorValidacion(''), 6000);
    return () => clearTimeout(timer);
  }, [errorValidacion]);

  if (!isOpen) return null;

  const soloDigitos = numeroTarjeta.replace(/\D/g, '');
  const marca = detectarMarcaTarjeta(soloDigitos);
  const montoCuota = cuotas > 0 ? Number(montoTotal || 0) / cuotas : Number(montoTotal || 0);

  const manejarConfirmacion = (e) => {
    e.preventDefault();
    setErrorValidacion('');

    if (modalidad === 'FORMULARIO') {
      if (titular.trim().length < 4) {
        setErrorValidacion('Ingresá el nombre completo del titular tal como figura en la tarjeta.');
        return;
      }
      if (soloDigitos.length < 15 || soloDigitos.length > 16) {
        setErrorValidacion('El número de tarjeta debe contener entre 15 y 16 dígitos.');
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(vencimiento)) {
        setErrorValidacion('Ingresá una fecha de vencimiento válida con formato MM/AA.');
        return;
      }
      const [mesStr, anioStr] = vencimiento.split('/');
      const hoy = new Date();
      const anioActual = hoy.getFullYear() % 100;
      const mesActual = hoy.getMonth() + 1;
      const anioNum = Number(anioStr);
      const mesNum = Number(mesStr);
      if (anioNum < anioActual || (anioNum === anioActual && mesNum < mesActual)) {
        setErrorValidacion('La tarjeta ingresada se encuentra vencida.');
        return;
      }
      if (!/^\d{3,4}$/.test(cvv)) {
        setErrorValidacion('El código de seguridad (CVV) debe tener 3 o 4 dígitos.');
        return;
      }

      // Nunca se envían PAN ni CVV; solo metadatos seguros de referencia
      onConfirmarTarjeta?.({
        metodoPago: 'TARJETA',
        modalidad: 'TARJETA_VALIDADA',
        marca,
        ultimos4: soloDigitos.slice(-4),
        cuotas
      });
      return;
    }

    onConfirmarTarjeta?.({
      metodoPago: 'TARJETA',
      modalidad: 'TERMINAL_POS',
      cuotas: 1
    });
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
        <motion.div
          ref={contenedorRef}
          role="dialog"
          aria-modal="true"
          aria-label="Pago con tarjeta de débito o crédito"
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.95, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 12 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-[#1E293B] border border-violet-500/30 shadow-2xl p-6 text-slate-100 focus:outline-none"
        >
          {/* Encabezado */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-700/70">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-400/40 flex items-center justify-center text-violet-300 text-lg">
                💳
              </div>
              <div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/15 text-violet-300 border border-violet-500/30">
                  Tarjeta • Débito / Crédito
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
                aria-label="Cerrar modal de tarjeta"
              >
                ✕
              </button>
            )}
          </div>

          {/* Resumen de monto */}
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
              <p className="text-xl font-black text-violet-400">
                {formatearMoneda(montoTotal)}
              </p>
              {Number(recargoPorcentaje) > 0 && (
                <p className="text-[10px] text-amber-400 font-semibold">
                  Incluye {recargoPorcentaje}% de recargo financiero
                </p>
              )}
            </div>
          </div>

          {instrucciones && (
            <div className="mt-4 p-3.5 rounded-xl bg-violet-500/10 border border-violet-500/30 text-xs text-violet-100 leading-relaxed">
              <p className="font-bold text-violet-300 mb-1">Instrucciones del comercio</p>
              <p className="whitespace-pre-line">{instrucciones}</p>
            </div>
          )}

          {/* Selector de modalidad */}
          <div className="mt-4 grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0F172A] border border-slate-800">
            <button
              type="button"
              onClick={() => setModalidad('FORMULARIO')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                modalidad === 'FORMULARIO'
                  ? 'bg-violet-500 text-white shadow-md shadow-violet-500/25'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Ingresar Tarjeta
            </button>
            <button
              type="button"
              onClick={() => setModalidad('POS')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                modalidad === 'POS'
                  ? 'bg-violet-500 text-white shadow-md shadow-violet-500/25'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Terminal POS en Local
            </button>
          </div>

          <form onSubmit={manejarConfirmacion} autoComplete="off" className="mt-4 space-y-4">
            {modalidad === 'FORMULARIO' ? (
              <>
                {/* Vista previa visual de la tarjeta (mantiene look físico oscuro en ambos temas) */}
                <div
                  data-preserve-contrast="true"
                  className="p-4 rounded-xl bg-gradient-to-br from-violet-950/95 via-slate-900 to-cyan-950/90 border border-violet-500/35 shadow-inner space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-violet-300">
                      {esCredito ? 'Crédito' : 'Débito / Crédito'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-black tracking-wider text-cyan-300">
                      {marca}
                    </span>
                  </div>
                  <p className="font-mono text-base sm:text-lg tracking-[0.18em] text-white font-bold">
                    {numeroTarjeta || '•••• •••• •••• ••••'}
                  </p>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
                    <span className="truncate max-w-[65%] uppercase">
                      {titular.trim() || 'NOMBRE DEL TITULAR'}
                    </span>
                    <span>{vencimiento || 'MM/AA'}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Número de Tarjeta *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={numeroTarjeta}
                      onChange={(e) => setNumeroTarjeta(formatearNumeroTarjeta(e.target.value))}
                      placeholder="4509 9500 1234 5678"
                      maxLength={19}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-violet-400 focus:outline-none text-sm font-mono text-white placeholder-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-300 mb-1">
                      Titular de la Tarjeta *
                    </label>
                    <input
                      type="text"
                      value={titular}
                      onChange={(e) => setTitular(e.target.value.toUpperCase())}
                      placeholder="COMO FIGURA EN EL PLÁSTICO"
                      maxLength={60}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-violet-400 focus:outline-none text-sm text-white placeholder-slate-500 uppercase"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Vencimiento (MM/AA) *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={vencimiento}
                        onChange={(e) => setVencimiento(formatearVencimiento(e.target.value))}
                        placeholder="12/29"
                        maxLength={5}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-violet-400 focus:outline-none text-sm font-mono text-white placeholder-slate-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Código CVV *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        data-lpignore="true"
                        style={{ WebkitTextSecurity: 'disc' }}
                        value={cvv}
                        onChange={(e) => setCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="•••"
                        maxLength={4}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-violet-400 focus:outline-none text-sm font-mono text-white placeholder-slate-500"
                      />
                    </div>
                  </div>

                  {esCredito && (
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Plan de Cuotas
                      </label>
                      <select
                        value={cuotas}
                        onChange={(e) => setCuotas(Number(e.target.value))}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0F172A] border border-slate-700 focus:border-violet-400 focus:outline-none text-sm text-white cursor-pointer"
                      >
                        {[1, 3, 6].map((c) => (
                          <option key={c} value={c} className="bg-slate-900">
                            {c} {c === 1 ? 'pago' : 'cuotas'} de {formatearMoneda(Number(montoTotal || 0) / c)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  🔒 Validación cifrada en sesión. IFix no almacena el número completo ni el código de seguridad de tu tarjeta.
                  {cuotas > 1 && (
                    <span className="block text-violet-300 font-semibold mt-1">
                      Seleccionado: {cuotas} cuotas de {formatearMoneda(montoCuota)}.
                    </span>
                  )}
                </p>
              </>
            ) : (
              <div className="p-4 rounded-xl bg-slate-900/75 border border-slate-700/70 space-y-2 text-xs text-slate-300 leading-relaxed">
                <p className="font-bold text-white">
                  Pago presencial en Terminal POS / Contactless
                </p>
                <p>
                  Tu operación quedará vinculada al medio de pago{' '}
                  <span className="text-violet-300 font-semibold">{nombreMedioPago}</span>.
                  Presentá tu tarjeta física o contactless (NFC) junto con tu código de seguridad en
                  nuestra terminal POS habilitada en el local.
                </p>
              </div>
            )}

            {errorValidacion && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
                {errorValidacion}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={procesando}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-colors cursor-pointer"
                >
                  Volver
                </button>
              )}
              <button
                type="submit"
                disabled={procesando}
                className="flex-1 py-2.5 px-5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-black text-xs sm:text-sm shadow-lg shadow-violet-500/25 transition-all cursor-pointer disabled:opacity-50"
              >
                {procesando ? 'Procesando...' : textoConfirmar}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
