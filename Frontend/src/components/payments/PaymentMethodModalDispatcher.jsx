import {
  clasificarMedioPago,
  TIPOS_MODAL_PAGO,
  MENSAJE_TARJETA_EN_DESARROLLO
} from '../../utils/mediosPago';
import MercadoPagoPaymentModal from './MercadoPagoPaymentModal';
import TransferenciaPaymentModal from './TransferenciaPaymentModal';
import EfectivoPaymentModal from './EfectivoPaymentModal';
import OtroMedioPagoModal from './OtroMedioPagoModal';

/**
 * Orquestador central de Modales de Pago (`PaymentMethodModalDispatcher`).
 *
 * Permite que cualquier flujo del cliente:
 * 1. Carrito de Compras (`CheckoutModal` / `GuestCheckoutModal`)
 * 2. Pago de Diagnóstico Inicial (`IniciarReparacionModal`)
 * 3. Confirmación de Presupuesto de Reparación (`ReparacionDetalle`)
 *
 * abra automáticamente el modal específico correspondiente a la plantilla de flujo
 * del medio de pago seleccionado desde la base de datos (`MERCADOPAGO`, `TRANSFERENCIA`,
 * `TARJETA`, `EFECTIVO`, `PERSONALIZADO`).
 */
export default function PaymentMethodModalDispatcher({
  isOpen,
  onClose,
  medioPago,
  idVenta = null,
  montoTotal = 0,
  concepto = 'Operación en IFix',
  subtituloContexto,
  codigoSeguridad = null,
  expiraEn = null,
  segundosRestantes = null,
  urlPreferenciaInicial = '',
  permitirContinuarPendiente = true,
  textoBotonPendiente,
  textoBotonCancelar,
  textoConfirmar,
  procesando = false,
  onPagoConfirmado,
  onContinuarPendiente,
  onCancelarOperacion
}) {
  if (!isOpen || !medioPago) return null;

  const clasificacion = clasificarMedioPago(medioPago);
  const tipoModal = medioPago?.tipoModal || clasificacion.tipoModal;
  const nombreMedio =
    medioPago?.nombre_medio_pago ||
    medioPago?.nombreMostrar ||
    clasificacion.nombreMostrar;
  const recargoPorcentaje =
    medioPago?.recargoPorcentaje ?? clasificacion.recargoPorcentaje ?? 0;
  const instruccionesMedio = medioPago?.instrucciones || clasificacion.instrucciones || null;

  if (tipoModal === TIPOS_MODAL_PAGO.MERCADOPAGO) {
    return (
      <MercadoPagoPaymentModal
        isOpen={isOpen}
        onClose={onClose}
        idVenta={idVenta}
        montoTotal={montoTotal}
        concepto={concepto}
        subtituloContexto={subtituloContexto}
        codigoSeguridad={codigoSeguridad}
        expiraEn={expiraEn}
        segundosRestantes={segundosRestantes}
        urlPreferenciaInicial={urlPreferenciaInicial}
        permitirContinuarPendiente={permitirContinuarPendiente}
        textoBotonPendiente={textoBotonPendiente}
        textoBotonCancelar={textoBotonCancelar}
        onPagoAcreditado={(payload) =>
          onPagoConfirmado?.({
            ...payload,
            tipoModal,
            medioPago
          })
        }
        onContinuarPendiente={() =>
          onContinuarPendiente?.({
            tipoModal,
            medioPago,
            idVenta
          })
        }
        onCancelarOperacion={() =>
          onCancelarOperacion?.({
            tipoModal,
            medioPago,
            idVenta
          })
        }
      />
    );
  }

  if (tipoModal === TIPOS_MODAL_PAGO.TRANSFERENCIA) {
    return (
      <TransferenciaPaymentModal
        isOpen={isOpen}
        onClose={onClose}
        nombreMedioPago={nombreMedio}
        instrucciones={instruccionesMedio}
        montoTotal={montoTotal}
        recargoPorcentaje={recargoPorcentaje}
        concepto={concepto}
        codigoSeguridad={codigoSeguridad}
        textoConfirmar={textoConfirmar}
        procesando={procesando}
        onConfirmarTransferencia={(payload) =>
          onPagoConfirmado?.({
            ...payload,
            idVenta,
            tipoModal,
            medioPago
          })
        }
      />
    );
  }

  if (tipoModal === TIPOS_MODAL_PAGO.TARJETA) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
        <div className="relative w-full max-w-md bg-[#1E293B] border border-amber-500/40 rounded-2xl shadow-2xl overflow-hidden">
          <div className="p-6 border-b border-slate-700/70 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-xl">
              💳
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{nombreMedio}</h3>
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold">
                Funcionalidad en desarrollo
              </span>
            </div>
          </div>
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs leading-relaxed">
              {MENSAJE_TARJETA_EN_DESARROLLO}
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Por favor, seleccioná otro de los medios de pago disponibles para completar tu operación.
            </p>
          </div>
          <div className="p-4 bg-slate-900/50 border-t border-slate-700/60 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
            >
              Entendido, elegir otro medio
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (tipoModal === TIPOS_MODAL_PAGO.PERSONALIZADO || tipoModal === TIPOS_MODAL_PAGO.OTRO) {
    return (
      <OtroMedioPagoModal
        isOpen={isOpen}
        onClose={onClose}
        nombreMedioPago={nombreMedio}
        instrucciones={instruccionesMedio}
        montoTotal={montoTotal}
        recargoPorcentaje={recargoPorcentaje}
        concepto={concepto}
        codigoSeguridad={codigoSeguridad}
        textoConfirmar={textoConfirmar}
        procesando={procesando}
        onConfirmar={(payload) =>
          onPagoConfirmado?.({
            ...payload,
            idVenta,
            tipoModal,
            medioPago
          })
        }
      />
    );
  }

  // Efectivo en sucursal
  return (
    <EfectivoPaymentModal
      isOpen={isOpen}
      onClose={onClose}
      nombreMedioPago={nombreMedio}
      montoTotal={montoTotal}
      concepto={concepto}
      codigoSeguridad={codigoSeguridad}
      textoConfirmar={textoConfirmar}
      procesando={procesando}
      onConfirmarEfectivo={(payload) =>
        onPagoConfirmado?.({
          ...payload,
          idVenta,
          tipoModal,
          medioPago
        })
      }
    />
  );
}

