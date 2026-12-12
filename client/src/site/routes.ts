import { useEffect, useState } from 'react';

export type PublicRoute =
  | 'home'
  | 'login'
  | 'register'
  | 'pricing'
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'shipping'
  | 'contact'
  | 'checkout'
  | 'not-found';

export function getPublicRoute(pathname: string = window.location.pathname): PublicRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  switch (normalized) {
    case '/login':
      return 'login';
    case '/register':
      return 'register';
    case '/pricing':
      return 'pricing';
    case '/terms':
      return 'terms';
    case '/privacy':
      return 'privacy';
    case '/refund':
      return 'refund';
    case '/shipping':
      return 'shipping';
    case '/contact':
      return 'contact';
    case '/checkout':
      return 'checkout';
    case '/':
      return 'home';
    default:
      return 'not-found';
  }
}

export function navigatePublic(path: string, options: { replace?: boolean } = {}): void {
  if (options.replace) {
    window.history.replaceState({}, '', path);
  } else {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function usePublicRoute(): PublicRoute {
  const [route, setRoute] = useState<PublicRoute>(() => getPublicRoute());

  useEffect(() => {
    const handlePopState = () => setRoute(getPublicRoute());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  return route;
}
