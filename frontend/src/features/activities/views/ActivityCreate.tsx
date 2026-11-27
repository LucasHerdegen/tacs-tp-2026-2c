import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ClipboardCheck,
  Lightbulb,
  LocateFixed,
  MapPin,
  Search,
  Users,
  X,
} from 'lucide-react';
import { Card, CardBody } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog';
import { FormField } from '../../../components/ui/FormField';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { ensureLeafletIcons } from '../../../lib/leafletSetup';
import type { ActividadPost, TipoActividad } from '../types';
import { ApiError } from '../../../lib/api';
import { useAuth } from '../../auth/authContext';
import { activitiesApi } from '../activitiesApi';
import { TIPO_ACTIVIDAD_LABEL } from '../activityLabels';
import { formatFechaHora } from '../../../utils/dateTime';

ensureLeafletIcons();

const LocationMarker: React.FC<{
  position: { lat: number; lng: number } | null;
  setPosition: (lat: number, lng: number) => void;
}> = ({ position, setPosition }) => {
  useMapEvents({
    click(e) {
      setPosition(e.latlng.lat, e.latlng.lng);
    },
  });

  if (!position) {
    return null;
  }

  return <Marker position={[position.lat, position.lng]} />;
};

const MapController: React.FC<{ center: [number, number]; zoom?: number }> = ({ center, zoom = 15 }) => {
  const map = useMap();
  const prevCenterRef = useRef<[number, number] | null>(null);

  useEffect(() => {
    const [lat, lng] = center;
    if (!prevCenterRef.current) {
      prevCenterRef.current = [lat, lng];
      return;
    }

    const [prevLat, prevLng] = prevCenterRef.current;
    if (prevLat !== lat || prevLng !== lng) {
      prevCenterRef.current = [lat, lng];
      map.flyTo([lat, lng], zoom, { duration: 1.2 });
    }
  }, [center, zoom, map]);

  return null;
};

interface FormState {
  titulo: string;
  descripcion: string;
  tipoActividad: TipoActividad;
  ubicacion: {
    ciudad: string;
    latitud: number | null;
    longitud: number | null;
  };
  fecha: string;
  duracionEstimada: number | '';
  cantidadMinima: number | '';
  cantidadMaxima: number | '';
}

interface AddressSuggestion {
  lat: string;
  lon: string;
  display_name: string;
}

const FIELD_ID_MAP: Record<string, string> = {
  titulo: 'create-titulo',
  tipoActividad: 'create-tipo',
  fecha: 'create-fecha',
  ciudad: 'create-ciudad',
  duracionEstimada: 'create-duracion',
  cantidadMinima: 'create-minima',
  cantidadMaxima: 'create-maxima',
};

