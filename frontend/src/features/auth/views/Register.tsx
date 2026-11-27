import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CloudSun, Eye, EyeOff } from 'lucide-react';
import { Button } from '../../../components/ui/Button';
import { Card, CardBody } from '../../../components/ui/Card';
import { FormField } from '../../../components/ui/FormField';
import { ApiError } from '../../../lib/api';
import { useDocumentTitle } from '../../../hooks/useDocumentTitle';
import { authApi } from '../authApi';

export function Register() {
  useDocumentTitle('Crear cuenta');
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    const trimmedUser = username.trim();

    if (trimmedUser.length < 3 || trimmedUser.length > 50) {
      nextErrors.username = 'El usuario debe tener entre 3 y 50 caracteres.';
    }
    if (password.length < 8 || password.length > 72) {
      nextErrors.password = 'La contraseña debe tener entre 8 y 72 caracteres.';
    }
    if (password !== passwordConfirmation) {
      nextErrors.passwordConfirmation = 'Las contraseñas no coinciden.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError('Revisá los datos ingresados antes de continuar.');
      const fieldIdByKey: Record<string, string> = {
        username: 'register-username',
        password: 'register-password',
        passwordConfirmation: 'register-password-confirmation',
      };
      const firstInvalidKey = Object.keys(nextErrors)[0];
      if (firstInvalidKey && fieldIdByKey[firstInvalidKey]) {
        document.getElementById(fieldIdByKey[firstInvalidKey])?.focus();
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await authApi.register({ username: trimmedUser, password });
      navigate('/login', { replace: true, state: { registered: true } });
    } catch (requestError) {
      if (requestError instanceof ApiError) {
        if (requestError.fieldErrors) {
          setFieldErrors(requestError.fieldErrors);
        }
        setError(requestError.message);
      } else {
        setError('No pudimos crear la cuenta. Intentá nuevamente.');
      }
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
          Sumate a la comunidad
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">Crear cuenta</h1>
        <p className="mt-2 text-sm text-slate-600">
          Elegí tus datos de acceso para empezar a participar.
        </p>
      </div>

      <Card>
        <CardBody>
          {error && (
            <div
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800 flex items-start gap-2.5"
              role="alert"
              aria-live="assertive"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit} noValidate>
            <FormField
              id="register-username"
              label="Usuario"
              required
              hint="Entre 3 y 50 caracteres."
              error={fieldErrors.username}
            >
              {(inputProps) => (
                <input
                  {...inputProps}
                  autoCapitalize="none"
                  autoComplete="username"
                  autoCorrect="off"
                  className={`input-field ${fieldErrors.username ? 'input-field-error' : ''}`}
                  enterKeyHint="next"
                  maxLength={50}
                  minLength={3}
                  name="username"
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (fieldErrors.username) {
                      setFieldErrors((prev) => ({ ...prev, username: '' }));
                    }
                  }}
                  placeholder="Tu nombre de usuario"
                  required
                  spellCheck={false}
                  value={username}
                />
              )}
            </FormField>

            <FormField
              id="register-password"
              label="Contraseña"
              required
              hint="Entre 8 y 72 caracteres."
              error={fieldErrors.password}
            >
              {(inputProps) => (
                <div className="relative">
                  <input
                    {...inputProps}
                    autoComplete="new-password"
                    className={`input-field pr-11 ${fieldErrors.password ? 'input-field-error' : ''}`}
                    enterKeyHint="next"
                    maxLength={72}
                    minLength={8}
                    name="password"
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((prev) => ({ ...prev, password: '' }));
                      }
                    }}
                    placeholder="Elegí una contraseña segura"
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

            <FormField
              id="register-password-confirmation"
              label="Repetir contraseña"
              required
              error={fieldErrors.passwordConfirmation}
            >
              {(inputProps) => (
                <div className="relative">
                  <input
                    {...inputProps}
                    autoComplete="new-password"
                    className={`input-field pr-11 ${fieldErrors.passwordConfirmation ? 'input-field-error' : ''}`}
                    enterKeyHint="done"
                    maxLength={72}
                    minLength={8}
                    name="passwordConfirmation"
                    onChange={(event) => {
                      setPasswordConfirmation(event.target.value);
                      if (fieldErrors.passwordConfirmation) {
                        setFieldErrors((prev) => ({ ...prev, passwordConfirmation: '' }));
                      }
                    }}
                    placeholder="Volvé a escribir tu contraseña"
                    required
                    type={showConfirmation ? 'text' : 'password'}
                    value={passwordConfirmation}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmation((prev) => !prev)}
                    aria-pressed={showConfirmation}
                    aria-label={showConfirmation ? 'Ocultar confirmación' : 'Mostrar confirmación'}
                    className="absolute inset-y-0 right-1 my-auto h-9 w-9 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    {showConfirmation ? (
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
              {isSubmitting ? 'Creando cuenta…' : 'Crear cuenta'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            ¿Ya tenés cuenta?{' '}
            <Link className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline" to="/login">
              Iniciá sesión
            </Link>
          </p>
        </CardBody>
      </Card>
    </section>
  );
}
