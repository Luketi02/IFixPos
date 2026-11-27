import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import useAuth from '../../context/useAuth';
import AdminSidebar from '../../components/navigation/AdminSidebar';
import AdminHeader from '../../components/navigation/AdminHeader';
import AddressManagementModal from '../../components/geo/AddressManagementModal';
import CyberNumberInput from '../../components/common/CyberNumberInput';
import CyberTooltip from '../../components/common/CyberTooltip';
import logoEmpresa from '../../assets/img/itemLogoVentana.png';

import { API_BASE_URL } from '../../config/api';
// Catálogo de categorías para pestañas de navegación rápida
const CATEGORIAS_CONFIG = [
  { id: 'all', label: 'Todas las Categorías', badge: '84' },
  { id: 'algoritmo', label: 'Algoritmo & Compras', badge: '16' },
  { id: 'taller', label: 'Taller & Servicio Técnico', badge: '11' },
  { id: 'fidelizacion', label: 'Fidelización, Descuentos & Tarifas', badge: '14' },
  { id: 'institucional', label: 'Institucional (Master Data)', badge: '16' },
  { id: 'seguridad', label: 'Seguridad & Respaldos', badge: '22' },
  { id: 'auditoria', label: 'Auditoría & Logs', badge: '5' }
];

export default function AdminConfigScreen() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // Estado con los parámetros dinámicos del sistema (Configuraciones del sistema en la BD.md)
  const [formData, setFormData] = useState({
    // 🛡️ Seguridad
    tiempoSesionInactiva: '168',
    maxIntentosLogin: '10',
    minutosVidaAccessToken: '60',
    minutosVidaOtpRecuperacion: '15',
    minutosVidaOtpAdmin: '5',

    // 💻 Sistema
    tamanoMaxArchivoMB: '10',
    emailAlertasSistema: 'S/N',
    extensionesPermitidasArchivos: '.jpg,.jpeg,.png,.webp,.pdf',
    limiteResultadosBusquedaGeo: '100',

    // 💾 Respaldos (Backups)
    backupAutomatico: 'False',
    backupModalidad: 'MULTINIVEL',
    backupDiarioActivo: 'True',
    backupFrecuenciaHoras: '24',
    backupHoraEjecucion: '03:00',
    backupSemanalActivo: 'True',
    backupDiaSemana: 'SABADO',
    backupHoraSemanal: '02:00',
    backupQuincenalActivo: 'True',
    backupHoraQuincenal: '04:00',
    backupMensualActivo: 'True',
    backupHoraMensual: '05:00',
    backupRetencionCopias: '5',

    // 🚚 Ventas y Logística
    envioLocal: '0',
    envioRegional: '0',
    envioNacional: '0',
    minutosReservaVentaPendiente: '30',
    longitudCodigoSeguridad: '10',
    minutosExpiracionPreferenciaMP: '30',

    // 💳 Pasarela de Pagos Digitales (Mercado Pago)
    mpPublicKey: 'S/N',
    mpAccessToken: 'S/N',
    mpWebhookSecret: 'S/N',

    // 🏢 Institucional (Master Data)
    nombreLocal: 'S/N',
    direccionLocal: 'S/N',
    imagenLocal: 'S/N',
    cuilLocal: '00-00000000-0',
    telefonoLocal: 'S/N',
    emailLocal: 'contacto@empresa.com',
    emailAdministracion: 'S/N',
    emailRRHH: 'S/N',
    emailInfo: 'S/N',
    emailPrensa: 'S/N',
    emailLegal: 'S/N',
    emailSoporte: 'S/N',
    bancoLocal: 'Banco de la Nación Argentina',
    titularCuentaLocal: 'IFix Servicio Técnico S.R.L.',
    cbuLocal: '0110599540000012345678',
    aliasLocal: 'IFIX.TALLER.POS',

    // 📦 Abastecimiento y Compras (Algoritmo)
    autoAbastecimientoActivo: 'True',
    frecuenciaGeneracionOC_dias: '5',
    diasEsperaCotizacion: '5',
    diasValidezCotizacion: '15',
    pesoEvaluacion_Confiabilidad: '20',
    pesoEvaluacion_Tiempo: '20',
    pesoEvaluacion_Nivel: '20',
    pesoEvaluacion_Economico: '20',
    pesoEvaluacion_Envio: '20',
    criterioObligatorio_Envio: 'False',
    modoDisparadorAbastecimiento: 'HIBRIDO',
    estrategiaLoteReposicion: 'BRECHA_MINIMO',
    esperaUrgenciaTecnicaHoras: '0',
    toleranciaHorasIncumplimientoUrgente: '24',
    diasToleranciaIncumplimientoProveedor: '3',
    mesesInactividadProveedorSinRespuesta: '6',

    // 🔍 Auditoría (Logs Master Switch)
    log_seguridad_accesos: 'True',
    log_caja_anulaciones: 'True',
    log_stock_ajustes_manuales: 'True',
    log_roles_permisos: 'True',
    log_operaciones_lectura: 'False',

    // 🎁 Fidelización (Motor de Beneficios)
    motorBeneficiosActivo: 'True',
    limitePromocionesMensual: '15',
    porcentajeDescuentoMaximo: '5.0',
    periodoRefrigerioCliente: '7',
    vigenciaBeneficioDefecto: '72.0',

    // 🔧 Taller y Servicio Técnico
    costo_diagnostico_base: '5000.0',
    costoManoDeObra: '30000.0',
    permitirCostoManoDeObraPropio: 'False',
    autoAsignacionTecnicosActiva: 'True',
    pesoAsignacion_CargaLaboral: '30',
    pesoAsignacion_Calificacion: '25',
    pesoAsignacion_Rapidez: '20',
    pesoAsignacion_Especialidad: '15',
    pesoAsignacion_Efectividad: '10',
    diasGarantiaReparacion: '90',
    diasLimiteRetiroEquipo: '60'
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const categoriaParam = searchParams.get('categoria') || location.state?.categoria || 'all';
  const [selectedCategory, setSelectedCategory] = useState(categoriaParam);

  useEffect(() => {
    const cat = searchParams.get('categoria') || location.state?.categoria;
    if (cat) {
      setSelectedCategory(cat);
    }
  }, [searchParams, location.state]);

  // Estados para alternar visibilidad de credenciales privadas de Mercado Pago
  const [mostrarAccessTokenMP, setMostrarAccessTokenMP] = useState(false);
  const [mostrarWebhookSecretMP, setMostrarWebhookSecretMP] = useState(false);

  // Estados para gestión de Dirección Física de la Sede (geo_app)
  const [direccionSede, setDireccionSede] = useState(null);
  const [isLoadingDireccion, setIsLoadingDireccion] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [addressModalMode, setAddressModalMode] = useState('edit'); // 'edit' | 'new'

  // Estados para subida y reemplazo de Logo Institucional
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isDraggingLogo, setIsDraggingLogo] = useState(false);
  const fileInputRef = useRef(null);

  // 1. Cargar configuraciones reales desde PostgreSQL al montar
  useEffect(() => {
    let isMounted = true;

    const fetchConfiguraciones = async () => {
      setIsLoading(true);
      setServerError('');
      try {
        const activeToken = token || localStorage.getItem('access_token');
        const response = await axios.get(`${API_BASE_URL}/api/core/configuraciones/`, {
          headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {}
        });

        if (isMounted && response.data && typeof response.data === 'object') {
          setFormData((prev) => ({
            ...prev,
            ...response.data
          }));
        }
      } catch (err) {
        if (!isMounted) return;
        console.error('Error al cargar configuraciones:', err);
        if (err.response?.status === 403) {
          setServerError('Acceso denegado: Se requieren permisos de Administrador para gestionar la configuración global.');
        } else {
          setServerError('No fue posible sincronizar los parámetros globales del sistema.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchConfiguraciones();

    return () => {
      isMounted = false;
    };
  }, [token]);

  // Sincronizar datos de la dirección física estructurada desde geo_app
  useEffect(() => {
    let isMounted = true;
    const idDir = formData.direccionLocal;

    if (idDir && idDir !== 'S/N' && !isNaN(Number(idDir)) && Number(idDir) > 0) {
      setIsLoadingDireccion(true);
      const activeToken = token || localStorage.getItem('access_token');
      axios
        .get(`${API_BASE_URL}/api/geo/direccion-sede/`, {
          headers: activeToken ? { Authorization: `Bearer ${activeToken}` } : {}
        })
        .then((res) => {
          if (isMounted && res.data) {
            setDireccionSede(res.data);
          }
        })
        .catch((err) => {
          if (isMounted) {
            console.warn('No se pudo recuperar la dirección física de la sede:', err);
            setDireccionSede(null);
          }
        })
        .finally(() => {
          if (isMounted) setIsLoadingDireccion(false);
        });
    } else {
      setDireccionSede(null);
    }

    return () => {
      isMounted = false;
    };
  }, [formData.direccionLocal, token]);

  // Callback al guardar la dirección de la sede (el backend ya actualizó 'direccionLocal')
  const handleAddressSaved = (savedAddress) => {
    if (!savedAddress || !savedAddress.id_direccion) return;
    setDireccionSede(savedAddress);
    setFormData((prev) => ({ ...prev, direccionLocal: String(savedAddress.id_direccion) }));
    setSuccessMsg('Dirección de la sede actualizada y vinculada exitosamente.');
  };

  // Función común para validar y subir el archivo del logo (click o drag & drop)
  const handleProcessLogoFile = async (file) => {
    if (!file) return;

    const validExtensions = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
    if (!validExtensions.includes(file.type)) {
      setServerError('Formato de imagen no permitido. Solo se aceptan archivos PNG, JPG, JPEG, WEBP o SVG.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setServerError('El archivo seleccionado supera el tamaño máximo permitido de 5 MB.');
      return;
    }

    const uploadData = new FormData();
    uploadData.append('logo', file);

    setIsUploadingLogo(true);
    setServerError('');
    try {
      const activeToken = token || localStorage.getItem('access_token');
      const response = await axios.post(`${API_BASE_URL}/api/core/configuraciones/logo/`, uploadData, {
        headers: {
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          'Content-Type': 'multipart/form-data'
        }
      });

      if (response.data?.imagen_url) {
        setFormData((prev) => ({ ...prev, imagenLocal: response.data.imagen_url }));
        setSuccessMsg('Logo institucional subido y reemplazado con éxito.');
      }
    } catch (err) {
      console.error('Error al subir logo institucional:', err);
      const msg = err.response?.data?.error || err.response?.data?.detail || 'No fue posible subir el archivo del logo.';
      setServerError(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } finally {
      setIsUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Manejador para subir o reemplazar el archivo del logo de la empresa desde input
  const handleUploadLogo = (e) => {
    const file = e.target.files?.[0];
    if (file) handleProcessLogoFile(file);
  };

  // Temporizador para desvanecer errores a los 15 segundos (Regla de UX)
  useEffect(() => {
    if (serverError) {
      const timer = setTimeout(() => {
        setServerError('');
      }, 15000);
      return () => clearTimeout(timer);
    }
  }, [serverError]);

  // Temporizador para desvanecer notificación de éxito a los 15 segundos
  useEffect(() => {
    if (successMsg) {
      const timer = setTimeout(() => {
        setSuccessMsg('');
      }, 15000);
      return () => clearTimeout(timer);
    }
  }, [successMsg]);


  const isBooleanActive = (clave) => {
    return String(formData[clave]).toLowerCase() === 'true';
  };

  // 2. Contador en tiempo real del 100% del Algoritmo
  const envioEsObligatorio = String(formData.criterioObligatorio_Envio).toLowerCase() === 'true';

  const pesoConf = parseInt(formData.pesoEvaluacion_Confiabilidad, 10) || 0;
  const pesoTiem = parseInt(formData.pesoEvaluacion_Tiempo, 10) || 0;
  const pesoNive = parseInt(formData.pesoEvaluacion_Nivel, 10) || 0;
  const pesoEcon = parseInt(formData.pesoEvaluacion_Economico, 10) || 0;
  const pesoEnvi = envioEsObligatorio ? 0 : (parseInt(formData.pesoEvaluacion_Envio, 10) || 0);

  const sumaAlgoritmo = pesoConf + pesoTiem + pesoNive + pesoEcon + pesoEnvi;
  const isAlgoritmoBalanceado = sumaAlgoritmo === 100;

  // 2.1 Contador en tiempo real del 100% del Algoritmo de Asignación a Técnicos
  const pesoTecCarga = parseInt(formData.pesoAsignacion_CargaLaboral, 10) || 0;
  const pesoTecCalif = parseInt(formData.pesoAsignacion_Calificacion, 10) || 0;
  const pesoTecRapi = parseInt(formData.pesoAsignacion_Rapidez, 10) || 0;
  const pesoTecEspe = parseInt(formData.pesoAsignacion_Especialidad, 10) || 0;
  const pesoTecEfec = parseInt(formData.pesoAsignacion_Efectividad, 10) || 0;

  const sumaAlgoritmoTecnicos = pesoTecCarga + pesoTecCalif + pesoTecRapi + pesoTecEspe + pesoTecEfec;
  const isAlgoritmoTecnicosBalanceado = sumaAlgoritmoTecnicos === 100;

  const handleAutoBalancearTecnicos = () => {
    setFormData((prev) => ({
      ...prev,
      pesoAsignacion_CargaLaboral: '30',
      pesoAsignacion_Calificacion: '25',
      pesoAsignacion_Rapidez: '20',
      pesoAsignacion_Especialidad: '15',
      pesoAsignacion_Efectividad: '10',
    }));
  };

  // Manejo de porcentajes enteros (0 - 100)
  const handlePercentageChange = (clave, rawValue) => {
    if (rawValue === '') {
      setFormData((prev) => ({ ...prev, [clave]: '' }));
      return;
    }
    const cleanDigits = rawValue.replace(/[^0-9]/g, '');
    if (cleanDigits === '') {
      setFormData((prev) => ({ ...prev, [clave]: '' }));
      return;
    }
    let num = parseInt(cleanDigits, 10);
    if (isNaN(num)) num = 0;
    if (num > 100) num = 100;
    setFormData((prev) => ({ ...prev, [clave]: String(num) }));
  };

  const [ejecutandoMotorPredictivo, setEjecutandoMotorPredictivo] = useState(false);

  const handleEjecutarDepuracionMotor = async () => {
    setEjecutandoMotorPredictivo(true);
    try {
      const token = localStorage.getItem("access_token");
      const res = await axios.post(`${API_BASE_URL}/api/sales/beneficios/depurar-predictivo/`, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      const r = res.data?.resumen_ejecucion || {};
      setSuccessMsg(`Análisis predictivo completado: ${r.total_beneficios_generados || 0} cupones emitidos (${r.carritos_beneficiados || 0} carritos abandonados, ${r.mantenimiento_computadoras || 0} PC/Laptops, ${r.chequeo_celulares || 0} móviles).`);
      setTimeout(() => setSuccessMsg(""), 6000);
    } catch (err) {
      console.error("Error al depurar motor de beneficios:", err);
      setServerError("No fue posible ejecutar el análisis predictivo.");
      setTimeout(() => setServerError(""), 6000);
    } finally {
      setEjecutandoMotorPredictivo(false);
    }
  };

  // Manejo de decimales (ej. porcentajeDescuentoMaximo)
  const handleFloatPercentageChange = (clave, rawValue) => {
    if (rawValue === '') {
      setFormData((prev) => ({ ...prev, [clave]: '' }));
      return;
    }
    let cleaned = rawValue.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      cleaned = parts[0] + '.' + parts.slice(1).join('');
    }
    const num = parseFloat(cleaned);
    if (!isNaN(num) && num > 100) {
      cleaned = '100';
    }
    setFormData((prev) => ({ ...prev, [clave]: cleaned }));
  };

  // Manejador genérico para inputs de texto o números
  const handleInputChange = (clave, value) => {
    setFormData((prev) => ({ ...prev, [clave]: value }));
  };

  // Función para auto-balancear los pesos del algoritmo al 100% de forma inteligente y equitativa
  const handleAutoBalancearAlgoritmo = () => {
    if (envioEsObligatorio) {
      setFormData((prev) => ({
        ...prev,
        pesoEvaluacion_Confiabilidad: '25',
        pesoEvaluacion_Tiempo: '25',
        pesoEvaluacion_Nivel: '25',
        pesoEvaluacion_Economico: '25',
        pesoEvaluacion_Envio: '0',
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        pesoEvaluacion_Confiabilidad: '20',
        pesoEvaluacion_Tiempo: '20',
        pesoEvaluacion_Nivel: '20',
        pesoEvaluacion_Economico: '20',
        pesoEvaluacion_Envio: '20',
      }));
    }
  };

  // Conmutador de interruptores booleanos ('True' / 'False')
  const handleToggleBoolean = (clave) => {
    setFormData((prev) => {
      const current = String(prev[clave]).toLowerCase() === 'true';
      const nuevo = current ? 'False' : 'True';
      const updated = { ...prev, [clave]: nuevo };

      // Si se activa o desactiva Envío Obligatorio, auto-redistribuir factores para mantener el 100%
      if (clave === 'criterioObligatorio_Envio') {
        if (nuevo === 'True') {
          updated.pesoEvaluacion_Envio = '0';
          updated.pesoEvaluacion_Confiabilidad = '25';
          updated.pesoEvaluacion_Tiempo = '25';
          updated.pesoEvaluacion_Nivel = '25';
          updated.pesoEvaluacion_Economico = '25';
        } else {
          updated.pesoEvaluacion_Envio = '20';
          updated.pesoEvaluacion_Confiabilidad = '20';
          updated.pesoEvaluacion_Tiempo = '20';
          updated.pesoEvaluacion_Nivel = '20';
          updated.pesoEvaluacion_Economico = '20';
        }
      }
      return updated;
    });
  };


  // Verificación de inputs obligatorios vacíos
  const tieneCamposCriticosVacios = [
    formData.pesoEvaluacion_Confiabilidad,
    formData.pesoEvaluacion_Tiempo,
    formData.pesoEvaluacion_Nivel,
    formData.pesoEvaluacion_Economico,
    ...(envioEsObligatorio ? [] : [formData.pesoEvaluacion_Envio]),
    formData.pesoAsignacion_CargaLaboral,
    formData.pesoAsignacion_Calificacion,
    formData.pesoAsignacion_Rapidez,
    formData.pesoAsignacion_Especialidad,
    formData.pesoAsignacion_Efectividad,
    formData.porcentajeDescuentoMaximo,
    formData.tiempoSesionInactiva,
    formData.maxIntentosLogin,
    formData.tamanoMaxArchivoMB,
    formData.backupRetencionCopias
  ].some((v) => v === '' || v === null || v === undefined);

  const isGuardarDeshabilitado = !isAlgoritmoBalanceado || !isAlgoritmoTecnicosBalanceado || tieneCamposCriticosVacios || isSaving || isLoading;

  // 3. Envío y persistencia de todos los cambios en PostgreSQL
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isGuardarDeshabilitado) return;

    setIsSaving(true);
    setServerError('');
    setSuccessMsg('');

    try {
      const activeToken = token || localStorage.getItem('access_token');
      const response = await axios.put(`${API_BASE_URL}/api/core/configuraciones/`, formData, {
        headers: {
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          'Content-Type': 'application/json'
        }
      });

      if (response.status === 200) {
        setSuccessMsg(
          response.data?.mensaje || 'Configuraciones del sistema actualizadas exitosamente.'
        );
        // Actualizar formData con los datos confirmados devueltos por el servidor
        if (response.data?.configuraciones) {
          setFormData((prev) => ({ ...prev, ...response.data.configuraciones }));
        }
      }
    } catch (err) {
      console.error('Error al persistir configuraciones:', err);
      if (err.response?.data) {
        const errorData = err.response.data;
        if (typeof errorData === 'string') {
          setServerError(errorData);
        } else if (errorData.detail) {
          setServerError(typeof errorData.detail === 'string' ? errorData.detail : JSON.stringify(errorData.detail));
        } else if (errorData.non_field_errors) {
          setServerError(errorData.non_field_errors.join(' '));
        } else {
          const primerCampo = Object.keys(errorData)[0];
          const mensaje = errorData[primerCampo];
          setServerError(
            Array.isArray(mensaje)
              ? `${primerCampo}: ${mensaje[0]}`
              : typeof mensaje === 'string'
              ? `${primerCampo}: ${mensaje}`
              : 'Error en la validación de los parámetros. Revisa los valores ingresados.'
          );
        }
      } else {
        setServerError('No fue posible conectar con el servidor para persistir los cambios.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Filtrado de visibilidad por categoría y búsqueda
  const isSectionVisible = (catId) => {
    if (selectedCategory !== 'all' && selectedCategory !== catId) return false;
    return true;
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 font-sans flex flex-col md:flex-row selection:bg-cyan-500/30 selection:text-cyan-200">
      
      {/* 1. Barra Lateral de Navegación Izquierda Persistente */}
      <AdminSidebar
        activeMenu="config-general"
        onSelectMenu={(val, item) => {
          if (item?.route && item.route !== '/admin/configuracion') {
            navigate(item.route);
            return;
          }
          if (val === 'config-general') {
            setSelectedCategory('all');
          } else if (val === 'config-notifications') {
            setSelectedCategory('institucional');
          } else if (val === 'config-audit') {
            setSelectedCategory('auditoria');
          } else if (val === 'admin-inventory' || val === 'catalog-categories' || val === 'inventory-stock') {
            navigate('/admin/inventario');
          } else if (val === 'config-zones') {
            navigate('/admin/zonas-cobertura');
          } else {
            navigate('/admin/dashboard', { state: { activeMenu: val } });
          }
        }}
      />

      {/* 2. Área de Contenido Principal (Columna Derecha) */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">

        {/* Cabecera Superior Unificada Cyber-Tech */}
        <AdminHeader
          category="Sistema"
          pageName="Configuración Global"
          title="Configuración Global del Sistema"
          onBack={() => {
            if (window.history.state && window.history.state.idx > 0) {
              navigate(-1);
            } else {
              navigate('/admin/dashboard');
            }
          }}
        />

      {/* 2. Notificación Flotante de Éxito (Toast) */}
      <AnimatePresence>
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="fixed top-20 right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-slate-900/95 border border-cyan-500/60 shadow-[0_10px_35px_rgba(6,182,212,0.35)] text-white backdrop-blur-xl"
          >
            <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-[#06B6D4] text-lg font-bold">
              ✓
            </div>
            <div>
              <p className="text-sm font-bold text-white tracking-tight">Configuración Guardada</p>
              <p className="text-xs text-cyan-300 font-mono">{successMsg}</p>
            </div>
            <button
              onClick={() => setSuccessMsg('')}
              className="text-slate-400 hover:text-white text-xs ml-2 font-mono"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3. Contenedor Principal */}
      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-8 w-full space-y-8">
        
        {/* Alerta de Error con Fade-Out de 6s */}
        <AnimatePresence>
          {serverError && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.4 }}
              className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/40 text-rose-200 text-sm flex items-start gap-3 shadow-lg shadow-rose-950/20"
            >
              <span className="text-rose-400 font-bold text-lg leading-none">⚠️</span>
              <div className="flex-1">
                <p className="font-bold text-rose-300 text-xs uppercase tracking-wider font-mono">
                  Atención en la Validación
                </p>
                <p className="mt-0.5 leading-relaxed text-xs sm:text-sm">{serverError}</p>
              </div>
              <button
                onClick={() => setServerError('')}
                className="text-rose-400 hover:text-white transition-colors text-xs font-mono px-2 py-1"
              >
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pestañas de Navegación por Categoría (Filtro Rápido) */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 custom-scrollbar">
          {CATEGORIAS_CONFIG.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all duration-200 flex items-center gap-2 border ${
                selectedCategory === cat.id
                  ? 'bg-[#8B5CF6]/20 border-[#8B5CF6] text-white shadow-[0_0_15px_rgba(139,92,246,0.25)]'
                  : 'bg-[#1E293B] border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              <span>{cat.label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                  selectedCategory === cat.id
                    ? 'bg-[#8B5CF6] text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {cat.badge}
              </span>
            </button>
          ))}
        </div>

        {/* 4. Spinner / Skeleton mientras carga */}
        {isLoading ? (
          <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-12 text-center space-y-6 shadow-2xl">
            <div className="relative w-16 h-16 mx-auto">
              <div className="w-16 h-16 border-4 border-cyan-500/20 border-t-[#06B6D4] rounded-full animate-spin" />
              <div className="absolute inset-0 w-16 h-16 border-4 border-violet-500/20 border-b-[#8B5CF6] rounded-full animate-spin [animation-duration:1.5s]" />
            </div>
            <div>
              <p className="text-white font-bold text-base tracking-wide">
                Cargando Parámetros del Sistema...
              </p>
              <p className="text-slate-400 text-xs font-mono mt-1">
                Sincronizando configuraciones
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 max-w-4xl mx-auto">
              <div className="h-24 bg-slate-800/60 rounded-xl animate-pulse" />
              <div className="h-24 bg-slate-800/60 rounded-xl animate-pulse delay-100" />
              <div className="h-24 bg-slate-800/60 rounded-xl animate-pulse delay-200" />
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-8">
            
            {/* ============================================================ */}
            {/* CATEGORÍA 1: ALGORITMO & COMPRAS (Crítico 100%) */}
            {/* ============================================================ */}
            {isSectionVisible('algoritmo') && (
              <div className="space-y-6">
                
                {/* Tarjeta del Algoritmo con Contador del 100% */}
                <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl relative overflow-hidden transition-all duration-200 hover:border-cyan-500/30">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-700/60 gap-4 mb-6">
                    <div>
                      <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                        Algoritmo de Evaluación de Proveedores (Ponderación 100%)
                      </h2>
                      <p className="text-xs text-slate-400 mt-1">
                        Ponderación para adjudicar automáticamente cotizaciones a proveedores. {envioEsObligatorio ? 'Al requerir Envío como condición obligatoria, el 100% se distribuye entre los 4 factores restantes.' : 'La suma de los 5 factores debe ser exactamente 100%.'}
                      </p>
                    </div>

                    {/* El Contador del 100% */}
                    <div className="shrink-0">
                      {isAlgoritmoBalanceado ? (
                        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500/10 border border-cyan-500/40 text-[#06B6D4] font-mono text-xs shadow-[0_0_15px_rgba(6,182,212,0.25)]">
                          <span className="text-emerald-400 font-bold text-base">✔</span>
                          <span className="font-semibold tracking-wide">Algoritmo balanceado (100%)</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 font-mono text-xs shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                          <span className="text-base leading-none">⚠️</span>
                          <span>
                            Suma actual: <strong className="text-white">{sumaAlgoritmo}%</strong> — Debe ser 100%{' '}
                            <span className="text-amber-400 font-bold">
                              ({100 - sumaAlgoritmo > 0 ? `Faltan ${100 - sumaAlgoritmo}%` : `Sobran ${sumaAlgoritmo - 100}%`})
                            </span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Barra de Distribución Visual Multicolor */}
                  <div className="space-y-2 mb-8">
                    <div className="flex justify-between items-center text-[11px] font-mono text-slate-400">
                      <span>Distribución Visual de Factores</span>
                      <span className={isAlgoritmoBalanceado ? 'text-cyan-400 font-bold' : 'text-amber-400 font-bold'}>
                        Total: {sumaAlgoritmo}% / 100%
                      </span>
                    </div>
                    <div className="w-full h-3.5 bg-slate-900 rounded-full overflow-hidden flex p-0.5 border border-slate-700/80">
                      <div style={{ width: `${Math.min(pesoConf, 100)}%` }} className="bg-[#06B6D4] h-full transition-all duration-300 rounded-l-full" title={`Confiabilidad: ${pesoConf}%`} />
                      <div style={{ width: `${Math.min(pesoTiem, 100)}%` }} className="bg-[#8B5CF6] h-full transition-all duration-300" title={`Tiempo: ${pesoTiem}%`} />
                      <div style={{ width: `${Math.min(pesoNive, 100)}%` }} className="bg-emerald-500 h-full transition-all duration-300" title={`Nivel Comercial: ${pesoNive}%`} />
                      <div style={{ width: `${Math.min(pesoEcon, 100)}%` }} className="bg-amber-500 h-full transition-all duration-300" title={`Económico: ${pesoEcon}%`} />
                      <div style={{ width: `${Math.min(pesoEnvi, 100)}%` }} className="bg-rose-500 h-full transition-all duration-300 rounded-r-full" title={`Envío: ${pesoEnvi}%`} />
                    </div>
                  </div>

                  {/* Grid de los 5 Inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
                    {/* Confiabilidad */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                          <label className="text-xs font-semibold text-slate-200">Confiabilidad (%)</label>
                        </div>
                        <CyberTooltip
                          title="Factor Confiabilidad"
                          text="Mide el desempeño histórico del proveedor: tasa de cumplimiento en plazos de entrega pactados, calidad de artículos y tasa nula de reclamos."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoEvaluacion_Confiabilidad}
                          onChange={(e) => handlePercentageChange('pesoEvaluacion_Confiabilidad', e.target.value)}
                          placeholder="20"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Historial de cumplimiento y reputación del proveedor.</p>
                    </div>

                    {/* Tiempo */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
                          <label className="text-xs font-semibold text-slate-200">Tiempo Entrega (%)</label>
                        </div>
                        <CyberTooltip
                          title="Factor Tiempo de Entrega"
                          text="Premia la celeridad prometida por el proveedor para despachar y entregar los insumos en el taller o sucursal."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoEvaluacion_Tiempo}
                          onChange={(e) => handlePercentageChange('pesoEvaluacion_Tiempo', e.target.value)}
                          placeholder="20"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Velocidad y días estimados de entrega.</p>
                    </div>

                    {/* Nivel */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          <label className="text-xs font-semibold text-slate-200">Nivel Comercial (%)</label>
                        </div>
                        <CyberTooltip
                          title="Factor Nivel Comercial"
                          text="Evalúa la jerarquía comercial, volumen habitual de aprovisionamiento, solvencia y solidez postventa del proveedor."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoEvaluacion_Nivel}
                          onChange={(e) => handlePercentageChange('pesoEvaluacion_Nivel', e.target.value)}
                          placeholder="20"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Categoría o envergadura comercial del proveedor.</p>
                    </div>

                    {/* Económico */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                          <label className="text-xs font-semibold text-slate-200">Oferta Económica (%)</label>
                        </div>
                        <CyberTooltip
                          title="Factor Oferta Económica"
                          text="Pondera el valor del precio cotizado por ítem o total. A menor precio global, mayor puntuación relativa asignada."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoEvaluacion_Economico}
                          onChange={(e) => handlePercentageChange('pesoEvaluacion_Economico', e.target.value)}
                          placeholder="20"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Precio unitario y total presupuestado.</p>
                    </div>

                    {/* Envío */}
                    <div className={`p-4 rounded-xl border space-y-3 transition-all ${
                      envioEsObligatorio
                        ? 'bg-rose-950/20 border-rose-500/40'
                        : 'bg-slate-900/70 border-slate-800'
                    }`}>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                          <label className="text-xs font-semibold text-slate-200">Condición Envío</label>
                          <CyberTooltip
                            title="Condición de Logística y Envío"
                            text="Pondera si el proveedor incluye flete a taller o cobertura de despacho. Si se configura como Obligatorio, se descartan automáticamente cotizaciones sin entrega a taller y este porcentaje pasa a 0%."
                          />
                        </div>
                        {envioEsObligatorio && (
                          <span className="px-2 py-0.5 text-[9px] font-bold rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 uppercase font-mono">
                            Excluyente
                          </span>
                        )}
                      </div>

                      {envioEsObligatorio ? (
                        <div className="py-2.5 px-3 bg-slate-950/90 rounded-lg border border-rose-500/30 text-[11px] text-rose-300 font-mono flex items-center justify-between">
                          <span>✓ Requisito Excluyente</span>
                          <span className="text-[10px] text-rose-400">0%</span>
                        </div>
                      ) : (
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={formData.pesoEvaluacion_Envio}
                            onChange={(e) => handlePercentageChange('pesoEvaluacion_Envio', e.target.value)}
                            placeholder="20"
                            className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                          />
                          <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                        </div>
                      )}

                      <p className="text-[10px] text-slate-400 leading-tight">
                        {envioEsObligatorio
                          ? 'Se exige entrega obligatoria; proveedores sin logística son descartados.'
                          : 'Ponderación porcentual de cobertura y logística.'}
                      </p>

                      {/* Conmutador de Envío Obligatorio - Ubicado DEBAJO de la condición de envío */}
                      <div className="pt-2.5 border-t border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-white">¿Envío Obligatorio?</span>
                          <CyberTooltip
                            title="Requisito Obligatorio de Despacho"
                            text="Al activarlo, el algoritmo descarta inmediatamente cualquier oferta donde el proveedor no realice flete a taller. El factor pasa a 0% y el 100% se reparte entre los 4 factores restantes."
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('criterioObligatorio_Envio')}
                          className={`w-10 h-5 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                            isBooleanActive('criterioObligatorio_Envio')
                              ? 'bg-rose-500 border-rose-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                          title="Alternar obligatoriedad de envío a taller"
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                              isBooleanActive('criterioObligatorio_Envio') ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Parámetros de Operación de Abastecimiento */}
                <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl">
                  <h3 className="text-base font-bold text-white mb-1">Parámetros Operativos de Abastecimiento</h3>
                  <p className="text-xs text-slate-400 mb-6">Reglas de generación automática de Órdenes de Compra y presupuestos.</p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* autoAbastecimientoActivo */}
                    <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white block">Auto-Abastecimiento Activo</span>
                          <CyberTooltip
                            title="Interruptor de Auto-Abastecimiento"
                            text="Control maestro que habilita o suspende la generación autónoma de solicitudes de cotización y órdenes de compra ante quiebres de inventario."
                          />
                        </div>
                        <span className="text-[10px] text-slate-400">Interruptor maestro de compras automáticas</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleBoolean('autoAbastecimientoActivo')}
                        className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                          isBooleanActive('autoAbastecimientoActivo')
                            ? 'bg-[#06B6D4] border-cyan-400'
                            : 'bg-slate-800 border-slate-700'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            isBooleanActive('autoAbastecimientoActivo') ? 'translate-x-6' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>

                    {/* modoDisparadorAbastecimiento */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Modo Disparador del Motor
                        </label>
                        <CyberTooltip
                          title="Modo Disparador del Motor"
                          text="Criterio de activación: 'Híbrido' (combina eventos inmediatos y consolidación periódica), 'Transaccional' (inmediato al registrarse quiebre o insumo de taller) o 'Programado' (exclusivamente por rutina de fondo)."
                        />
                      </div>
                      <select
                        value={formData.modoDisparadorAbastecimiento}
                        onChange={(e) => handleInputChange('modoDisparadorAbastecimiento', e.target.value)}
                        className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-xs focus:border-[#8B5CF6] focus:outline-none"
                      >
                        <option value="HIBRIDO">Híbrido (Tiempo Real + Rutina Periódica)</option>
                        <option value="TRANSACCIONAL">Transaccional (Quiebres de Stock y Taller)</option>
                        <option value="PROGRAMADO">Programado Periódico (Cron / Daemon)</option>
                      </select>
                      <p className="text-[10px] text-slate-400">Determina cuándo se disparan las evaluaciones de compra.</p>
                    </div>

                    {/* estrategiaLoteReposicion */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Estrategia de Lote de Reposición
                        </label>
                        <CyberTooltip
                          title="Estrategia de Lote de Reposición"
                          text="Método para calcular el volumen a comprar: 'Brecha al Stock Mínimo' (compra lo faltante para alcanzar el mínimo), 'Doble del Mínimo' (establece un buffer o colchón de seguridad) o 'Lote Fijo' (compra una cantidad equivalente al stock mínimo)."
                        />
                      </div>
                      <select
                        value={formData.estrategiaLoteReposicion}
                        onChange={(e) => handleInputChange('estrategiaLoteReposicion', e.target.value)}
                        className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-xs focus:border-[#8B5CF6] focus:outline-none"
                      >
                        <option value="BRECHA_MINIMO">Brecha al Stock Mínimo (Mínimo - Actual)</option>
                        <option value="DOBLE_MINIMO">Doble del Mínimo ((Mínimo × 2) - Actual)</option>
                        <option value="STOCK_MINIMO_FIJO">Lote Fijo Equivalente al Mínimo</option>
                      </select>
                      <p className="text-[10px] text-slate-400">Fórmula para computar el volumen de compra sugerido.</p>
                    </div>

                    {/* frecuenciaGeneracionOC_dias */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Frecuencia Agrupación Rutinaria (Días)
                        </label>
                        <CyberTooltip
                          title="Frecuencia de Agrupación Periódica"
                          text="Número de días que el motor espera para acumular pedidos de reposición en una orden de compra conjunta, reduciendo costos de envío y accediendo a mejores precios."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.frecuenciaGeneracionOC_dias}
                        onChange={(e) => handleInputChange('frecuenciaGeneracionOC_dias', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Ventana temporal para consolidar pedidos de inventario general.</p>
                    </div>

                    {/* esperaUrgenciaTecnicaHoras */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Espera Insumos Taller (Horas)
                        </label>
                        <CyberTooltip
                          title="Espera de Repuestos Urgentes de Taller"
                          text="Tiempo de consolidación de insumos para diagnósticos técnicos. Configurado en 0 horas, el sistema emite la orden de compra o cotización de manera instantánea."
                        />
                      </div>
                      <CyberNumberInput
                        min="0"
                        value={formData.esperaUrgenciaTecnicaHoras}
                        onChange={(e) => handleInputChange('esperaUrgenciaTecnicaHoras', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">0 horas = Emisión al instante para reparaciones urgentes.</p>
                    </div>

                    {/* diasEsperaCotizacion */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Días Espera Cotizaciones
                        </label>
                        <CyberTooltip
                          title="Plazo para Cotizaciones"
                          text="Días hábiles otorgados a los proveedores invitados para cargar ofertas económicas antes de cerrar la solicitud y evaluar al ganador."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.diasEsperaCotizacion}
                        onChange={(e) => handleInputChange('diasEsperaCotizacion', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Plazo hábil a proveedores para cargar presupuestos.</p>
                    </div>

                    {/* diasValidezCotizacion */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Vigencia de Cotizaciones (Días)
                        </label>
                        <CyberTooltip
                          title="Validez Temporal de Presupuestos de Proveedores"
                          text="Cantidad de días corridos durante los cuales las ofertas de proveedores se consideran válidas para adjudicación y emisión de órdenes de compra."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.diasValidezCotizacion}
                        onChange={(e) => handleInputChange('diasValidezCotizacion', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Días que las ofertas de proveedores siguen vigentes para compra.</p>
                    </div>

                    {/* toleranciaHorasIncumplimientoUrgente */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Tolerancia Incumplimiento Taller (Horas)
                        </label>
                        <CyberTooltip
                          title="Tolerancia de Urgencia en Taller"
                          text="Horas de gracia tras vencer la fecha comprometida de entrega en reparaciones. Superado este plazo, la orden se cancela y se penaliza la confiabilidad del proveedor con -10 puntos."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.toleranciaHorasIncumplimientoUrgente}
                        onChange={(e) => handleInputChange('toleranciaHorasIncumplimientoUrgente', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Horas tras la promesa antes de cancelar orden de taller y penalizar (-10 pts).</p>
                    </div>

                    {/* diasToleranciaIncumplimientoProveedor */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Tolerancia Incumplimiento Proveedor (Días)
                        </label>
                        <CyberTooltip
                          title="Tolerancia Comercial Ordinaria"
                          text="Días de gracia concedidos a pedidos comerciales de almacén antes de registrar retraso y aplicar una penalización de -5 puntos en el historial del proveedor."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.diasToleranciaIncumplimientoProveedor}
                        onChange={(e) => handleInputChange('diasToleranciaIncumplimientoProveedor', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Días de gracia para órdenes comerciales normales antes de penalizar (-5 pts).</p>
                    </div>

                    {/* mesesInactividadProveedorSinRespuesta */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-200">
                          Inactivación Automática de Proveedor (Meses)
                        </label>
                        <CyberTooltip
                          title="Inactivación Automática por Falta de Respuesta"
                          text="Cantidad de meses tras los cuales, si un proveedor no responde ninguna orden de compra enviada, el sistema lo marca automáticamente como inactivo y registra un log de auditoría."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        max="120"
                        value={formData.mesesInactividadProveedorSinRespuesta}
                        onChange={(e) => handleInputChange('mesesInactividadProveedorSinRespuesta', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Meses sin contestar órdenes de compra antes de inactivar al proveedor y generar log.</p>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================ */}
            {/* CATEGORÍA: TALLER & SERVICIO TÉCNICO                         */}
            {/* ============================================================ */}
            {isSectionVisible('taller') && (
              <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-slate-700/60 gap-4">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      Taller & Servicio Técnico
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Parámetros operativos para emisión de presupuestos, fijación de tarifas de mano de obra y permisos del técnico.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* costo_diagnostico_base */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-white">
                        Costo de Diagnóstico Base ($ ARS)
                      </label>
                      <CyberTooltip
                        title="Tarifa Base de Diagnóstico Técnico"
                        text="Importe monetario cobrado por única vez al cliente al iniciar una orden de servicio técnico para cubrir la evaluación inicial."
                      />
                    </div>
                    <CyberNumberInput
                      id="costo_diagnostico_base"
                      name="costo_diagnostico_base"
                      min="0"
                      step="100.0"
                      prefix="$"
                      value={formData.costo_diagnostico_base}
                      onChange={(e) => handleInputChange('costo_diagnostico_base', e.target.value)}
                      placeholder="5000.0"
                    />
                    <p className="text-[10px] text-slate-400">
                      Monto base inicial cobrado obligatoriamente por adelantado o registrado como deuda pendiente en mostrador.
                    </p>
                  </div>

                  {/* costoManoDeObra */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Costo de Mano de Obra Base ($ ARS)
                      </label>
                      <CyberTooltip
                        title="Tarifa Base de Mano de Obra"
                        text="Importe estándar sugerido que se precarga de manera automática en cada nuevo diagnóstico técnico de reparación."
                      />
                    </div>
                    <CyberNumberInput
                      id="costoManoDeObra"
                      name="costoManoDeObra"
                      min="0"
                      step="0.50"
                      prefix="$"
                      value={formData.costoManoDeObra}
                      onChange={(e) => handleInputChange('costoManoDeObra', e.target.value)}
                      placeholder="30000.0"
                    />
                    <p className="text-[10px] text-slate-400">
                      Importe monetario base predeterminado cargado automáticamente en los diagnósticos técnicos de taller.
                    </p>
                  </div>

                  {/* permitirCostoManoDeObraPropio */}
                  <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 flex items-center justify-between">
                    <div className="pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white block">
                          Permitir Costo de Mano de Obra Propio
                        </span>
                        <CyberTooltip
                          title="Edición de Mano de Obra por Técnico"
                          text="Si está habilitado, el personal técnico puede ajustar libremente el costo de mano de obra según la complejidad del trabajo. Si se desactiva, queda bloqueado al valor base institucional."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Si está activado, el técnico podrá modificar manualmente el costo de mano de obra al cargar un diagnóstico. Si está desactivado, el valor base quedará fijado y bloqueado para su edición.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('permitirCostoManoDeObraPropio')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                        isBooleanActive('permitirCostoManoDeObraPropio')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('permitirCostoManoDeObraPropio') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* diasGarantiaReparacion */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Garantía de Servicio (Días)
                      </label>
                      <CyberTooltip
                        title="Plazo Legal de Garantía Técnica"
                        text="Días de cobertura técnica oficial otorgados al cliente tras la entrega conforme del dispositivo. Figura en el remito/factura y términos de servicio."
                      />
                    </div>
                    <CyberNumberInput
                      id="diasGarantiaReparacion"
                      name="diasGarantiaReparacion"
                      min="1"
                      step="1"
                      value={formData.diasGarantiaReparacion}
                      onChange={(e) => handleInputChange('diasGarantiaReparacion', e.target.value)}
                      placeholder="90"
                    />
                    <p className="text-[10px] text-slate-400">
                      Plazo legal de garantía emitido en constancias y términos tras entregar el equipo.
                    </p>
                  </div>

                  {/* diasLimiteRetiroEquipo */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Plazo Límite de Retiro (Días)
                      </label>
                      <CyberTooltip
                        title="Custodia y Rezago Legal"
                        text="Días corridos de guarda que tiene el cliente para retirar su equipo reparado antes de aplicar costos por depósito o declarar rezago legal."
                      />
                    </div>
                    <CyberNumberInput
                      id="diasLimiteRetiroEquipo"
                      name="diasLimiteRetiroEquipo"
                      min="1"
                      step="1"
                      value={formData.diasLimiteRetiroEquipo}
                      onChange={(e) => handleInputChange('diasLimiteRetiroEquipo', e.target.value)}
                      placeholder="60"
                    />
                    <p className="text-[10px] text-slate-400">
                      Días de guarda tras finalización antes de aplicar cargos de depósito o rezago.
                    </p>
                  </div>
                </div>

                {/* Subtarjeta: Algoritmo Inteligente de Asignación a Técnicos */}
                <div className="mt-8 pt-8 border-t border-slate-700/60 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white tracking-tight">
                          Algoritmo de Asignación Inteligente a Técnicos
                        </h3>
                        <CyberTooltip
                          title="Distribución Inteligente de Reparaciones"
                          text="Motor matemático que evalúa en tiempo real a los técnicos activos y adjudica automáticamente las nuevas órdenes de trabajo balanceando carga laboral, reputación de clientes, rapidez de resolución, especialidad y tasa de efectividad."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Ponderación para distribuir órdenes de servicio. La suma de los 5 parámetros debe ser exactamente 100%.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Switch Maestro de Auto-Asignación */}
                      <div className="flex items-center gap-2 bg-slate-900/90 px-3.5 py-2 rounded-xl border border-slate-800">
                        <span className="text-xs font-semibold text-slate-200">Auto-Asignación:</span>
                        <CyberTooltip
                          title="Auto-Asignación Activa"
                          text="Al estar habilitado, las reparaciones iniciadas virtualmente o recepcionadas en mostrador se distribuyen de inmediato al técnico con mejor puntaje ponderado. Al desactivarse, quedan asignadas manualmente al personal recepcionista."
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('autoAsignacionTecnicosActiva')}
                          className={`w-11 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                            isBooleanActive('autoAsignacionTecnicosActiva')
                              ? 'bg-[#06B6D4] border-cyan-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white transition-transform ${
                              isBooleanActive('autoAsignacionTecnicosActiva') ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Badge del 100% */}
                      <div className="shrink-0">
                        {isAlgoritmoTecnicosBalanceado ? (
                          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-purple-500/10 border border-purple-500/40 text-purple-300 font-mono text-xs shadow-[0_0_15px_rgba(139,92,246,0.25)]">
                            <span className="text-emerald-400 font-bold text-sm">✔</span>
                            <span className="font-semibold tracking-wide">Ponderación balanceada (100%)</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-300 font-mono text-xs shadow-[0_0_15px_rgba(245,158,11,0.2)]">
                            <span className="text-sm leading-none">⚠️</span>
                            <span>
                              Suma: <strong className="text-white">{sumaAlgoritmoTecnicos}%</strong> —{' '}
                              <span className="text-amber-400 font-bold">
                                {100 - sumaAlgoritmoTecnicos > 0 ? `Faltan ${100 - sumaAlgoritmoTecnicos}%` : `Sobran ${sumaAlgoritmoTecnicos - 100}%`}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={handleAutoBalancearTecnicos}
                              className="ml-1 px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 hover:bg-purple-500/30 border border-purple-500/40 text-[10px] font-bold transition-colors"
                            >
                              ⚡ Auto-Balancear
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Barra de Distribución Visual Multicolor */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center text-[11px] font-mono text-slate-400">
                      <span>Distribución de Parámetros de Asignación</span>
                      <span className={isAlgoritmoTecnicosBalanceado ? 'text-purple-400 font-bold' : 'text-amber-400 font-bold'}>
                        Total: {sumaAlgoritmoTecnicos}% / 100%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-slate-900 rounded-full overflow-hidden flex p-0.5 border border-slate-700/80">
                      <div style={{ width: `${Math.min(pesoTecCarga, 100)}%` }} className="bg-[#06B6D4] h-full transition-all duration-300 rounded-l-full" title={`Carga Laboral: ${pesoTecCarga}%`} />
                      <div style={{ width: `${Math.min(pesoTecCalif, 100)}%` }} className="bg-[#8B5CF6] h-full transition-all duration-300" title={`Calificación: ${pesoTecCalif}%`} />
                      <div style={{ width: `${Math.min(pesoTecRapi, 100)}%` }} className="bg-emerald-500 h-full transition-all duration-300" title={`Rapidez: ${pesoTecRapi}%`} />
                      <div style={{ width: `${Math.min(pesoTecEspe, 100)}%` }} className="bg-amber-500 h-full transition-all duration-300" title={`Especialidad: ${pesoTecEspe}%`} />
                      <div style={{ width: `${Math.min(pesoTecEfec, 100)}%` }} className="bg-rose-500 h-full transition-all duration-300 rounded-r-full" title={`Efectividad: ${pesoTecEfec}%`} />
                    </div>
                  </div>

                  {/* Grid de los 5 Inputs de Ponderación de Técnicos */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                    {/* Carga Laboral */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#06B6D4]" />
                          <label className="text-xs font-semibold text-slate-200">Carga Laboral (%)</label>
                        </div>
                        <CyberTooltip
                          title="Ponderación: Carga Laboral"
                          text="Asigna mayor prioridad a técnicos con menor cantidad de reparaciones activas en taller, evitando sobrecarga y tiempos de espera ociosos."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoAsignacion_CargaLaboral}
                          onChange={(e) => handlePercentageChange('pesoAsignacion_CargaLaboral', e.target.value)}
                          placeholder="30"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Menor volumen de órdenes en curso = Mayor prioridad.</p>
                    </div>

                    {/* Calificación de Clientes */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
                          <label className="text-xs font-semibold text-slate-200">Calificación (%)</label>
                        </div>
                        <CyberTooltip
                          title="Ponderación: Calificación de Clientes"
                          text="Premia con mayor volumen de trabajos a los técnicos que obtienen mejores promedios históricos en las calificaciones y reseñas de los clientes."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoAsignacion_Calificacion}
                          onChange={(e) => handlePercentageChange('pesoAsignacion_Calificacion', e.target.value)}
                          placeholder="25"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Promedio de satisfacción y estrellas otorgadas por clientes.</p>
                    </div>

                    {/* Rapidez de Reparación */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          <label className="text-xs font-semibold text-slate-200">Rapidez (%)</label>
                        </div>
                        <CyberTooltip
                          title="Ponderación: Rapidez de Reparación"
                          text="Premia la celeridad y agilidad técnica evaluando el promedio de días hábiles transcurridos desde la recepción del equipo hasta su finalización."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoAsignacion_Rapidez}
                          onChange={(e) => handlePercentageChange('pesoAsignacion_Rapidez', e.target.value)}
                          placeholder="20"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Menor promedio de días de resolución por reparación.</p>
                    </div>

                    {/* Especialidad en Categoría */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                          <label className="text-xs font-semibold text-slate-200">Especialidad (%)</label>
                        </div>
                        <CyberTooltip
                          title="Ponderación: Especialidad en Categoría"
                          text="Privilegia al técnico con mayor experiencia comprobada y cantidad de reparaciones resueltas con éxito en la categoría específica del dispositivo."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoAsignacion_Especialidad}
                          onChange={(e) => handlePercentageChange('pesoAsignacion_Especialidad', e.target.value)}
                          placeholder="15"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Historial de órdenes resueltas en la misma categoría técnica.</p>
                    </div>

                    {/* Tasa de Efectividad */}
                    <div className="bg-slate-900/70 p-4 rounded-xl border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                          <label className="text-xs font-semibold text-slate-200">Efectividad (%)</label>
                        </div>
                        <CyberTooltip
                          title="Ponderación: Tasa de Efectividad"
                          text="Proporción de reparaciones exitosamente concluidas frente al total de órdenes asignadas (penaliza cancelaciones o rechazos)."
                        />
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formData.pesoAsignacion_Efectividad}
                          onChange={(e) => handlePercentageChange('pesoAsignacion_Efectividad', e.target.value)}
                          placeholder="10"
                          className="w-full bg-slate-950/80 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-tight">Porcentaje de resoluciones exitosas vs cancelaciones.</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* CATEGORÍA 2: FIDELIZACIÓN & LOGÍSTICA */}
            {/* ============================================================ */}
            {isSectionVisible('fidelizacion') && (
              <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="flex items-center justify-between pb-6 border-b border-slate-700/60">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                      Fidelización, Descuentos y Tarifas Logísticas
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Control del motor de beneficios a clientes y costos configurables de transporte.
                    </p>
                  </div>
                  {/* motorBeneficiosActivo */}
                  <div className="flex items-center gap-3 bg-slate-900/80 px-4 py-2 rounded-xl border border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-200">Motor de Beneficios:</span>
                      <CyberTooltip
                        title="Motor de Beneficios"
                        text="Habilita o suspende la asignación automática de cupones de descuento y promociones de fidelización para clientes recurrentes."
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('motorBeneficiosActivo')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border ${
                        isBooleanActive('motorBeneficiosActivo')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('motorBeneficiosActivo') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* porcentajeDescuentoMaximo */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Descuento Máximo (%)
                      </label>
                      <CyberTooltip
                        title="Tope Máximo de Descuento"
                        text="Porcentaje tope admisible que puede otorgar cualquier beneficio o cupón generado para proteger los márgenes del negocio."
                      />
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={formData.porcentajeDescuentoMaximo}
                        onChange={(e) => handleFloatPercentageChange('porcentajeDescuentoMaximo', e.target.value)}
                        placeholder="5.0"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm pr-8 focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                      <span className="absolute right-3 top-2 text-slate-400 font-mono text-sm">%</span>
                    </div>
                    <p className="text-[10px] text-slate-400">Tope máximo permitido para cupones automáticos.</p>
                  </div>

                  {/* limitePromocionesMensual */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Límite Promociones Mensuales
                      </label>
                      <CyberTooltip
                        title="Límite Mensual de Promociones"
                        text="Tope máximo de beneficios y promociones que un cliente individual puede recibir o acumular en un mes calendario."
                      />
                    </div>
                    <CyberNumberInput
                      min="0"
                      value={formData.limitePromocionesMensual}
                      onChange={(e) => handleInputChange('limitePromocionesMensual', e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400">Cantidad tope de beneficios por mes calendario.</p>
                  </div>

                  {/* periodoRefrigerioCliente */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Período de Refrigerio (Días)
                      </label>
                      <CyberTooltip
                        title="Período de Refrigerio"
                        text="Días de espera obligatorios tras usar un cupón antes de que el cliente sea elegible para recibir un nuevo beneficio."
                      />
                    </div>
                    <CyberNumberInput
                      min="0"
                      value={formData.periodoRefrigerioCliente}
                      onChange={(e) => handleInputChange('periodoRefrigerioCliente', e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400">Tiempo de espera antes de una nueva promoción.</p>
                  </div>

                  {/* vigenciaBeneficioDefecto */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Vigencia Beneficio (Horas)
                      </label>
                      <CyberTooltip
                        title="Vigencia del Beneficio"
                        text="Horas de vida activa del cupón promocional antes de caducar si el cliente no lo aplica en su compra."
                      />
                    </div>
                    <CyberNumberInput
                      min="1"
                      value={formData.vigenciaBeneficioDefecto}
                      onChange={(e) => handleInputChange('vigenciaBeneficioDefecto', e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400">Horas de validez antes de la caducidad del cupón.</p>
                  </div>
                </div>

                {/* Herramienta de Depuración y Diagnóstico del Motor Predictivo */}
                <div className="pt-4 border-t border-slate-700/60">
                  <div className="p-4 rounded-xl bg-slate-900/60 border border-violet-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 font-mono uppercase tracking-wider">
                        <span>🧪</span>
                        <span>Diagnóstico y Depuración del Motor Predictivo</span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-1">
                        Permite forzar el ciclo de análisis predictivo bajo demanda para pruebas internas de desarrollo.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={ejecutandoMotorPredictivo}
                      onClick={handleEjecutarDepuracionMotor}
                      className="px-4 py-2 rounded-lg bg-violet-600/30 hover:bg-violet-600/50 text-violet-200 border border-violet-500/50 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      {ejecutandoMotorPredictivo ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-violet-300 border-t-transparent rounded-full animate-spin" />
                          <span>Evaluando...</span>
                        </>
                      ) : (
                        <>
                          <span>⚡</span>
                          <span>Ejecutar Análisis Predictivo Ahora</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Tarifas de Logística */}
                <div className="pt-6 border-t border-slate-700/60">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 font-mono">
                    Tarifas de Logística y Envíos ($)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Envío Local ($)</label>
                        <CyberTooltip title="Tarifa Envío Local" text="Tarifa plana de despacho para direcciones dentro del radio urbano de la ciudad sede." />
                      </div>
                      <CyberNumberInput
                        min="0"
                        prefix="$"
                        step="50"
                        value={formData.envioLocal}
                        onChange={(e) => handleInputChange('envioLocal', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Entrega dentro de la ciudad sede.</p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Envío Regional ($)</label>
                        <CyberTooltip title="Tarifa Envío Regional" text="Tarifa para destinos fuera de la ciudad pero dentro del territorio provincial." />
                      </div>
                      <CyberNumberInput
                        min="0"
                        prefix="$"
                        step="50"
                        value={formData.envioRegional}
                        onChange={(e) => handleInputChange('envioRegional', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Fuera de la ciudad, en la provincia.</p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Envío Nacional ($)</label>
                        <CyberTooltip title="Tarifa Envío Nacional" text="Tarifa logística de envío hacia cualquier otra provincia del país." />
                      </div>
                      <CyberNumberInput
                        min="0"
                        prefix="$"
                        step="50"
                        value={formData.envioNacional}
                        onChange={(e) => handleInputChange('envioNacional', e.target.value)}
                      />
                      <p className="text-[10px] text-slate-400">Resto del territorio nacional.</p>
                    </div>
                  </div>
                </div>

                {/* Acceso a Gestión de Zonas de Cobertura */}
                <div className="pt-6 border-t border-slate-700/60">
                  <div className="bg-gradient-to-r from-slate-900/90 via-[#1E293B]/80 to-slate-900/90 border border-cyan-500/30 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-lg shadow-cyan-950/20">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#06B6D4]/20 to-[#8B5CF6]/20 border border-cyan-500/40 flex items-center justify-center shrink-0 text-cyan-400">
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-white tracking-tight">
                            Administración de Zonas de Cobertura
                          </h3>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-cyan-500/20 border border-cyan-500/40 text-cyan-300">
                            Logística Territorial
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
                          Define y segmenta la disponibilidad geográfica del servicio para envíos y soporte técnico por País, Provincia y Ciudad. Administra los permisos de cobertura de forma centralizada sin sobrecargar la configuración general.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate('/admin/zonas-cobertura')}
                      className="px-5 py-2.5 rounded-xl bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 font-bold text-xs sm:text-sm tracking-wide shadow-lg shadow-cyan-500/25 active:scale-95 transition-all flex items-center justify-center gap-2.5 shrink-0 group cursor-pointer"
                    >
                      <span>Administrar Zonas de Cobertura</span>
                      <svg className="w-4 h-4 text-white group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* 💳 Pasarela de Pagos Digitales - Mercado Pago */}
                <div className="pt-6 border-t border-slate-700/60 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                          </svg>
                        </div>
                        <h3 className="text-base font-bold text-white tracking-tight">
                          Pasarela de Pagos Digitales (Mercado Pago)
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/20 border border-violet-500/40 text-violet-300">
                          Parámetros Dinámicos
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        Configura las credenciales de tu cuenta de vendedor para cobrar órdenes de compra y sincronizar transacciones mediante Webhooks oficiales.
                      </p>
                    </div>

                    <a
                      href="https://www.mercadopago.com/developers/panel/credentials"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300 underline font-semibold transition-colors shrink-0"
                    >
                      <span>Obtener Credenciales MP</span>
                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                    </a>
                  </div>

                  {/* Callout de Seguridad */}
                  <div className="p-3.5 rounded-xl bg-slate-900/80 border border-violet-500/30 flex items-start gap-3">
                    <span className="text-violet-400 text-base leading-none">🛡️</span>
                    <div className="space-y-0.5 text-xs">
                      <span className="font-bold text-violet-300 font-mono">Seguridad & Privacidad de Pasarela</span>
                      <p className="text-slate-400 text-[11px] leading-relaxed">
                        El <strong>Access Token</strong> y el <strong>Webhook Secret</strong> nunca son expuestos al frontend del cliente ni a usuarios sin privilegios administrativos. Si los valores se dejan en <code className="text-cyan-300 bg-slate-800 px-1 py-0.5 rounded">S/N</code>, el sistema utilizará de forma automática las variables de entorno de respaldo configuradas en el servidor.
                      </p>
                    </div>
                  </div>

                  {/* Grilla de Credenciales */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 pt-2">
                    {/* Public Key */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <label className="block text-xs font-semibold text-slate-300">
                            Public Key (Pública)
                          </label>
                          <CyberTooltip title="Public Key MP" text="Clave pública empleada por el SDK del frontend para inicializar el formulario seguro de pago." />
                        </div>
                        <span className="text-[10px] text-cyan-400 font-mono">Frontend / Checkout</span>
                      </div>
                      <input
                        type="text"
                        value={formData.mpPublicKey}
                        onChange={(e) => handleInputChange('mpPublicKey', e.target.value)}
                        placeholder="APP_USR-xxxx-xxxx o TEST-xxxx"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-xs focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                      <p className="text-[10px] text-slate-400">
                        Llave pública necesaria para inicializar el SDK y generar el checkout seguro.
                      </p>
                    </div>

                    {/* Access Token */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <label className="block text-xs font-semibold text-slate-300">
                            Access Token (Privado)
                          </label>
                          <CyberTooltip title="Access Token MP" text="Token privado del comercio para registrar pagos, emitir preferencias y procesar reembolsos en el servidor." />
                        </div>
                        <span className="text-[10px] text-violet-400 font-mono">Backend DRF</span>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          name="mp_access_token_cfg"
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-form-type="other"
                          spellCheck={false}
                          style={!mostrarAccessTokenMP ? { WebkitTextSecurity: 'disc' } : undefined}
                          value={formData.mpAccessToken}
                          onChange={(e) => handleInputChange('mpAccessToken', e.target.value)}
                          placeholder="APP_USR-xxxx-xxxx o TEST-xxxx"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-white font-mono text-xs focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setMostrarAccessTokenMP(!mostrarAccessTokenMP)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors p-1 cursor-pointer"
                          title={mostrarAccessTokenMP ? 'Ocultar token' : 'Revelar token'}
                        >
                          {mostrarAccessTokenMP ? (
                            <svg className="w-4 h-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          )}
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Token secreto del vendedor para crear preferencias e interactuar con la API.
                      </p>
                    </div>

                    {/* Webhook Secret */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <label className="block text-xs font-semibold text-slate-300">
                            Webhook Secret (Firma)
                          </label>
                          <CyberTooltip title="Secreto Webhook MP" text="Firma criptográfica HMAC SHA-256 para verificar la autenticidad de las notificaciones enviadas por Mercado Pago." />
                        </div>
                        <span className="text-[10px] text-violet-400 font-mono">HMAC SHA-256</span>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          name="mp_webhook_secret_cfg"
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-form-type="other"
                          spellCheck={false}
                          style={!mostrarWebhookSecretMP ? { WebkitTextSecurity: 'disc' } : undefined}
                          value={formData.mpWebhookSecret}
                          onChange={(e) => handleInputChange('mpWebhookSecret', e.target.value)}
                          placeholder="Secreto de firma de notificaciones"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-3 pr-10 py-2 text-white font-mono text-xs focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setMostrarWebhookSecretMP(!mostrarWebhookSecretMP)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition-colors p-1 cursor-pointer"
                          title={mostrarWebhookSecretMP ? 'Ocultar secret' : 'Revelar secret'}
                        >
                          {mostrarWebhookSecretMP ? (
                            <svg className="w-4 h-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                            </svg>
                          ) : (
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          )}
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-400">
                        Clave de firma para validar que las llamadas del webhook sean auténticas.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tiempos de Reserva y Seguridad de Ventas (CU-42) */}
                <div className="pt-6 border-t border-slate-700/60">
                  <div className="mb-4">
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-2">
                      <span>⏱️</span>
                      <span>Tiempos de Reserva y Códigos de Operación</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Reglas temporales para la expiración de órdenes pendientes, caducidad de preferencias de pago y longitud de códigos seguros.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                    {/* minutosReservaVentaPendiente */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Reserva de Stock (Minutos)
                        </label>
                        <CyberTooltip
                          title="Tiempo de Reserva de Mercadería"
                          text="Tiempo límite que tiene el cliente para abonar su compra antes de que el sistema la cancele automáticamente y reintegre el stock al inventario."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.minutosReservaVentaPendiente}
                        onChange={(e) => handleInputChange('minutosReservaVentaPendiente', e.target.value)}
                        placeholder="30"
                      />
                      <p className="text-[10px] text-slate-400">Minutos antes de cancelar y liberar stock.</p>
                    </div>

                    {/* minutosExpiracionPreferenciaMP */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Expiración Mercado Pago (Minutos)
                        </label>
                        <CyberTooltip
                          title="Validez de la Preferencia y QR"
                          text="Ventana temporal durante la cual el código QR y el link de pago permanecen activos para cobrar la orden."
                        />
                      </div>
                      <CyberNumberInput
                        min="5"
                        value={formData.minutosExpiracionPreferenciaMP}
                        onChange={(e) => handleInputChange('minutosExpiracionPreferenciaMP', e.target.value)}
                        placeholder="30"
                      />
                      <p className="text-[10px] text-slate-400">Duración del QR antes de caducar la preferencia.</p>
                    </div>

                    {/* longitudCodigoSeguridad */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Longitud Código Seguridad
                        </label>
                        <CyberTooltip
                          title="Largo de Token Alfanumérico"
                          text="Cantidad de caracteres generados para los códigos de retiro y confirmación en mostrador (ej. 10 para SEC-XXXXXX)."
                        />
                      </div>
                      <CyberNumberInput
                        min="6"
                        max="32"
                        value={formData.longitudCodigoSeguridad}
                        onChange={(e) => handleInputChange('longitudCodigoSeguridad', e.target.value)}
                        placeholder="10"
                      />
                      <p className="text-[10px] text-slate-400">Caracteres del código de retiro o entrega.</p>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================ */}
            {/* CATEGORÍA 3: INSTITUCIONAL (Master Data) */}
            {/* ============================================================ */}
            {isSectionVisible('institucional') && (
              <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="pb-6 border-b border-slate-700/60">
                  <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                    Datos Institucionales & Casillas de Correo Oficiales
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Información comercial para encabezados fiscales, comprobantes PDF y canales oficiales de comunicación.
                  </p>
                </div>

                {/* Datos de la Empresa */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-300">Nombre Comercial</label>
                      <CyberTooltip title="Nombre Comercial" text="Denominación o razón social mostrada en tickets, facturas, presupuestos y cabecera de la aplicación." />
                    </div>
                    <input
                      type="text"
                      value={formData.nombreLocal}
                      onChange={(e) => handleInputChange('nombreLocal', e.target.value)}
                      placeholder="IFixPos Argentina"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-300">CUIT / CUIL Fiscal</label>
                      <CyberTooltip title="Identificación Fiscal" text="Número de CUIT/CUIL institucional impreso en comprobantes oficiales e informes impositivos." />
                    </div>
                    <input
                      type="text"
                      value={formData.cuilLocal}
                      onChange={(e) => handleInputChange('cuilLocal', e.target.value)}
                      placeholder="30-12345678-9"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-300">Teléfono Comercial</label>
                      <CyberTooltip title="Teléfono Institucional" text="Línea de contacto oficial expuesta en comprobantes y disponible para atención al cliente." />
                    </div>
                    <input
                      type="text"
                      value={formData.telefonoLocal}
                      onChange={(e) => handleInputChange('telefonoLocal', e.target.value)}
                      placeholder="+54 9 11 0000-0000"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                    />
                  </div>

                  {/* Panel de Logo e Imagen Oficial de la Empresa con Drag & Drop */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingLogo(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDraggingLogo(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingLogo(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleProcessLogoFile(file);
                    }}
                    className={`col-span-full rounded-xl p-5 space-y-4 transition-all duration-200 ${
                      isDraggingLogo
                        ? 'bg-cyan-500/10 border-2 border-dashed border-[#06B6D4] shadow-[0_0_20px_rgba(6,182,212,0.3)]'
                        : 'bg-slate-900/60 border border-slate-700/80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <label className="block text-xs font-bold text-slate-200 uppercase tracking-wider font-mono">
                            Logo Institucional de la Empresa
                          </label>
                          <CyberTooltip title="Logo Institucional" text="Identidad visual que encabeza las pantallas del sistema, comprobantes PDF descargables y correos electrónicos despachados." />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Identidad gráfica oficial utilizada en comprobantes, tickets fiscales, reportes PDF y navegación.
                        </p>
                      </div>

                      {/* Input de archivo oculto */}
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleUploadLogo}
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                      />

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingLogo}
                        className="px-4 py-2 rounded-xl bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 font-bold text-xs tracking-wide shadow-lg shadow-cyan-500/25 active:scale-95 transition-all flex items-center gap-2 shrink-0 disabled:opacity-50 cursor-pointer"
                      >
                        {isUploadingLogo ? (
                          <>
                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            <span>Subiendo imagen...</span>
                          </>
                        ) : (
                          <>
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            <span>Subir / Reemplazar Imagen</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex flex-col md:flex-row items-center gap-5">
                      {/* Vista previa del Logo */}
                      <div className="relative group shrink-0">
                        <div className="w-24 h-24 rounded-2xl bg-slate-950 border-2 border-slate-700/80 group-hover:border-cyan-500/50 p-2 flex items-center justify-center overflow-hidden transition-all shadow-inner">
                          {formData.imagenLocal && formData.imagenLocal !== 'S/N' ? (
                            <img
                              src={
                                formData.imagenLocal.startsWith('http') || formData.imagenLocal.startsWith('blob:')
                                  ? formData.imagenLocal
                                  : `${API_BASE_URL}${formData.imagenLocal.startsWith('/') ? '' : '/'}${formData.imagenLocal}`
                              }
                              alt="Logo Empresa"
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = logoEmpresa;
                              }}
                              className="max-w-full max-h-full object-contain"
                            />
                          ) : (
                            <img
                              src={logoEmpresa}
                              alt="Logo por defecto"
                              className="max-w-full max-h-full object-contain opacity-70"
                            />
                          )}
                        </div>
                        <span className="absolute -bottom-2 -right-2 px-2 py-0.5 text-[9px] font-mono bg-cyan-950 text-cyan-300 border border-cyan-700/60 rounded-full">
                          Preview
                        </span>
                      </div>

                      {/* Campo de URL / Ruta relativa */}
                      <div className="w-full space-y-1.5">
                        <label className="block text-[11px] font-semibold text-slate-300">
                          Ruta o URL del Archivo de Imagen
                        </label>
                        <input
                          type="text"
                          value={formData.imagenLocal}
                          onChange={(e) => handleInputChange('imagenLocal', e.target.value)}
                          placeholder="https://... o /media/empresa/logo.png"
                          className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-xs font-mono focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                        />
                        <p className="text-[10px] text-slate-400">
                          Puedes subir un archivo desde tu equipo (se almacenará en el servidor) o escribir una URL directa. Formatos válidos: PNG, JPG, JPEG, WEBP, SVG.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Dirección Física de la Sede con geo_app */}
                  <div className="col-span-full bg-slate-900/80 border border-slate-700/80 hover:border-cyan-500/40 rounded-xl p-5 transition-all shadow-inner">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
                              Dirección Física de la Sede
                            </h3>
                            <CyberTooltip title="Sede Central" text="Ubicación física principal registrada en el módulo geo_app para cálculo de distancias y radicación oficial." />
                          </div>
                          <p className="text-xs text-slate-400 mt-1">
                            Ubicación legal y logística de la empresa para cálculo de distancias y comprobantes oficiales.
                          </p>
                        </div>
                      </div>

                      {direccionSede ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] px-2.5 py-1 rounded-full bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 font-mono font-semibold">
                            ID: {direccionSede.id_direccion}
                          </span>
                          <span className="text-[10px] px-2.5 py-1 rounded-full bg-emerald-950/80 text-emerald-400 border border-emerald-800/60 flex items-center gap-1.5 font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            Sede Vinculada
                          </span>
                        </div>
                      ) : (
                        <span className="text-[10px] px-2.5 py-1 rounded-full bg-amber-950/60 text-amber-400 border border-amber-800/50">
                          Sin Asignar
                        </span>
                      )}
                    </div>

                    {isLoadingDireccion ? (
                      <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-400">
                        <div className="w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
                        <span>Sincronizando datos de ubicación geográfica...</span>
                      </div>
                    ) : direccionSede ? (
                      <div className="pt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">
                              {direccionSede.alias || 'Sede Central'}
                            </span>
                          </div>
                          {/* Ubicación General */}
                          <p className="text-xs font-medium text-slate-300">
                            {direccionSede.ciudad}, {direccionSede.provincia}, {direccionSede.pais}.
                          </p>
                          {/* Barrio y Calle en color Gris */}
                          <p className="text-xs text-slate-400">
                            {direccionSede.barrio ? `Barrio ${direccionSede.barrio} • ` : ''}
                            {direccionSede.calle_numero || direccionSede.nro_calle}
                            {direccionSede.piso ? ` • Piso ${direccionSede.piso}` : ''}
                            {direccionSede.nro_dpto ? ` • Dpto / Oficina ${direccionSede.nro_dpto}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setAddressModalMode('edit');
                              setIsAddressModalOpen(true);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-600/80 text-xs font-semibold transition-colors flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                            <span>Modificar Dirección</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setAddressModalMode('new');
                              setIsAddressModalOpen(true);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-semibold transition-colors flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                            </svg>
                            <span>Cambiar / Asignar Otra</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                        <p className="text-xs text-slate-400 leading-relaxed max-w-lg">
                          No hay una dirección física estructurada vinculada a la sede central. Configura una dirección completa con país, provincia, ciudad y calle para cálculos de cobertura y envíos.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setAddressModalMode('new');
                            setIsAddressModalOpen(true);
                          }}
                          className="px-5 py-2.5 rounded-xl bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 font-bold text-xs tracking-wide shadow-lg shadow-cyan-500/25 active:scale-95 transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                          </svg>
                          <span>Configurar Dirección de la Sede</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Casillas de Correo Electrónico Institucionales */}
                <div className="pt-6 border-t border-slate-700/60">
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-4 font-mono">
                    Casillas de Correo Departamentales
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Correo Oficial de la Empresa</label>
                        <CyberTooltip title="Correo Institucional" text="Casilla principal de correspondencia comercial de la empresa." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailLocal}
                        onChange={(e) => handleInputChange('emailLocal', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Soporte Técnico</label>
                        <CyberTooltip title="Casilla de Soporte" text="Dirección visible en estados de reparación para atención a clientes." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailSoporte}
                        onChange={(e) => handleInputChange('emailSoporte', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Emisor de Notificaciones</label>
                        <CyberTooltip title="Emisor de Notificaciones" text="Remitente de avisos de estado, cotizaciones automáticas y confirmaciones de pago." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailInfo}
                        onChange={(e) => handleInputChange('emailInfo', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Administración General</label>
                        <CyberTooltip title="Casilla de Administración" text="Canal de comunicación para compras, cobranzas e informes contables." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailAdministracion}
                        onChange={(e) => handleInputChange('emailAdministracion', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Recursos Humanos</label>
                        <CyberTooltip title="Casilla de RRHH" text="Casilla para comunicaciones de altas de personal y legajos laborales." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailRRHH}
                        onChange={(e) => handleInputChange('emailRRHH', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Prensa y Difusión</label>
                        <CyberTooltip title="Casilla de Prensa" text="Dirección de contacto institucional para medios y publicaciones." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailPrensa}
                        onChange={(e) => handleInputChange('emailPrensa', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Asuntos Legales</label>
                        <CyberTooltip title="Casilla de Legales" text="Casilla para recepción de comunicaciones legales y términos de servicio." />
                      </div>
                      <input
                        type="text"
                        value={formData.emailLegal}
                        onChange={(e) => handleInputChange('emailLegal', e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Subsección: Datos Bancarios Oficiales para Transferencias */}
                <div className="pt-6 border-t border-slate-700/60">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-2">
                        <span>🏦</span>
                        <span>Cuenta Bancaria Oficial del Comercio</span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Datos bancarios informados dinámicamente al cliente en el modal de pago por transferencia (CBU/CVU y Alias).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Entidad Bancaria / Billetera</label>
                        <CyberTooltip title="Banco Receptor" text="Nombre de la entidad bancaria o billetera virtual receptora de las transferencias." />
                      </div>
                      <input
                        type="text"
                        value={formData.bancoLocal}
                        onChange={(e) => handleInputChange('bancoLocal', e.target.value)}
                        placeholder="Ej. Banco de la Nación Argentina"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/40 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Titular de la Cuenta</label>
                        <CyberTooltip title="Titular de la Cuenta" text="Razón social o nombre completo del titular para verificar la transferencia." />
                      </div>
                      <input
                        type="text"
                        value={formData.titularCuentaLocal}
                        onChange={(e) => handleInputChange('titularCuentaLocal', e.target.value)}
                        placeholder="Ej. IFix Servicio Técnico S.R.L."
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/40 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">CBU / CVU (22 dígitos)</label>
                        <CyberTooltip title="Clave Bancaria Uniforme" text="Número de CBU o CVU de 22 dígitos numéricos sin espacios ni guiones." />
                      </div>
                      <input
                        type="text"
                        maxLength={22}
                        value={formData.cbuLocal}
                        onChange={(e) => handleInputChange('cbuLocal', e.target.value)}
                        placeholder="0110599540000012345678"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/40 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">Alias Bancario</label>
                        <CyberTooltip title="Alias de Transferencia" text="Identificador alfanumérico para transferencias inmediatas de clientes." />
                      </div>
                      <input
                        type="text"
                        value={formData.aliasLocal}
                        onChange={(e) => handleInputChange('aliasLocal', e.target.value.toUpperCase())}
                        placeholder="IFIX.TALLER.POS"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono uppercase text-sm focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/40 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================ */}
            {/* CATEGORÍA 4: SEGURIDAD & RESPALDOS */}
            {/* ============================================================ */}
            {isSectionVisible('seguridad') && (
              <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="pb-6 border-b border-slate-700/60">
                  <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                    Seguridad, Sesiones y Respaldos (Backups)
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Protección contra ataques por fuerza bruta, tiempos de expiración y volcados automáticos de datos.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* tiempoSesionInactiva */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Sesión Inactiva (Horas)
                      </label>
                      <CyberTooltip
                        title="Tiempo de Inactividad de Sesión"
                        text="Horas de inactividad tras las cuales el token de acceso es invalidado forzosamente para proteger la sesión del usuario."
                      />
                    </div>
                    <CyberNumberInput
                      min="1"
                      value={formData.tiempoSesionInactiva}
                      onChange={(e) => handleInputChange('tiempoSesionInactiva', e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400">Horas antes de cerrar sesión forzosamente.</p>
                  </div>

                  {/* maxIntentosLogin */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Max. Intentos Login
                      </label>
                      <CyberTooltip
                        title="Intentos de Acceso Fallidos"
                        text="Cantidad consecutiva de contraseñas erróneas toleradas antes de bloquear temporalmente la cuenta por seguridad."
                      />
                    </div>
                    <CyberNumberInput
                      min="1"
                      value={formData.maxIntentosLogin}
                      onChange={(e) => handleInputChange('maxIntentosLogin', e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400">Intentos fallidos antes de bloqueo preventivo.</p>
                  </div>

                  {/* tamanoMaxArchivoMB */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Tamaño Máx. Archivos (MB)
                      </label>
                      <CyberTooltip
                        title="Límite de Archivos"
                        text="Tope máximo en megabytes admitido para adjuntos técnicos en diagnósticos, fotos de equipos o comprobantes."
                      />
                    </div>
                    <CyberNumberInput
                      min="1"
                      value={formData.tamanoMaxArchivoMB}
                      onChange={(e) => handleInputChange('tamanoMaxArchivoMB', e.target.value)}
                    />
                    <p className="text-[10px] text-slate-400">Límite para fotos de perfil o diagnósticos.</p>
                  </div>

                  {/* emailAlertasSistema */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-200">
                        Correo Alertas Críticas
                      </label>
                      <CyberTooltip
                        title="Casilla de Alertas Críticas"
                        text="Destinatario que recibe advertencias automáticas ante incidencias graves, fallos de respaldo o intentos de intrusión."
                      />
                    </div>
                    <input
                      type="text"
                      value={formData.emailAlertasSistema}
                      onChange={(e) => handleInputChange('emailAlertasSistema', e.target.value)}
                      placeholder="alertas@ifixpos.com"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                    />
                    <p className="text-[10px] text-slate-400">Destino de incidentes internos.</p>
                  </div>
                </div>

                {/* Subsección: Ciclo de Vida de Tokens, Seguridad y Archivos */}
                <div className="pt-6 border-t border-slate-700/60">
                  <div className="mb-4">
                    <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center gap-2">
                      <span>🔑</span>
                      <span>Ciclo de Vida de Tokens, OTP y Reglas de Archivos</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Vigencia temporal de credenciales de acceso, caducidad de códigos de un solo uso y políticas de carga de adjuntos.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
                    {/* minutosVidaAccessToken */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Vida Access Token (Min)
                        </label>
                        <CyberTooltip
                          title="Vigencia JWT Access"
                          text="Minutos de duración del token JWT de acceso antes de requerir su renovación silenciosa mediante el token de refresco."
                        />
                      </div>
                      <CyberNumberInput
                        min="5"
                        value={formData.minutosVidaAccessToken}
                        onChange={(e) => handleInputChange('minutosVidaAccessToken', e.target.value)}
                        placeholder="60"
                      />
                      <p className="text-[10px] text-slate-400">Minutos antes de renovación JWT.</p>
                    </div>

                    {/* minutosVidaOtpRecuperacion */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Vida OTP Recuperación (Min)
                        </label>
                        <CyberTooltip
                          title="Caducidad OTP Recuperación"
                          text="Tiempo límite en minutos para utilizar el código numérico de 6 dígitos enviado por email para restablecer contraseña."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.minutosVidaOtpRecuperacion}
                        onChange={(e) => handleInputChange('minutosVidaOtpRecuperacion', e.target.value)}
                        placeholder="15"
                      />
                      <p className="text-[10px] text-slate-400">Minutos para validar código OTP.</p>
                    </div>

                    {/* minutosVidaOtpAdmin */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Vida OTP Admin (Min)
                        </label>
                        <CyberTooltip
                          title="Caducidad OTP Administrativo"
                          text="Minutos de gracia para autorizaciones críticas y tokens de un solo uso para tareas administrativas."
                        />
                      </div>
                      <CyberNumberInput
                        min="1"
                        value={formData.minutosVidaOtpAdmin}
                        onChange={(e) => handleInputChange('minutosVidaOtpAdmin', e.target.value)}
                        placeholder="5"
                      />
                      <p className="text-[10px] text-slate-400">Minutos para autorizaciones críticas.</p>
                    </div>

                    {/* limiteResultadosBusquedaGeo */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Límite Resultados Geo
                        </label>
                        <CyberTooltip
                          title="Límite en Búsquedas Geográficas"
                          text="Tope máximo de ciudades y localidades devueltas en autocompletados para no saturar memoria ni red."
                        />
                      </div>
                      <CyberNumberInput
                        min="10"
                        max="500"
                        value={formData.limiteResultadosBusquedaGeo}
                        onChange={(e) => handleInputChange('limiteResultadosBusquedaGeo', e.target.value)}
                        placeholder="100"
                      />
                      <p className="text-[10px] text-slate-400">Registros máx. en listas geográficas.</p>
                    </div>

                    {/* extensionesPermitidasArchivos */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-semibold text-slate-300">
                          Extensiones Permitidas
                        </label>
                        <CyberTooltip
                          title="Lista Blanca de Formatos"
                          text="Formatos de archivo admitidos separados por comas (ej. .jpg,.png,.pdf) para fotos de ingreso, comprobantes y productos."
                        />
                      </div>
                      <input
                        type="text"
                        value={formData.extensionesPermitidasArchivos}
                        onChange={(e) => handleInputChange('extensionesPermitidasArchivos', e.target.value)}
                        placeholder=".jpg,.jpeg,.png,.webp,.pdf"
                        className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono text-xs focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/50 focus:outline-none"
                      />
                      <p className="text-[10px] text-slate-400">Formatos permitidos para subidas.</p>
                    </div>
                  </div>
                </div>

                {/* Subsección Backups */}
                <div className="pt-6 border-t border-slate-700/60 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono">
                        Gestión Multigranular de Copias de Seguridad
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Volcados automatizados con rotación estricta FIFO y almacenamiento en subcarpetas independientes.
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* backupAutomatico */}
                      <div className="flex items-center gap-2.5 bg-slate-900/90 px-3.5 py-1.5 rounded-xl border border-slate-700/70">
                        <span className="text-xs font-semibold text-slate-200">Respaldo Automático:</span>
                        <CyberTooltip
                          title="Respaldo Automático"
                          text="Interruptor maestro que activa o desactiva la evaluación programada de todos los niveles de volcado."
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('backupAutomatico')}
                          className={`w-11 h-6 rounded-full transition-colors relative p-0.5 border ${
                            isBooleanActive('backupAutomatico')
                              ? 'bg-[#06B6D4] border-cyan-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-4 h-4 rounded-full bg-white transition-transform ${
                              isBooleanActive('backupAutomatico') ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* backupRetencionCopias */}
                      <div className="flex items-center gap-2 bg-slate-900/90 px-3 py-1.5 rounded-xl border border-slate-700/70">
                        <span className="text-xs font-semibold text-slate-200">Copias Max:</span>
                        <CyberTooltip
                          title="Límite FIFO por Carpeta"
                          text="Cantidad máxima de copias conservadas por categoría. Al alcanzar este límite, el archivo más antiguo se elimina antes de generar el nuevo."
                        />
                        <div className="w-16">
                          <CyberNumberInput
                            min="1"
                            max="30"
                            value={formData.backupRetencionCopias}
                            onChange={(e) => handleInputChange('backupRetencionCopias', e.target.value)}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Banner de Precedencia Jerárquica */}
                  <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-500/30 text-xs text-cyan-200 flex items-start gap-2.5">
                    <span className="text-base leading-none">🛡️</span>
                    <div>
                      <strong className="text-cyan-300 font-semibold">Regla de Precedencia y Supresión Jerárquica:</strong>
                      <p className="text-slate-300 mt-0.5 leading-relaxed">
                        Para optimizar el servidor y evitar volcados redundantes en un mismo día:
                        <span className="text-amber-300 font-medium ml-1">Mensual</span> suprime Quincenal, Semanal y Diario;
                        <span className="text-purple-300 font-medium ml-1">Quincenal</span> suprime Semanal y Diario;
                        <span className="text-cyan-300 font-medium ml-1">Semanal</span> suprime el Diario en esa fecha.
                      </p>
                    </div>
                  </div>

                  {/* Cuadrícula de 4 Niveles de Respaldo */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Tarjeta 1: DIARIO */}
                    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                          <span className="text-xs font-bold text-white uppercase font-mono">1. Respaldos Diarios</span>
                          <span className="text-[10px] text-slate-400 font-mono">/backups/diarios/</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('backupDiarioActivo')}
                          className={`w-9 h-5 rounded-full transition-colors relative p-0.5 border ${
                            isBooleanActive('backupDiarioActivo')
                              ? 'bg-emerald-500 border-emerald-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                              isBooleanActive('backupDiarioActivo') ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">Frecuencia (Horas)</label>
                          <CyberNumberInput
                            min="1"
                            max="72"
                            value={formData.backupFrecuenciaHoras}
                            onChange={(e) => handleInputChange('backupFrecuenciaHoras', e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">Hora Ejecución (HH:MM)</label>
                          <input
                            type="text"
                            value={formData.backupHoraEjecucion}
                            onChange={(e) => handleInputChange('backupHoraEjecucion', e.target.value)}
                            placeholder="03:00"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-[#8B5CF6] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Tarjeta 2: SEMANAL */}
                    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                          <span className="text-xs font-bold text-white uppercase font-mono">2. Respaldos Semanales</span>
                          <span className="text-[10px] text-slate-400 font-mono">/backups/semanales/</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('backupSemanalActivo')}
                          className={`w-9 h-5 rounded-full transition-colors relative p-0.5 border ${
                            isBooleanActive('backupSemanalActivo')
                              ? 'bg-cyan-500 border-cyan-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                              isBooleanActive('backupSemanalActivo') ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">Día de la Semana</label>
                          <select
                            value={formData.backupDiaSemana}
                            onChange={(e) => handleInputChange('backupDiaSemana', e.target.value)}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-[#06B6D4] focus:outline-none"
                          >
                            <option value="LUNES">Lunes</option>
                            <option value="MARTES">Martes</option>
                            <option value="MIERCOLES">Miércoles</option>
                            <option value="JUEVES">Jueves</option>
                            <option value="VIERNES">Viernes</option>
                            <option value="SABADO">Sábado</option>
                            <option value="DOMINGO">Domingo</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">Hora Ejecución (HH:MM)</label>
                          <input
                            type="text"
                            value={formData.backupHoraSemanal}
                            onChange={(e) => handleInputChange('backupHoraSemanal', e.target.value)}
                            placeholder="02:00"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-[#06B6D4] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Tarjeta 3: QUINCENAL */}
                    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-purple-400"></span>
                          <span className="text-xs font-bold text-white uppercase font-mono">3. Respaldos Quincenales</span>
                          <span className="text-[10px] text-slate-400 font-mono">/backups/quincenales/</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('backupQuincenalActivo')}
                          className={`w-9 h-5 rounded-full transition-colors relative p-0.5 border ${
                            isBooleanActive('backupQuincenalActivo')
                              ? 'bg-purple-500 border-purple-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                              isBooleanActive('backupQuincenalActivo') ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs items-center">
                        <div className="text-[11px] text-slate-400">
                          Se ejecuta automáticamente los <strong className="text-purple-300">días 1 y 15</strong> de cada mes.
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">Hora Ejecución (HH:MM)</label>
                          <input
                            type="text"
                            value={formData.backupHoraQuincenal}
                            onChange={(e) => handleInputChange('backupHoraQuincenal', e.target.value)}
                            placeholder="04:00"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-[#8B5CF6] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Tarjeta 4: MENSUAL */}
                    <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                          <span className="text-xs font-bold text-white uppercase font-mono">4. Respaldos Mensuales</span>
                          <span className="text-[10px] text-slate-400 font-mono">/backups/mensuales/</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleBoolean('backupMensualActivo')}
                          className={`w-9 h-5 rounded-full transition-colors relative p-0.5 border ${
                            isBooleanActive('backupMensualActivo')
                              ? 'bg-amber-500 border-amber-400'
                              : 'bg-slate-800 border-slate-700'
                          }`}
                        >
                          <div
                            className={`w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                              isBooleanActive('backupMensualActivo') ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-xs items-center">
                        <div className="text-[11px] text-slate-400">
                          Se ejecuta el <strong className="text-amber-300">día 1</strong> de cada mes (ciclo de 30 días).
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-slate-300">Hora Ejecución (HH:MM)</label>
                          <input
                            type="text"
                            value={formData.backupHoraMensual}
                            onChange={(e) => handleInputChange('backupHoraMensual', e.target.value)}
                            placeholder="05:00"
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-mono text-xs focus:border-amber-400 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================ */}
            {/* CATEGORÍA 5: AUDITORÍA (Logs Master Switch) */}
            {/* ============================================================ */}
            {isSectionVisible('auditoria') && (
              <div className="bg-[#1E293B] border border-slate-700/80 rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
                <div className="pb-6 border-b border-slate-700/60">
                  <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                    Interruptores de Auditoría y Registro de Eventos
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Activa o desactiva la captura selectiva de eventos para optimizar rendimiento y resguardar la trazabilidad.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* log_seguridad_accesos */}
                  <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 flex items-center justify-between">
                    <div className="pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white block">Log de Accesos y Seguridad</span>
                        <CyberTooltip
                          title="Auditoría de Accesos"
                          text="Registra inicios de sesión, intentos denegados, bloqueos de seguridad y cambios de credenciales."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Registra inicios de sesión fallidos, bloqueos y recuperaciones de contraseña.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('log_seguridad_accesos')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                        isBooleanActive('log_seguridad_accesos')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('log_seguridad_accesos') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* log_caja_anulaciones */}
                  <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 flex items-center justify-between">
                    <div className="pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white block">Log de Anulaciones de Caja</span>
                        <CyberTooltip
                          title="Auditoría de Cobros y Caja"
                          text="Registra de manera auditada anulaciones de comprobantes, reversiones y devoluciones financieras."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Registra anulaciones de cobros o eliminación de comprobantes físicos contra fraudes.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('log_caja_anulaciones')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                        isBooleanActive('log_caja_anulaciones')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('log_caja_anulaciones') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* log_stock_ajustes_manuales */}
                  <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 flex items-center justify-between">
                    <div className="pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white block">Log de Ajustes de Stock</span>
                        <CyberTooltip
                          title="Auditoría de Inventario"
                          text="Registra variaciones manuales de existencias en almacén por mermas, pérdidas o ingresos excepcionales."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Registra alteraciones manuales de inventario que no proceden de ventas (mermas, roturas).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('log_stock_ajustes_manuales')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                        isBooleanActive('log_stock_ajustes_manuales')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('log_stock_ajustes_manuales') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* log_roles_permisos */}
                  <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 flex items-center justify-between">
                    <div className="pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white block">Log de Roles y Privilegios</span>
                        <CyberTooltip
                          title="Auditoría de Roles y Permisos"
                          text="Registra cada vez que un administrador modifica los permisos o roles de cualquier usuario del sistema."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Registra cuando un Administrador altera privilegios de sistema a otro usuario.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('log_roles_permisos')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                        isBooleanActive('log_roles_permisos')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('log_roles_permisos') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* log_operaciones_lectura */}
                  <div className="bg-slate-900/80 p-5 rounded-xl border border-slate-800 flex items-center justify-between md:col-span-2">
                    <div className="pr-4">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-white block">Log de Operaciones de Lectura Pasiva</span>
                        <CyberTooltip
                          title="Auditoría de Lectura Pasiva"
                          text="Registra consultas de visualización de datos sensibles. Recomendado mantener desactivado para no degradar el rendimiento."
                        />
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Determina si el sistema registra visualizaciones masivas (Desactivado por defecto para alto rendimiento).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleBoolean('log_operaciones_lectura')}
                      className={`w-12 h-6 rounded-full transition-colors relative p-0.5 border shrink-0 ${
                        isBooleanActive('log_operaciones_lectura')
                          ? 'bg-[#06B6D4] border-cyan-400'
                          : 'bg-slate-800 border-slate-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          isBooleanActive('log_operaciones_lectura') ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

              </div>
            )}

            {/* ============================================================ */}
            {/* BARRA INFERIOR PERSISTENTE DE GUARDAR */}
            {/* ============================================================ */}
            <div className="sticky bottom-6 z-30 bg-[#1E293B]/95 backdrop-blur-md border border-slate-700/80 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
              
              <div className="flex items-center gap-3">
                <div
                  className={`w-3.5 h-3.5 rounded-full ${
                    (isAlgoritmoBalanceado && isAlgoritmoTecnicosBalanceado) ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                  }`}
                />
                <span className="text-xs font-mono text-slate-300">
                  Estado: {(isAlgoritmoBalanceado && isAlgoritmoTecnicosBalanceado) ? (
                    <span className="text-cyan-400 font-semibold">Listo para guardar cambios (Algoritmos 100%)</span>
                  ) : (
                    <span className="text-amber-400 font-semibold flex flex-wrap items-center gap-2">
                      {!isAlgoritmoBalanceado && (
                        <span className="flex items-center gap-1.5">
                          <span>Compras: {sumaAlgoritmo}%</span>
                          <button
                            type="button"
                            onClick={handleAutoBalancearAlgoritmo}
                            className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 border border-cyan-500/40 text-[10px] font-bold"
                          >
                            Balancear Compras
                          </button>
                        </span>
                      )}
                      {!isAlgoritmoTecnicosBalanceado && (
                        <span className="flex items-center gap-1.5">
                          <span>Técnicos: {sumaAlgoritmoTecnicos}%</span>
                          <button
                            type="button"
                            onClick={handleAutoBalancearTecnicos}
                            className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 hover:bg-purple-500/30 border border-purple-500/40 text-[10px] font-bold"
                          >
                            Balancear Técnicos
                          </button>
                        </span>
                      )}
                    </span>
                  )}
                  {tieneCamposCriticosVacios && (
                    <span className="text-rose-400 ml-2 font-semibold">• Hay campos obligatorios sin completar</span>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (window.history.state && window.history.state.idx > 0) {
                      navigate(-1);
                    } else {
                      navigate('/admin/dashboard');
                    }
                  }}
                  disabled={isSaving}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800 text-xs font-semibold transition-colors"
                >
                  Volver
                </button>

                <button
                  type="submit"
                  disabled={isGuardarDeshabilitado}
                  className={`w-full sm:w-auto px-7 py-2.5 rounded-xl text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 ${
                    isGuardarDeshabilitado
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                      : 'bg-[#06B6D4] hover:bg-cyan-400 text-slate-950 shadow-[0_0_20px_rgba(6,182,212,0.4)] active:scale-[0.98]'
                  }`}
                >
                  {isSaving ? (
                    <>
                      <div className="w-4 h-4 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
                      <span>Guardando cambios...</span>
                    </>
                  ) : (
                    <>
                      <span>Guardar Configuraciones</span>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    </>
                  )}
                </button>
              </div>

            </div>

          </form>
        )}

      </main>

      </div>

      {/* Modal de Gestión de Dirección Física de la Sede (geo_app) */}
      <AddressManagementModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        onAddressSaved={handleAddressSaved}
        initialAddress={addressModalMode === 'edit' ? direccionSede : null}
        title={direccionSede && addressModalMode === 'edit' ? 'Modificar Dirección de la Sede' : 'Asignar Dirección de la Sede'}
        token={token}
        permitirTodosPaises={true}
        modoSede={true}
      />

    </div>
  );
}