export const CreateActivity: React.FC = () => {
  useDocumentTitle('Crear Nueva Actividad');
  const navigate = useNavigate();

  const [formData, setFormData] = useState<FormState>({
    titulo: '',
    descripcion: '',
    tipoActividad: 'AIRE_LIBRE',
    ubicacion: {
      ciudad: '',
      latitud: null,
      longitud: null,
    },
    fecha: '',
    duracionEstimada: 2,
    cantidadMinima: 2,
    cantidadMaxima: 10,
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<AddressSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locatingError, setLocatingError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);

  const minDateTime = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }, []);

  const clearFieldError = (name: string) => {
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]:
        name === 'duracionEstimada' ||
        name === 'cantidadMinima' ||
        name === 'cantidadMaxima'
          ? value === ''
            ? ''
            : Number(value)
          : value,
    }));

    clearFieldError(name);
    if (error) setError(null);
  };

  const handleUbicacionChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      ubicacion: {
        ...prev.ubicacion,
        [name]: name === 'ciudad' ? value : value === '' ? null : Number(value),
      },
    }));

    if (name === 'ciudad') {
      clearFieldError('ciudad');
    }
    if (error) setError(null);
  };

  const handleMapClick = async (lat: number, lng: number) => {
    const formattedLat = Number(lat.toFixed(6));
    const formattedLng = Number(lng.toFixed(6));

    setFormData((prev) => ({
      ...prev,
      ubicacion: {
        ...prev.ubicacion,
        latitud: formattedLat,
        longitud: formattedLng,
      },
    }));

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${formattedLat}&lon=${formattedLng}`,
      );
      const data = await response.json();
      if (data && data.display_name) {
        const parts = data.display_name
          .split(',')
          .map((p: string) => p.replace(/\s+/g, ' ').trim());
        const suggested = parts.slice(0, 2).join(', ').replace(/\s+/g, ' ').trim();
        if (suggested) {
          setFormData((prev) => ({
            ...prev,
            ubicacion: {
              ...prev.ubicacion,
              ciudad: suggested,
            },
          }));
          clearFieldError('ciudad');
        }
      }
    } catch (err) {
      console.warn('Reverse geocoding error:', err);
    }
  };

  const selectAddress = (item: AddressSuggestion) => {
    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);
    const cleanName = item.display_name
      .split(',')
      .slice(0, 2)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .join(', ')
      .trim();
    const formattedLat = Number(lat.toFixed(6));
    const formattedLng = Number(lon.toFixed(6));

    setFormData((prev) => ({
      ...prev,
      ubicacion: {
        ...prev.ubicacion,
        latitud: formattedLat,
        longitud: formattedLng,
        ciudad: cleanName || searchQuery.trim(),
      },
    }));
    clearFieldError('ciudad');
    setSearchResults([]);
  };

  const handleSearchAddress = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setSearchResults([]);
    setLocatingError(null);

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=4&q=${encodeURIComponent(searchQuery)}`,
      );
      const data = await response.json();

      if (Array.isArray(data) && data.length > 0) {
        if (data.length === 1) {
          selectAddress(data[0]);
        } else {
          setSearchResults(data);
        }
      } else {
        setLocatingError('No se encontraron resultados para esa dirección.');
      }
    } catch (err) {
      console.error('Error al buscar dirección:', err);
      setLocatingError('No pudimos buscar la dirección en este momento.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocatingError('Tu navegador no soporta geolocalización.');
      return;
    }

    setIsLocating(true);
    setLocatingError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        void handleMapClick(lat, lng);
        setIsLocating(false);
      },
      (err) => {
        console.warn('Geolocation error:', err);
        setLocatingError('No se pudo acceder a tu ubicación (permiso denegado o no disponible).');
        setIsLocating(false);
      },
      { timeout: 8000 },
    );
  };

  const handleClearMarker = () => {
    setFormData((prev) => ({
      ...prev,
      ubicacion: {
        ...prev.ubicacion,
        latitud: null,
        longitud: null,
      },
    }));
    setSearchQuery('');
    setSearchResults([]);
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.titulo.trim()) {
      errors.titulo = 'El título es obligatorio.';
    }

    if (!formData.tipoActividad) {
      errors.tipoActividad = 'El tipo de actividad es obligatorio.';
    }

    if (!formData.fecha) {
      errors.fecha = 'La fecha y hora son obligatorias.';
    } else {
      const fechaSeleccionada = new Date(formData.fecha);
      const ahora = new Date();
      if (isNaN(fechaSeleccionada.getTime())) {
        errors.fecha = 'La fecha ingresada no es válida.';
      } else if (fechaSeleccionada <= ahora) {
        errors.fecha = 'La fecha y hora deben ser posteriores al momento actual.';
      }
    }

    if (!formData.ubicacion.ciudad.trim()) {
      errors.ciudad = 'El lugar es obligatorio.';
    }

    if (formData.duracionEstimada === '' || Number(formData.duracionEstimada) < 1) {
      errors.duracionEstimada = 'La duración estimada debe ser de al menos 1 hora.';
    }

    if (formData.cantidadMinima === '' || Number(formData.cantidadMinima) < 2) {
      errors.cantidadMinima = 'La capacidad mínima debe ser de al menos 2 personas.';
    }

    if (formData.cantidadMaxima === '' || Number(formData.cantidadMaxima) < 2) {
      errors.cantidadMaxima = 'La capacidad máxima debe ser de al menos 2 personas.';
    } else if (
      formData.cantidadMinima !== '' &&
      Number(formData.cantidadMinima) > Number(formData.cantidadMaxima)
    ) {
      errors.cantidadMaxima = 'La capacidad máxima no puede ser menor a la capacidad mínima.';
    }

    setFieldErrors(errors);

    const firstKey = Object.keys(errors)[0];
    if (firstKey) {
      const targetId = FIELD_ID_MAP[firstKey];
      if (targetId) {
        window.requestAnimationFrame(() => {
          document.getElementById(targetId)?.focus();
        });
      }
      return false;
    }

    return true;
  };

  const { token } = useAuth();

  const handlePreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) {
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmCreate = async () => {
    if (!token) {
      setError('No estás autenticado.');
      setShowConfirmModal(false);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    const payload: ActividadPost = {
      titulo: formData.titulo.trim(),
      descripcion: formData.descripcion.trim(),
      tipoActividad: formData.tipoActividad,
      ubicacion: {
        ciudad: formData.ubicacion.ciudad.trim(),
        latitud: formData.ubicacion.latitud,
        longitud: formData.ubicacion.longitud,
      },
      fecha: formData.fecha,
      duracionEstimada: Number(formData.duracionEstimada),
      cantidadMinima: Number(formData.cantidadMinima),
      cantidadMaxima: Number(formData.cantidadMaxima),
    };

    try {
      const nuevaActividad = await activitiesApi.crear(payload, token);
      setShowConfirmModal(false);
      navigate('/my-activities', {
        state: {
          successMessage: '¡La actividad se ha creado exitosamente!',
          newActivityId: nuevaActividad?.id,
        },
      });
    } catch (err) {
      setShowConfirmModal(false);
      if (err instanceof ApiError) {
        if (err.fieldErrors) {
          setFieldErrors((prev) => ({ ...prev, ...err.fieldErrors }));
        }
        setError(err.message);
      } else {
        setError('Ocurrió un error inesperado al intentar crear la actividad.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const lat = formData.ubicacion.latitud ?? -34.6037;
  const lng = formData.ubicacion.longitud ?? -58.3816;
  const mapCenter = useMemo<[number, number]>(() => [lat, lng], [lat, lng]);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Link
          to="/activities"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-800 mb-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a actividades</span>
        </Link>
        <h1 className="text-3xl font-extrabold text-slate-900">Crear Nueva Actividad</h1>
        <p className="mt-2 inline-flex items-start gap-2 rounded-xl bg-indigo-50/80 border border-indigo-200/80 px-3.5 py-2.5 text-xs sm:text-sm text-indigo-900">
          <Lightbulb className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            La actividad se creará sin monitoreo de clima activado. Podrás configurarlo inmediatamente después.
          </span>
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-sm font-medium flex items-start gap-2.5"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handlePreSubmit} noValidate>
        <Card>
          <CardBody className="space-y-8">
            {/* Sección 1: Información básica */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <Calendar className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">Información básica</h2>
              </div>

              <FormField id="create-titulo" label="Título" required error={fieldErrors.titulo}>
                {(inputProps) => (
                  <input
                    {...inputProps}
                    type="text"
                    name="titulo"
                    value={formData.titulo}
                    onChange={handleChange}
                    placeholder="Ej: Partido de Fútbol 5 / Asado de fin de año"
                    className={`input-field ${fieldErrors.titulo ? 'input-field-error' : ''}`}
                    required
                  />
                )}
              </FormField>

              <FormField id="create-descripcion" label="Descripción">
                {(inputProps) => (
                  <textarea
                    {...inputProps}
                    name="descripcion"
                    rows={3}
                    value={formData.descripcion}
                    onChange={handleChange}
                    placeholder="Detalles sobre la juntada, qué llevar, punto de encuentro, etc."
                    className="input-field"
                  />
                )}
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField
                  id="create-tipo"
                  label="Tipo de Actividad"
                  required
                  error={fieldErrors.tipoActividad}
                >
                  {(inputProps) => (
                    <select
                      {...inputProps}
                      name="tipoActividad"
                      value={formData.tipoActividad}
                      onChange={handleChange}
                      className={`input-field ${fieldErrors.tipoActividad ? 'input-field-error' : ''}`}
                      required
                    >
                      <option value="AIRE_LIBRE">Aire Libre</option>
                      <option value="TECHADA">Techada</option>
                      <option value="MIXTA">Mixta</option>
                    </select>
                  )}
                </FormField>

                <div className="sm:col-span-2">
                  <FormField
                    id="create-fecha"
                    label="Fecha y Hora"
                    required
                    error={fieldErrors.fecha}
                  >
                    {(inputProps) => (
                      <input
                        {...inputProps}
                        type="datetime-local"
                        name="fecha"
                        min={minDateTime}
                        value={formData.fecha}
                        onChange={handleChange}
                        className={`input-field ${fieldErrors.fecha ? 'input-field-error' : ''}`}
                        required
                      />
                    )}
                  </FormField>
                </div>
              </div>
            </section>

            {/* Sección 2: Ubicación y Mapa */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <MapPin className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">Ubicación</h2>
              </div>

              <FormField id="create-ciudad" label="Lugar" required error={fieldErrors.ciudad}>
                {(inputProps) => (
                  <input
                    {...inputProps}
                    type="text"
                    name="ciudad"
                    value={formData.ubicacion.ciudad}
                    onChange={handleUbicacionChange}
                    placeholder="Ej: Ramos Mejía / Parque Sarmiento"
                    className={`input-field ${fieldErrors.ciudad ? 'input-field-error' : ''}`}
                    required
                  />
                )}
              </FormField>

              <div className="space-y-2.5">
                <div className="flex justify-between items-center gap-2">
                  <label htmlFor="create-map-search" className="label-text mb-0">
                    Ubicación en el mapa (opcional)
                  </label>
                  {formData.ubicacion.latitud !== null && formData.ubicacion.longitud !== null && (
                    <button
                      type="button"
                      onClick={handleClearMarker}
                      className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-800 font-semibold cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Quitar marcador</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="flex-grow flex gap-2">
                    <input
                      id="create-map-search"
                      type="text"
                      placeholder="Ej: Av. Corrientes 1234, CABA"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleSearchAddress();
                        }
                      }}
                      className="input-field"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void handleSearchAddress()}
                      loading={isSearching}
                      disabled={isSearching}
                      className="shrink-0"
                    >
                      {!isSearching && <Search className="h-4 w-4" aria-hidden="true" />}
                      <span>{isSearching ? 'Buscando…' : 'Buscar'}</span>
                    </Button>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleUseCurrentLocation}
                    loading={isLocating}
                    disabled={isLocating}
                    className="shrink-0"
                    title="Usar ubicación GPS actual"
                  >
                    {!isLocating && <LocateFixed className="h-4 w-4 text-indigo-600" aria-hidden="true" />}
                    <span>{isLocating ? 'Ubicando…' : 'Mi ubicación'}</span>
                  </Button>
                </div>

                {locatingError && (
                  <p className="text-xs text-amber-700 font-medium flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{locatingError}</span>
                  </p>
                )}

                {searchResults.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 space-y-1 text-sm">
                    <p className="px-3 py-1 text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Seleccioná la ubicación correcta:
                    </p>
                    {searchResults.map((result, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selectAddress(result)}
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-indigo-50 hover:text-indigo-900 transition flex items-start gap-2 cursor-pointer"
                      >
                        <MapPin className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" aria-hidden="true" />
                        <span className="line-clamp-2 text-xs text-slate-800">{result.display_name}</span>
                      </button>
                    ))}
                  </div>
                )}

                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />
                  <span>
                    Buscá una dirección, usá tu ubicación o hacé click en el mapa. El nombre del lugar se sugerirá automáticamente.
                  </span>
                </p>

                <div className="h-64 w-full rounded-xl overflow-hidden border border-slate-300 relative z-0 isolate">
                  <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
                    />
                    <MapController center={mapCenter} zoom={15} />
                    <LocationMarker
                      position={
                        formData.ubicacion.latitud !== null &&
                        formData.ubicacion.longitud !== null
                          ? {
                              lat: formData.ubicacion.latitud,
                              lng: formData.ubicacion.longitud,
                            }
                          : null
                      }
                      setPosition={(nextLat, nextLng) => void handleMapClick(nextLat, nextLng)}
                    />
                  </MapContainer>
                </div>
              </div>
            </section>

            {/* Sección 3: Duración y Participantes */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900">Duración y Cupos</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <FormField
                  id="create-duracion"
                  label="Duración estimada (hs)"
                  required
                  error={fieldErrors.duracionEstimada}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="duracionEstimada"
                      min="1"
                      value={formData.duracionEstimada}
                      onChange={handleChange}
                      className={`input-field ${fieldErrors.duracionEstimada ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>

                <FormField
                  id="create-minima"
                  label="Capacidad Mínima"
                  required
                  error={fieldErrors.cantidadMinima}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="cantidadMinima"
                      min="2"
                      value={formData.cantidadMinima}
                      onChange={handleChange}
                      className={`input-field ${fieldErrors.cantidadMinima ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>

                <FormField
                  id="create-maxima"
                  label="Capacidad Máxima"
                  required
                  error={fieldErrors.cantidadMaxima}
                >
                  {(inputProps) => (
                    <input
                      {...inputProps}
                      type="number"
                      name="cantidadMaxima"
                      min="2"
                      value={formData.cantidadMaxima}
                      onChange={handleChange}
                      className={`input-field ${fieldErrors.cantidadMaxima ? 'input-field-error' : ''}`}
                      required
                    />
                  )}
                </FormField>
              </div>
            </section>

            {/* Botones de Acción */}
            <div className="pt-4 flex flex-wrap justify-end gap-3 border-t border-slate-100">
              <Button
                variant="secondary"
                type="button"
                disabled={isSubmitting}
                onClick={() => navigate('/activities')}
              >
                Cancelar
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmitting}>
                Crear Actividad
              </Button>
            </div>
          </CardBody>
        </Card>
      </form>

      {/* Diálogo Nativo de Confirmación */}
      <ConfirmDialog
        open={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={handleConfirmCreate}
        title="Confirmar Nueva Actividad"
        subtitle="Revisá los datos antes de publicar"
        confirmLabel="Confirmar y Crear"
        cancelLabel="Cancelar"
        busy={isSubmitting}
        busyLabel="Creando…"
        icon={
          <span className="h-10 w-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center">
            <ClipboardCheck className="h-5 w-5" />
          </span>
        }
      >
        <p className="font-medium text-slate-700">
          ¿Confirmás la creación de esta actividad con los siguientes datos?
        </p>

        <dl className="bg-slate-50 rounded-xl p-4 space-y-2.5 border border-slate-200 text-xs sm:text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Título</dt>
            <dd className="font-semibold text-slate-900 text-right">{formData.titulo}</dd>
          </div>
          {formData.descripcion && (
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500 font-medium">Descripción</dt>
              <dd className="text-slate-800 text-right line-clamp-2">{formData.descripcion}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Tipo</dt>
            <dd className="font-medium text-slate-900">{TIPO_ACTIVIDAD_LABEL[formData.tipoActividad]}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Fecha y hora</dt>
            <dd className="font-medium text-slate-900 tabular-nums">
              {formData.fecha ? `${formatFechaHora(formData.fecha)} hs` : '-'}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Lugar</dt>
            <dd className="font-semibold text-slate-900 text-right">{formData.ubicacion.ciudad}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Duración</dt>
            <dd className="font-medium text-slate-900 tabular-nums">{formData.duracionEstimada} hs</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Capacidad</dt>
            <dd className="font-medium text-slate-900 tabular-nums">
              Mín. {formData.cantidadMinima} / Máx. {formData.cantidadMaxima} personas
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500 font-medium">Coordenadas</dt>
            <dd className="font-medium text-slate-600 tabular-nums">
              {formData.ubicacion.latitud !== null && formData.ubicacion.longitud !== null
                ? `${formData.ubicacion.latitud}, ${formData.ubicacion.longitud}`
                : 'No especificada en mapa'}
            </dd>
          </div>
        </dl>
      </ConfirmDialog>
    </div>
  );
};
