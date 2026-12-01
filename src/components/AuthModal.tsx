import React, { useId, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { LightDismissDialog } from './LightDismissDialog';
import {
  signInWithEmail,
  signInWithProvider,
  signUpWithEmail,
  type ViaIAUser,
} from '../services/accountService';

export type AuthMode = 'signin' | 'signup';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthMode;
  onClose: () => void;
  onAuthenticated: (user: ViaIAUser) => void;
}

const GoogleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.29 14.28A7.22 7.22 0 0 1 4.91 12c0-.79.14-1.56.38-2.28v-3.1H1.28a12 12 0 0 0 0 10.76l4.01-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4.01 3.1C6.24 6.88 8.88 4.77 12 4.77Z"
    />
  </svg>
);

const GitHubIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.02 11.02 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'signin',
  onClose,
  onAuthenticated,
}) => {
  const titleId = useId();
  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot' | 'provider'>(initialMode);
  const [selectedProvider, setSelectedProvider] = useState<'google' | 'github'>('google');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [providerName, setProviderName] = useState('');
  const [providerEmail, setProviderEmail] = useState('');

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleClose = () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setPassword('');
    setShowPassword(false);
    setMode(initialMode);
    onClose();
  };

  const switchMode = (next: 'signin' | 'signup' | 'forgot') => {
    setMode(next);
    setErrorMessage(null);
    setInfoMessage(null);
    setShowPassword(false);
  };

  const openProviderStep = (provider: 'google' | 'github') => {
    setSelectedProvider(provider);
    setProviderName(provider === 'google' ? 'Viajante Google' : 'Dev GitHub');
    setProviderEmail(
      provider === 'google' ? 'voce@gmail.com' : 'voce@users.noreply.github.com'
    );
    setErrorMessage(null);
    setInfoMessage(null);
    setMode('provider');
  };

  const handleSignInSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    const result = signInWithEmail({ email, password });
    if (result.error || !result.user) {
      setErrorMessage(result.error || 'Não foi possível entrar.');
      return;
    }
    onAuthenticated(result.user);
    handleClose();
  };

  const handleSignUpSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    const result = signUpWithEmail({ name: fullName, email, password });
    if (result.error || !result.user) {
      setErrorMessage(result.error || 'Não foi possível criar a conta.');
      return;
    }
    onAuthenticated(result.user);
    handleClose();
  };

  const handleForgotSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Informe o e-mail cadastrado para receber o link de redefinição.');
      return;
    }
    setInfoMessage(
      `Se houver uma conta associada a ${email.trim()}, você receberá as instruções de redefinição.`
    );
  };

  const handleProviderSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!providerEmail.trim() || !providerEmail.includes('@')) {
      setErrorMessage('Informe um e-mail válido para concluir a conexão.');
      return;
    }
    const user = signInWithProvider({
      provider: selectedProvider,
      name: providerName,
      email: providerEmail,
    });
    onAuthenticated(user);
    handleClose();
  };

  const dialogTitle =
    mode === 'signup'
      ? 'Criar conta na ViaIA'
      : mode === 'forgot'
        ? 'Recuperar acesso'
        : mode === 'provider'
          ? `Conectar com ${selectedProvider === 'google' ? 'Google' : 'GitHub'}`
          : 'Entrar na ViaIA';

  const dialogSubtitle =
    mode === 'signup'
      ? 'Salve seus roteiros pelo Brasil e gerencie sua assinatura.'
      : mode === 'forgot'
        ? 'Enviaremos um link seguro para redefinir sua senha.'
        : mode === 'provider'
          ? 'Confirme o perfil que deseja conectar à sua conta ViaIA.'
          : 'Acesse sua conta com e-mail e senha, Google ou GitHub.';

  return (
    <LightDismissDialog
      open={open}
      onClose={handleClose}
      titleId={titleId}
      title={dialogTitle}
      subtitle={dialogSubtitle}
    >
      <div className="auth-modal-body">
        {(mode === 'signin' || mode === 'signup') && (
          <div className="auth-mode-tabs" role="tablist" aria-label="Modo de acesso">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-mode-tab ${mode === 'signin' ? 'is-active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              Entrar
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-mode-tab ${mode === 'signup' ? 'is-active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Criar conta
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="auth-feedback is-error" role="alert">
            <AlertCircle size={15} />
            <span>{errorMessage}</span>
          </div>
        )}

        {infoMessage && (
          <div className="auth-feedback is-success" role="status">
            <CheckCircle2 size={15} />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* FORMULÁRIO DE LOGIN (autofill-sign-in-form) */}
        {mode === 'signin' && (
          <form className="auth-form" onSubmit={handleSignInSubmit}>
            <div className="auth-field">
              <label htmlFor="viaia-signin-email" className="auth-label">
                E-mail
              </label>
              <input
                id="viaia-signin-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                className="auth-input"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <div className="auth-label-row">
                <label htmlFor="viaia-signin-password" className="auth-label">
                  Senha
                </label>
                <button
                  type="button"
                  className="auth-inline-link"
                  onClick={() => switchMode('forgot')}
                >
                  Esqueci minha senha
                </button>
              </div>
              <div className="auth-password-wrap">
                <input
                  id="viaia-signin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  className="auth-input has-toggle"
                  placeholder="Sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              Entrar na ViaIA
            </button>
          </form>
        )}

        {/* FORMULÁRIO DE CADASTRO (autofill-sign-up-form) */}
        {mode === 'signup' && (
          <form className="auth-form" onSubmit={handleSignUpSubmit}>
            <div className="auth-field">
              <label htmlFor="viaia-signup-name" className="auth-label">
                Nome completo
              </label>
              <input
                id="viaia-signup-name"
                name="full-name"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                required
                className="auth-input"
                placeholder="Como devemos te chamar"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="viaia-signup-email" className="auth-label">
                E-mail
              </label>
              <input
                id="viaia-signup-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="next"
                required
                className="auth-input"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="viaia-signup-password" className="auth-label">
                Senha
              </label>
              <div className="auth-password-wrap">
                <input
                  id="viaia-signup-password"
                  name="new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  enterKeyHint="done"
                  minLength={6}
                  required
                  className="auth-input has-toggle"
                  placeholder="Mínimo de 6 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              Criar conta gratuita
            </button>
          </form>
        )}

        {/* RECUPERAÇÃO DE SENHA */}
        {mode === 'forgot' && (
          <form className="auth-form" onSubmit={handleForgotSubmit}>
            <div className="auth-field">
              <label htmlFor="viaia-forgot-email" className="auth-label">
                E-mail da conta
              </label>
              <input
                id="viaia-forgot-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="done"
                required
                className="auth-input"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              Enviar link de recuperação
            </button>

            <button
              type="button"
              className="auth-back-btn"
              onClick={() => switchMode('signin')}
            >
              <ArrowLeft size={14} />
              Voltar para o login
            </button>
          </form>
        )}

        {/* CONEXÃO FEDERADA GOOGLE / GITHUB */}
        {mode === 'provider' && (
          <form className="auth-form" onSubmit={handleProviderSubmit}>
            <div className="auth-provider-banner">
              {selectedProvider === 'google' ? <GoogleIcon /> : <GitHubIcon />}
              <div>
                <strong>
                  {selectedProvider === 'google' ? 'Google Account' : 'GitHub Account'}
                </strong>
                <span>Sessão conectada diretamente no seu navegador</span>
              </div>
            </div>

            <div className="auth-field">
              <label htmlFor="viaia-provider-name" className="auth-label">
                Nome do perfil
              </label>
              <input
                id="viaia-provider-name"
                name="full-name"
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                required
                className="auth-input"
                value={providerName}
                onChange={(e) => setProviderName(e.target.value)}
              />
            </div>

            <div className="auth-field">
              <label htmlFor="viaia-provider-email" className="auth-label">
                E-mail {selectedProvider === 'google' ? 'Google' : 'GitHub'}
              </label>
              <input
                id="viaia-provider-email"
                name="email"
                type="email"
                autoComplete="username"
                spellCheck={false}
                enterKeyHint="done"
                required
                className="auth-input"
                value={providerEmail}
                onChange={(e) => setProviderEmail(e.target.value)}
              />
            </div>

            <button type="submit" className="btn btn-primary auth-submit-btn">
              Continuar com {selectedProvider === 'google' ? 'Google' : 'GitHub'}
            </button>

            <button
              type="button"
              className="auth-back-btn"
              onClick={() => switchMode('signin')}
            >
              <ArrowLeft size={14} />
              Escolher outra forma de acesso
            </button>
          </form>
        )}

        {/* BOTÕES SOCIAIS ABAIXO DO FORM PRINCIPAL (previne obstrução no teclado mobile) */}
        {(mode === 'signin' || mode === 'signup') && (
          <>
            <div className="auth-or-divider" aria-hidden="true">
              <span>ou conecte com</span>
            </div>

            <div className="auth-social-stack">
              <button
                type="button"
                className="auth-social-btn"
                onClick={() => openProviderStep('google')}
              >
                <GoogleIcon />
                <span>Continuar com Google</span>
              </button>

              <button
                type="button"
                className="auth-social-btn"
                onClick={() => openProviderStep('github')}
              >
                <GitHubIcon />
                <span>Continuar com GitHub</span>
              </button>
            </div>
          </>
        )}
      </div>
    </LightDismissDialog>
  );
};
