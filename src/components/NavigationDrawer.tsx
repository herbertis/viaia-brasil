import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Compass,
  Crown,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { ViaIALogo } from './ViaIALogo';
import { PLAN_LABELS, type ViaIAUser } from '../services/accountService';

export type NavView = 'home' | 'plans' | 'admin' | 'privacy';

interface NavigationDrawerProps {
  id: string;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  desktopExpanded: boolean;
  onToggleDesktop: () => void;
  activeView: NavView;
  theme: 'light' | 'dark';
  user: ViaIAUser | null;
  onNavigateHome: () => void;
  onNewConversation: () => void;
  onNavigatePlans: () => void;
  onNavigatePrivacy: () => void;
  onOpenAccessibility: () => void;
  onOpenAuth: (mode?: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onToggleTheme: () => void;
}

const PROVIDER_LABELS = {
  email: 'E-mail',
  google: 'Google',
  github: 'GitHub',
} as const;

/**
 * Navegação vertical esquerda estilo ChatGPT / Gemini:
 * - Desktop (>= 960px): barra lateral esquerda expansível/recolhível com o botão hambúrguer.
 * - Mobile (< 960px): modal <dialog> top-layer com abertura/fechamento determinísticos
 *   (sem race conditions de IntersectionObserver/scroll-snap) + gesto de arrastar para a esquerda.
 */
export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  id,
  mobileOpen,
  onCloseMobile,
  desktopExpanded,
  onToggleDesktop,
  activeView,
  theme,
  user,
  onNavigateHome,
  onNewConversation,
  onNavigatePlans,
  onNavigatePrivacy,
  onOpenAccessibility,
  onOpenAuth,
  onSignOut,
  onToggleTheme,
}) => {
  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onCloseMobile);
  const closeTimerRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const [isVisible, setIsVisible] = useState(false);
  const [dragOffsetX, setDragOffsetX] = useState(0);

  useEffect(() => {
    onCloseRef.current = onCloseMobile;
  }, [onCloseMobile]);

  const finishClose = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const drawer = drawerRef.current;
    setIsVisible(false);
    setDragOffsetX(0);
    if (drawer?.open) {
      drawer.close();
    }
    onCloseRef.current();
  }, []);

  const requestClose = useCallback(
    (immediate = false) => {
      const drawer = drawerRef.current;
      if (!drawer || !drawer.open) {
        setIsVisible(false);
        setDragOffsetX(0);
        onCloseRef.current();
        return;
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (immediate || prefersReduced) {
        finishClose();
        return;
      }

      setIsVisible(false);
      setDragOffsetX(0);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      closeTimerRef.current = window.setTimeout(() => {
        finishClose();
      }, 240);
    },
    [finishClose]
  );

  // Controla abertura/fechamento do <dialog> top-layer de forma 100% determinística
  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;

    if (mobileOpen) {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      if (!drawer.open) {
        try {
          drawer.showModal();
        } catch {
          // Fallback caso algum navegador móvel já marque o dialog como aberto
          drawer.setAttribute('open', '');
        }
      }
      const rafId = window.requestAnimationFrame(() => {
        setIsVisible(true);
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    if (drawer.open) {
      const rafId = window.requestAnimationFrame(() => {
        requestClose(false);
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [mobileOpen, requestClose]);

  // Listeners nativos de light-dismiss, Escape e sincronização do evento close
  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        requestClose(false);
      } else {
        finishClose();
      }
    };

    const handleNativeClose = () => {
      setIsVisible(false);
      setDragOffsetX(0);
      onCloseRef.current();
    };

    drawer.addEventListener('cancel', handleCancel);
    drawer.addEventListener('close', handleNativeClose);

    return () => {
      drawer.removeEventListener('cancel', handleCancel);
      drawer.removeEventListener('close', handleNativeClose);
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [finishClose, requestClose]);

  // Gesto nativo de arrastar para a esquerda no celular para fechar o menu
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (e.touches.length !== 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const dx = e.touches[0].clientX - touchStartXRef.current;
    const dy = e.touches[0].clientY - touchStartYRef.current;
    if (dx < 0 && Math.abs(dx) > Math.abs(dy)) {
      setDragOffsetX(dx);
    }
  };

  const handleTouchEnd = () => {
    const sheetWidth = sheetRef.current?.offsetWidth || 280;
    if (dragOffsetX < -Math.min(72, sheetWidth * 0.25)) {
      requestClose(false);
    } else {
      setDragOffsetX(0);
    }
    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  const runAndCloseMobile = (action: () => void, closeImmediately = false) => {
    if (closeImmediately) {
      finishClose();
      action();
      return;
    }
    action();
    requestClose(false);
  };

  return (
    <>
      {/* 1. SIDEBAR VERTICAL ESQUERDA NO DESKTOP (Estilo ChatGPT / Gemini) */}
      <aside
        className={`viaia-rail ${desktopExpanded ? 'is-expanded' : ''}`}
        aria-label="Menu lateral da ViaIA"
      >
        <div className="rail-top">
          <button
            type="button"
            className="rail-hamburger-btn"
            onClick={onToggleDesktop}
            aria-label={desktopExpanded ? 'Recolher menu lateral' : 'Expandir menu lateral'}
            aria-expanded={desktopExpanded}
            title={desktopExpanded ? 'Recolher menu' : 'Expandir menu'}
          >
            <Menu size={19} aria-hidden="true" />
          </button>

          {desktopExpanded && (
            <button
              type="button"
              className="brand-minimal rail-brand"
              onClick={onNavigateHome}
            >
              <ViaIALogo size={24} showWordmark />
            </button>
          )}
        </div>

        <nav className="rail-nav" aria-label="Navegação principal">
          <ul className="rail-list">
            <li>
              <button
                type="button"
                className="rail-item is-new-chat"
                onClick={onNewConversation}
                title="Nova conversa"
              >
                <Plus size={18} aria-hidden="true" />
                {desktopExpanded && <span>Nova conversa</span>}
              </button>
            </li>

            <li>
              <button
                type="button"
                className={`rail-item ${activeView === 'home' ? 'is-active' : ''}`}
                onClick={onNavigateHome}
                title="Planejar viagem"
              >
                <Compass size={18} aria-hidden="true" />
                {desktopExpanded && <span>Planejar viagem</span>}
              </button>
            </li>

            <li>
              <button
                type="button"
                className={`rail-item ${activeView === 'plans' ? 'is-active' : ''}`}
                onClick={onNavigatePlans}
                title="Planos ViaIA"
              >
                <Crown size={18} aria-hidden="true" />
                {desktopExpanded && (
                  <>
                    <span>Planos ViaIA</span>
                    <span className="drawer-item-badge">
                      {user ? PLAN_LABELS[user.plan] : 'PRO'}
                    </span>
                  </>
                )}
              </button>
            </li>
          </ul>
        </nav>

        <div className="rail-bottom">
          <ul className="rail-list">
            <li>
              <button
                type="button"
                className="rail-item"
                onClick={onOpenAccessibility}
                title="Acessibilidade e voz"
                aria-label="Acessibilidade e voz"
              >
                <Accessibility size={18} aria-hidden="true" />
                {desktopExpanded && <span>Acessibilidade</span>}
              </button>
            </li>

            <li>
              <button
                type="button"
                className="rail-item"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
                aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
              >
                {theme === 'dark' ? (
                  <Sun size={18} aria-hidden="true" />
                ) : (
                  <Moon size={18} aria-hidden="true" />
                )}
                {desktopExpanded && (
                  <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
                )}
              </button>
            </li>

            <li>
              <button
                type="button"
                className={`rail-item ${activeView === 'privacy' ? 'is-active' : ''}`}
                onClick={onNavigatePrivacy}
                title="Política de Privacidade"
              >
                <ShieldCheck size={18} aria-hidden="true" />
                {desktopExpanded && <span>Privacidade</span>}
              </button>
            </li>
          </ul>

          <div className="drawer-divider" />

          {user ? (
            desktopExpanded ? (
              <div className="drawer-account-card is-compact">
                <div className="drawer-account-top">
                  <div className="drawer-avatar" aria-hidden="true">
                    {user.avatarInitials}
                  </div>
                  <div className="drawer-account-meta">
                    <div className="drawer-account-name">{user.name}</div>
                    <div className="drawer-account-email">{user.email}</div>
                  </div>
                </div>
                <div className="drawer-account-badges">
                  <span className={`drawer-plan-pill ${user.plan !== 'free' ? 'is-paid' : ''}`}>
                    <Crown size={10} aria-hidden="true" />
                    {PLAN_LABELS[user.plan]}
                  </span>
                  <span className="drawer-provider-pill">{PROVIDER_LABELS[user.provider]}</span>
                </div>
                <button
                  type="button"
                  className="drawer-signout-btn"
                  onClick={onSignOut}
                >
                  <LogOut size={13} aria-hidden="true" />
                  Sair
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="rail-avatar-btn"
                onClick={onToggleDesktop}
                aria-label={`Conta de ${user.name}`}
                title={`${user.name} (${PLAN_LABELS[user.plan]})`}
              >
                {user.avatarInitials}
              </button>
            )
          ) : (
            <button
              type="button"
              className={`rail-item is-auth-cta ${desktopExpanded ? 'is-expanded' : ''}`}
              onClick={() => onOpenAuth('signin')}
              title="Entrar ou criar conta"
            >
              <LogIn size={18} aria-hidden="true" />
              {desktopExpanded && <span>Entrar / Criar conta</span>}
            </button>
          )}
        </div>
      </aside>

      {/* 2. DRAWER DESLIZANTE NO MOBILE (< 960px) — 100% confiável em iOS Safari e Android Chrome */}
      <dialog
        ref={drawerRef}
        id={id}
        className={`Drawer ${isVisible ? 'is-open' : ''}`}
        aria-label="Menu de navegação da ViaIA"
        onClick={(event) => {
          if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
            requestClose(false);
          }
        }}
      >
        <div className="Drawer-stage">
          <nav
            ref={sheetRef}
            className="Drawer-sheet"
            aria-label="Navegação principal mobile"
            style={
              dragOffsetX < 0
                ? { transform: `translateX(${dragOffsetX}px)`, transition: 'none' }
                : undefined
            }
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            <div className="drawer-header">
              <button
                type="button"
                className="brand-minimal"
                onClick={() => runAndCloseMobile(onNavigateHome)}
              >
                <ViaIALogo size={26} showWordmark />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => requestClose(false)}
                aria-label="Fechar menu"
                autoFocus
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="drawer-content">
              <ul className="drawer-nav-list">
                <li>
                  <button
                    type="button"
                    className="drawer-nav-item is-new-chat"
                    onClick={() => runAndCloseMobile(onNewConversation)}
                  >
                    <Plus size={17} aria-hidden="true" />
                    <span>Nova conversa</span>
                  </button>
                </li>

                <li>
                  <button
                    type="button"
                    className={`drawer-nav-item ${activeView === 'home' ? 'is-active' : ''}`}
                    onClick={() => runAndCloseMobile(onNavigateHome)}
                  >
                    <Compass size={17} aria-hidden="true" />
                    <span>Planejar viagem</span>
                  </button>
                </li>

                <li>
                  <button
                    type="button"
                    className={`drawer-nav-item ${activeView === 'plans' ? 'is-active' : ''}`}
                    onClick={() => runAndCloseMobile(onNavigatePlans)}
                  >
                    <Crown size={17} aria-hidden="true" />
                    <span>Planos ViaIA</span>
                    <span className="drawer-item-badge">
                      {user ? PLAN_LABELS[user.plan] : 'PRO'}
                    </span>
                  </button>
                </li>
              </ul>

              <div className="drawer-divider" />

              <ul className="drawer-nav-list">
                <li>
                  <button
                    type="button"
                    className="drawer-nav-item"
                    onClick={() => runAndCloseMobile(onOpenAccessibility, true)}
                  >
                    <Accessibility size={17} aria-hidden="true" />
                    <span>Acessibilidade e voz</span>
                  </button>
                </li>

                <li>
                  <button
                    type="button"
                    className="drawer-nav-item"
                    onClick={onToggleTheme}
                  >
                    {theme === 'dark' ? (
                      <Sun size={17} aria-hidden="true" />
                    ) : (
                      <Moon size={17} aria-hidden="true" />
                    )}
                    <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
                  </button>
                </li>

                <li>
                  <button
                    type="button"
                    className={`drawer-nav-item ${activeView === 'privacy' ? 'is-active' : ''}`}
                    onClick={() => runAndCloseMobile(onNavigatePrivacy)}
                  >
                    <ShieldCheck size={17} aria-hidden="true" />
                    <span>Política de Privacidade</span>
                  </button>
                </li>
              </ul>

              <div className="drawer-bottom-stack">
                {user ? (
                  <div className="drawer-account-card">
                    <div className="drawer-account-top">
                      <div className="drawer-avatar" aria-hidden="true">
                        {user.avatarInitials}
                      </div>
                      <div className="drawer-account-meta">
                        <div className="drawer-account-name">{user.name}</div>
                        <div className="drawer-account-email">{user.email}</div>
                      </div>
                    </div>

                    <div className="drawer-account-badges">
                      <span className={`drawer-plan-pill ${user.plan !== 'free' ? 'is-paid' : ''}`}>
                        <Crown size={11} aria-hidden="true" />
                        {PLAN_LABELS[user.plan]}
                      </span>
                      <span className="drawer-provider-pill">
                        {PROVIDER_LABELS[user.provider]}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="drawer-signout-btn"
                      onClick={() => runAndCloseMobile(onSignOut)}
                    >
                      <LogOut size={14} aria-hidden="true" />
                      Sair da conta
                    </button>
                  </div>
                ) : (
                  <div className="drawer-auth-promo">
                    <p className="drawer-auth-promo-title">Entrar na ViaIA</p>
                    <p className="drawer-auth-promo-sub">
                      Conecte com e-mail, Google ou GitHub.
                    </p>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm drawer-full-btn"
                      onClick={() => runAndCloseMobile(() => onOpenAuth('signin'), true)}
                    >
                      <LogIn size={15} aria-hidden="true" />
                      Entrar ou criar conta
                    </button>
                  </div>
                )}

                <div className="drawer-footer">
                  <div className="drawer-footer-scope">
                    <MapPin size={12} aria-hidden="true" />
                    <span>Exclusivo para viagens no Brasil</span>
                  </div>
                  <div className="drawer-footer-credit">ViaIA Brasil · Grupo 03</div>
                </div>
              </div>
            </div>
          </nav>
        </div>
      </dialog>
    </>
  );
};
