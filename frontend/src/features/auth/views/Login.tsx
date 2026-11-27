import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, CloudSun, Eye, EyeOff } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { FormField } from '../../../components/ui/FormField';
import { ApiError } from '../../../lib/api';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { useAuth } from '../authContext';

interface LoginLocationState {
  from?: { pathname?: string };
  registered?: boolean;
}

function getLoginErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Usuario o contraseña inválidos.';
    if (error.status >= 500) return 'El servidor tuvo un problema. Intentá nuevamente más tarde.';
    return error.message;
  }

  return 'No pudimos conectarnos con el servidor. Revisá tu conexión e intentá nuevamente.';
}

export function Login() {
  useDocumentTitle('Iniciar sesión');
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      await login({ username: username.trim(), password });
      navigate(locationState?.from?.pathname ?? '/', { replace: true });
    } catch (requestError) {
      setError(getLoginErrorMessage(requestError));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mx-auto max-w-md py-6 sm:py-12">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
          <CloudSun className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Bienvenido de nuevo
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Iniciar sesión</h1>
        <p className="mt-2 text-sm text-slate-600">
          Ingresá para organizar actividades y sumarte a nuevos planes.
        </p>
      </div>

      <Card>
        <CardBody>
          {locationState?.registered && (
            <div
              className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900 flex items-center gap-2.5"
              role="status"
            >
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>Tu cuenta fue creada. Ya podés iniciar sesión.</span>
            </div>
          )}

          {error && (
            <div
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 flex items-start gap-2.5"
              role="alert"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            <FormField id="login-username" label="Usuario" required>
              {(inputProps) => (
                <input
                  {...inputProps}
                  autoCapitalize="none"
                  autoComplete="username"
                  autoCorrect="off"
                  className="input-field"
                  enterKeyHint="next"
                  minLength={3}
                  name="username"
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Tu nombre de usuario"
                  required
                  spellCheck={false}
                  value={username}
                />
              )}
            </FormField>

            <FormField id="login-password" label="Contraseña" required>
              {(inputProps) => (
                <div className="relative">
                  <input
                    {...inputProps}
                    autoComplete="current-password"
                    className="input-field pr-11"
                    enterKeyHint="done"
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Tu contraseña"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute inset-y-0 right-1 my-auto h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              )}
            </FormField>

            <Button
              className="w-full"
              loading={isSubmitting}
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? 'Ingresando…' : 'Ingresar'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            ¿Todavía no tenés cuenta?{' '}
            <Link className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline" to="/register">
              Registrate
            </Link>
          </p>
        </CardBody>
      </Card>
    </section>
  );
}
